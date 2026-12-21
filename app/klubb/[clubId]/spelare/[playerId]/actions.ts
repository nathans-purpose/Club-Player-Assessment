"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  ASSESSMENT_SELECT,
  type AssessmentRow,
  isUuid,
  loadCategories,
  loadClubContext,
  loadPlayers,
  loadSkippedPlayerIds,
  loadSubmittedPlayerIds,
  toPayloadFromRow,
} from "@/lib/assessment/data";
import { fromPayload, missingItems, parsePayload, scoreKey } from "@/lib/assessment/form";
import { nextUnassessed } from "@/lib/calc";
import { isAttributeKey, isPositionGroup } from "@/lib/playing-idea/attributes";
import { loadStaff } from "@/lib/playing-idea/data";
import { mayRate } from "@/lib/playing-idea/fit";

export type SaveResult = { ok: true } | { ok: false; message: string };

async function persist(clubId: string, playerId: string, input: unknown, submit: boolean): Promise<SaveResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { supabase, team, season } = context;
  if (!team || !season) return { ok: false, message: "Laget har ingen aktiv säsong." };
  if (!isUuid(playerId)) return { ok: false, message: "Spelaren hittades inte." };

  const { data: player } = await supabase
    .from("players")
    .select("id")
    .eq("id", playerId)
    .eq("team_id", team.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!player) return { ok: false, message: "Spelaren hittades inte." };

  const payload = parsePayload(input);
  if (!payload) return { ok: false, message: "Bedömningen kunde inte läsas. Ladda om sidan och försök igen." };

  if (submit) {
    const { form } = await loadCategories(supabase, team.id);
    if (missingItems(fromPayload(payload), form).length > 0) {
      return { ok: false, message: "Svara på alla frågor som behövs innan du skickar in." };
    }
  }

  const { error } = await supabase.rpc("save_assessment", {
    p_season_id: season.id,
    p_player_id: playerId,
    p_submit: submit,
    p_comment: payload.comment,
    p_scores: payload.scores.map((s) => ({ category_id: s.categoryId, subcategory_id: s.subcategoryId, score: s.score })),
    p_positions: payload.positions.map((p) => ({ position_code: p.code, level: p.level })),
    p_attendance: payload.attendance.map((a) => ({ phase_id: a.phaseId, value: a.value })),
  });
  if (error) {
    if (error.message.includes("submitted again")) {
      return { ok: false, message: "Bedömningen är redan inskickad. Skicka in igen för att spara ändringarna." };
    }
    return { ok: false, message: "Det gick inte att spara. Försök igen." };
  }
  return { ok: true };
}

/** Autosave for drafts. */
export async function saveDraft(clubId: string, playerId: string, input: unknown): Promise<SaveResult> {
  return persist(clubId, playerId, input, false);
}

/** Submits (or resubmits) and continues to the thank-you screen. */
export async function submitAssessment(clubId: string, playerId: string, input: unknown): Promise<SaveResult> {
  const result = await persist(clubId, playerId, input, true);
  if (!result.ok) return result;
  redirect(`/klubb/${clubId}/spelare/${playerId}/tack`);
}

/**
 * "Sätt ribban": gives one player one score on one rating (a category, or a
 * subcategory) and keeps the rest of the leader's answers for that player.
 * A submitted assessment is submitted again with the new score.
 */
export async function saveTopScore(
  clubId: string,
  playerId: string,
  categoryId: string,
  subcategoryId: string | null,
  score: number,
): Promise<SaveResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { supabase, userId, team, season } = context;
  if (!team || !season) return { ok: false, message: "Laget har ingen aktiv säsong." };
  if (!isUuid(playerId)) return { ok: false, message: "Spelaren hittades inte." };

  const { form } = await loadCategories(supabase, team.id);
  const category = form.find((c) => c.id === categoryId);
  const validRating =
    category &&
    (subcategoryId === null
      ? category.subcategories.length === 0
      : category.subcategories.some((sub) => sub.id === subcategoryId));
  if (!validRating) return { ok: false, message: "Kategorin finns inte längre. Ladda om sidan." };

  const { data: mine } = await supabase
    .from("assessments")
    .select(ASSESSMENT_SELECT)
    .eq("season_id", season.id)
    .eq("player_id", playerId)
    .eq("leader_id", userId)
    .maybeSingle<AssessmentRow>();
  if (mine?.status === "skipped") {
    return { ok: false, message: "Du har hoppat över den spelaren. Öppna spelarkortet för att bedöma ändå." };
  }

  const payload = mine ? toPayloadFromRow(mine) : { comment: "", scores: [], positions: [], attendance: [] };
  const key = scoreKey(categoryId, subcategoryId);
  payload.scores = [
    ...payload.scores.filter((s) => scoreKey(s.categoryId, s.subcategoryId) !== key),
    { categoryId, subcategoryId, score },
  ];
  const result = await persist(clubId, playerId, payload, mine?.status === "submitted");
  if (result.ok) revalidatePath(`/klubb/${clubId}/spelare`);
  return result;
}

async function setSkipped(clubId: string, playerId: string, skipped: boolean) {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false as const, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { supabase, userId, team, season } = context;
  if (!team || !season) return { ok: false as const, message: "Laget har ingen aktiv säsong." };
  if (!isUuid(playerId)) return { ok: false as const, message: "Spelaren hittades inte." };

  const { error } = await supabase.rpc("set_assessment_skipped", {
    p_season_id: season.id,
    p_player_id: playerId,
    p_skipped: skipped,
  });
  if (error) {
    if (error.message.includes("cannot be skipped")) {
      return { ok: false as const, message: "Du har redan skickat in en bedömning av spelaren." };
    }
    return { ok: false as const, message: "Det gick inte att spara. Försök igen." };
  }
  return { ok: true as const, supabase, userId, team, season };
}

/** "Hoppa över": the leader can't assess this player. Continues to the next player. */
export async function skipPlayer(clubId: string, playerId: string): Promise<SaveResult> {
  const result = await setSkipped(clubId, playerId, true);
  if (!result.ok) return result;
  const { supabase, userId, team, season } = result;

  const [players, submittedIds, skippedIds] = await Promise.all([
    loadPlayers(supabase, team.id),
    loadSubmittedPlayerIds(supabase, season.id, userId),
    loadSkippedPlayerIds(supabase, season.id, userId),
  ]);
  const nextId = nextUnassessed(
    players.map((p) => p.id),
    playerId,
    [...submittedIds, ...skippedIds],
  );
  redirect(`/klubb/${clubId}/spelare${nextId ? `/${nextId}` : ""}`);
}

/** Undoes a skip; the player goes back to a draft. */
export async function undoSkip(clubId: string, playerId: string): Promise<SaveResult> {
  const result = await setSkipped(clubId, playerId, false);
  if (!result.ok) return result;
  revalidatePath(`/klubb/${clubId}/spelare/${playerId}`);
  return { ok: true };
}

/**
 * Player card per position: sets (or with null, clears) the leader's score of
 * one requirement-profile attribute. Specialists may rate their area only.
 */
export async function saveAttributeScore(
  clubId: string,
  playerId: string,
  group: string,
  attributeKey: string,
  score: number | null,
): Promise<SaveResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { supabase, team, season } = context;
  if (!team || !season) return { ok: false, message: "Laget har ingen aktiv säsong." };
  if (!isUuid(playerId) || !isPositionGroup(group) || !isAttributeKey(attributeKey)) {
    return { ok: false, message: "Det gick inte att spara. Ladda om sidan." };
  }
  if (score !== null && !(Number.isInteger(score) && score >= 1 && score <= 10)) {
    return { ok: false, message: "Betyget ska vara 1–10." };
  }
  const staff = await loadStaff(context);
  if (!mayRate(staff.me?.area ?? null, group, attributeKey)) {
    return { ok: false, message: "Din roll bedömer inte den här egenskapen." };
  }
  const { data: player } = await supabase
    .from("players")
    .select("id")
    .eq("id", playerId)
    .eq("team_id", team.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!player) return { ok: false, message: "Spelaren hittades inte." };

  const { error } = await supabase.rpc("save_attribute_score", {
    p_season_id: season.id,
    p_player_id: playerId,
    p_attribute_key: attributeKey,
    p_score: score,
  });
  if (error) {
    if (error.message.includes("skipped")) {
      return { ok: false, message: "Du har hoppat över spelaren. Tryck Bedöm ändå först." };
    }
    return { ok: false, message: "Det gick inte att spara. Försök igen." };
  }
  return { ok: true };
}
