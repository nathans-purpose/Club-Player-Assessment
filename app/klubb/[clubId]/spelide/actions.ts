"use server";

import { refresh } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { isAttributeKey, isPositionGroup } from "@/lib/playing-idea/attributes";
import { loadPlayingIdea, loadStaff, loadStoredProfile } from "@/lib/playing-idea/data";
import { findPreset } from "@/lib/playing-idea/presets";
import { buildProfile, profileRows } from "@/lib/playing-idea/profile";
import { validateAnswer } from "@/lib/playing-idea/questions";
import { canWriteAnswer, canWritePart, isPart, maxLevelChoices, type MaxLevel } from "@/lib/playing-idea/staff";

export type ActionResult = { ok: true } | { ok: false; message: string };

const FAILED = "Det gick inte att spara. Försök igen.";
const NOT_YOURS = "Den här delen fylls i av någon annan roll i klubben.";

async function writer(clubId: string) {
  const context = await loadClubContext(clubId);
  if (!context?.team) return null;
  const staff = await loadStaff(context);
  return { context, team: context.team, staff };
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
  const area = w.staff.me?.area;
  if (!canWriteAnswer(area, questionKey)) return { ok: false, message: NOT_YOURS };
  const part = questionKey.split(".")[0];
  const supabase = w.context.supabase;

  if (value === null) {
    const { error } = await supabase.from("playing_idea_answers").delete().eq("team_id", w.team.id).eq("question_key", questionKey);
    if (error) return { ok: false, message: FAILED };
  } else {
    if (!validateAnswer(questionKey, value)) return { ok: false, message: "Svaret kunde inte läsas. Försök igen." };
    const level = cleanMaxLevel(maxLevel);
    if (!isPart(part) || (level !== null && (!w.staff.mayRestrict[part] || !maxLevelChoices(w.staff.me!.level).includes(level)))) {
      return { ok: false, message: "Det svaret kan inte döljas mer." };
    }
    const { error } = await supabase
      .from("playing_idea_answers")
      .upsert({ team_id: w.team.id, question_key: questionKey, part, value, max_level: level }, { onConflict: "team_id,question_key" });
    if (error) return { ok: false, message: FAILED };
  }
  refresh();
  return { ok: true };
}

/** Fills in a ready-made playing style: the questions this member may answer. */
export async function applyPreset(clubId: string, presetKey: string): Promise<ActionResult> {
  const preset = findPreset(presetKey);
  const w = await writer(clubId);
  if (!preset || !w) return { ok: false, message: FAILED };
  const area = w.staff.me?.area;
  const rows = Object.entries(preset.answers)
    .filter(([key, value]) => canWriteAnswer(area, key) && validateAnswer(key, value))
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
  if (!canWritePart(w.staff.me?.area, part)) return { ok: false, message: NOT_YOURS };
  if (!text) return { ok: false, message: "Skriv något först." };
  if (text.length > 500) return { ok: false, message: "Högst 500 tecken." };
  const level = cleanMaxLevel(maxLevel);
  if (level !== null && (!w.staff.mayRestrict[part] || !maxLevelChoices(w.staff.me!.level).includes(level))) {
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
  if (level !== null && !maxLevelChoices(w.staff.me.level).includes(level)) return { ok: false, message: FAILED };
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

function mayEditProfile(w: NonNullable<Awaited<ReturnType<typeof writer>>>) {
  return w.context.role === "admin" || canWritePart(w.staff.me?.area, "game");
}

/** Builds the requirement profile from the playing idea, replacing manual changes. */
export async function rebuildProfile(clubId: string): Promise<ActionResult> {
  const w = await writer(clubId);
  if (!w) return { ok: false, message: FAILED };
  if (!mayEditProfile(w)) return { ok: false, message: "Bara tränare och admins ändrar kravprofilen." };
  const { answers } = await loadPlayingIdea(w.context.supabase, w.team.id);
  const rows = profileRows(buildProfile(answers).profile);
  const { error } = await w.context.supabase.rpc("save_position_profile", { p_team_id: w.team.id, p_rows: rows });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Sets one attribute on one position: 3 Viktigt, 2 Bra, null not assessed there. */
export async function setProfileEntry(
  clubId: string,
  group: string,
  attribute: string,
  importance: 2 | 3 | null,
): Promise<ActionResult> {
  const w = await writer(clubId);
  if (!w || !isPositionGroup(group) || !isAttributeKey(attribute)) return { ok: false, message: FAILED };
  if (!mayEditProfile(w)) return { ok: false, message: "Bara tränare och admins ändrar kravprofilen." };
  const supabase = w.context.supabase;
  // The first change starts from the suggested profile, so nothing else moves.
  if (!(await loadStoredProfile(supabase, w.team.id))) {
    const { answers } = await loadPlayingIdea(supabase, w.team.id);
    const { error } = await supabase.rpc("save_position_profile", {
      p_team_id: w.team.id,
      p_rows: profileRows(buildProfile(answers).profile),
    });
    if (error) return { ok: false, message: FAILED };
  }
  const query =
    importance === null
      ? supabase.from("position_profiles").delete().eq("team_id", w.team.id).eq("position_group", group).eq("attribute_key", attribute)
      : supabase
          .from("position_profiles")
          .upsert(
            { team_id: w.team.id, position_group: group, attribute_key: attribute, importance },
            { onConflict: "team_id,position_group,attribute_key" },
          );
  const { error } = await query;
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}
