"use server";

import { refresh } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { canEditAssessment } from "@/lib/assessment/setup";
import { isAttributeKey, isPositionGroup, MAX_ATTRIBUTES_PER_GROUP } from "@/lib/playing-idea/attributes";
import { loadStaff, myWritableParts } from "@/lib/playing-idea/data";
import { findPreset, presetAnswers } from "@/lib/playing-idea/presets";
import { validateAnswer } from "@/lib/playing-idea/questions";
import { isPart, maxLevelChoices, topLevel, type MaxLevel, type Part } from "@/lib/playing-idea/staff";

export type ActionResult = { ok: true } | { ok: false; message: string };

const FAILED = "Det gick inte att spara. Försök igen.";
const NOT_YOURS = "Den här delen fylls i av någon annan roll i klubben.";

async function writer(clubId: string) {
  const context = await loadClubContext(clubId);
  if (!context?.team) return null;
  const staff = await loadStaff(context);
  const parts = myWritableParts(context, staff);
  const writes = (part: string) => isPart(part) && parts.includes(part as Part);
  return { context, team: context.team, staff, writes };
}

function cleanMaxLevel(value: unknown): MaxLevel {
  return value === 1 || value === 2 ? value : null;
}

/**
 * Saves one answer, or removes it with value null (a detail then follows the
 * basic question again). maxLevel keeps it to higher levels, where allowed.
 */
export async function saveAnswer(
  clubId: string,
  questionKey: string,
  value: string | null,
  maxLevel: unknown = null,
): Promise<ActionResult> {
  const w = await writer(clubId);
  if (!w) return { ok: false, message: FAILED };
  const part = questionKey.split(".")[0];
  if (!w.writes(part)) return { ok: false, message: NOT_YOURS };
  const supabase = w.context.supabase;

  if (value === null) {
    const { error } = await supabase.from("playing_idea_answers").delete().eq("team_id", w.team.id).eq("question_key", questionKey);
    if (error) return { ok: false, message: FAILED };
  } else {
    if (!validateAnswer(questionKey, value)) return { ok: false, message: "Svaret kunde inte läsas. Försök igen." };
    const level = cleanMaxLevel(maxLevel);
    if (!isPart(part) || (level !== null && (!topLevel(w.staff.acting) || !w.staff.mayRestrict[part] || !maxLevelChoices(topLevel(w.staff.acting)!).includes(level)))) {
      return { ok: false, message: "Det svaret kan inte döljas mer." };
    }
    const { error } = await supabase
      .from("playing_idea_answers")
      .upsert({ team_id: w.team.id, question_key: questionKey, part, value, max_level: level }, { onConflict: "team_id,question_key" });
    if (error) return { ok: false, message: FAILED };
  }
  // No refresh(): the editors keep their own state, so a click does not
  // re-render the whole page. Leaving through the flow's buttons refreshes.
  return { ok: true };
}

/** Fills in a ready-made playing style: the questions this member may answer. */
export async function applyPreset(clubId: string, presetKey: string): Promise<ActionResult> {
  const preset = findPreset(presetKey);
  const w = await writer(clubId);
  if (!preset || !w) return { ok: false, message: FAILED };
  const rows = Object.entries(presetAnswers(preset))
    .filter(([key, value]) => w.writes(key.split(".")[0]) && validateAnswer(key, value))
    .map(([question_key, value]) => ({ team_id: w.team.id, question_key, part: question_key.split(".")[0], value, max_level: null }));
  if (rows.length === 0) return { ok: false, message: NOT_YOURS };
  const { error } = await w.context.supabase.from("playing_idea_answers").upsert(rows, { onConflict: "team_id,question_key" });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

export async function addNote(clubId: string, part: string, body: string, maxLevel: unknown = null): Promise<ActionResult> {
  const w = await writer(clubId);
  const text = body.trim().replace(/\s+/g, " ");
  if (!w || !isPart(part)) return { ok: false, message: FAILED };
  if (!w.writes(part)) return { ok: false, message: NOT_YOURS };
  if (!text) return { ok: false, message: "Skriv något först." };
  if (text.length > 500) return { ok: false, message: "Högst 500 tecken." };
  const level = cleanMaxLevel(maxLevel);
  if (level !== null && (!topLevel(w.staff.acting) || !w.staff.mayRestrict[part] || !maxLevelChoices(topLevel(w.staff.acting)!).includes(level))) {
    return { ok: false, message: "Den raden kan inte döljas mer." };
  }
  const { error } = await w.context.supabase
    .from("playing_idea_notes")
    .insert({ team_id: w.team.id, part, body: text, max_level: level });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

export async function setNoteVisibility(clubId: string, noteId: string, maxLevel: unknown): Promise<ActionResult> {
  const w = await writer(clubId);
  if (!w || !w.staff.me) return { ok: false, message: FAILED };
  const level = cleanMaxLevel(maxLevel);
  if (level !== null && !maxLevelChoices(topLevel(w.staff.acting)!).includes(level)) return { ok: false, message: FAILED };
  const { error, count } = await w.context.supabase
    .from("playing_idea_notes")
    .update({ max_level: level }, { count: "exact" })
    .eq("id", noteId)
    .eq("team_id", w.team.id);
  if (error || count === 0) return { ok: false, message: error?.message.includes("hidden further") ? "Den delen kan inte döljas mer." : FAILED };
  refresh();
  return { ok: true };
}

export async function deleteNote(clubId: string, noteId: string): Promise<ActionResult> {
  const w = await writer(clubId);
  if (!w) return { ok: false, message: FAILED };
  const { error } = await w.context.supabase.from("playing_idea_notes").delete().eq("id", noteId).eq("team_id", w.team.id);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Head coach and sporting director (admins only where nobody holds either role). */
function mayEditProfile(w: NonNullable<Awaited<ReturnType<typeof writer>>>) {
  return canEditAssessment(w.context);
}

/**
 * Saves the whole requirement profile at once, as edited on the page: the
 * coach fills in every position first and saves once.
 */
export async function saveProfile(clubId: string, profile: unknown): Promise<ActionResult> {
  const w = await writer(clubId);
  if (!w) return { ok: false, message: FAILED };
  if (!(await mayEditProfile(w))) return { ok: false, message: "Bara huvudtränaren och sportchefen ändrar kravprofilen." };
  if (typeof profile !== "object" || profile === null) return { ok: false, message: FAILED };
  const rows: { position_group: string; attribute_key: string; importance: 2 | 3 }[] = [];
  for (const [group, entries] of Object.entries(profile as Record<string, unknown>)) {
    if (!isPositionGroup(group) || typeof entries !== "object" || entries === null) return { ok: false, message: FAILED };
    const list = Object.entries(entries as Record<string, unknown>);
    if (list.length > MAX_ATTRIBUTES_PER_GROUP + 2) return { ok: false, message: FAILED };
    for (const [attribute, importance] of list) {
      if (!isAttributeKey(attribute) || (importance !== 2 && importance !== 3)) return { ok: false, message: FAILED };
      rows.push({ position_group: group, attribute_key: attribute, importance });
    }
  }
  const { error } = await w.context.supabase.rpc("save_position_profile", { p_team_id: w.team.id, p_rows: rows });
  if (error) return { ok: false, message: FAILED };
  return { ok: true };
}
