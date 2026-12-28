"use server";

import { loadPlayerAvailability } from "@/lib/staff-tabs/data";
import { revalidatePath } from "next/cache";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { copyParts, emptyPart } from "@/lib/training-plan/model";
import { planInput, readParts } from "@/lib/training-plan/parse";
import { parseMonth } from "@/lib/calendar/month";
import {
  loadPlanMonth,
  type PlanCalendarMonth,
} from "@/lib/training-plan/calendar";
import { todayIso } from "@/lib/training-plan/model";

export type ActionResult =
  { ok: true; id?: string } | { ok: false; message: string };

const SIGNED_OUT = "Du är inte inloggad längre. Logga in och försök igen.";
const NO_RIGHTS =
  "Din roll kan inte ändra träningsplaner. Be en tränare eller admin om hjälp.";

const failure = (message: string): ActionResult => ({ ok: false, message });
const refused = (error: { message: string; code?: string }) =>
  error.message.includes("row-level security") || error.code === "42501";

/** Saves the whole plan. The page sends it a moment after each change. */
export async function saveTrainingPlan(
  clubId: string,
  input: unknown,
): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team) return failure(SIGNED_OUT);
  const parsed = planInput.safeParse(input);
  if (!parsed.success)
    return failure("Passet kunde inte läsas. Ladda om sidan och försök igen.");
  const plan = parsed.data;
  const { error, count } = await context.supabase
    .from("training_plans")
    .update(
      {
        held_on: plan.heldOn,
        starts_at: plan.startsAt,
        title: plan.title,
        expected_players: plan.expectedPlayers,
        absent: plan.absent,
        parts: readParts(plan.parts),
      },
      { count: "exact" },
    )
    .eq("id", plan.id)
    .eq("team_id", context.team.id);
  if (error)
    return failure(
      refused(error) ? NO_RIGHTS : "Det gick inte att spara. Försök igen.",
    );
  if (!count) return failure(NO_RIGHTS);
  revalidatePath(`/klubb/${clubId}/fys/plan`);
  return { ok: true };
}

/**
 * A new session on a day, empty or as a copy of another session (e.g. last
 * week's). Returns its id so the page can open it.
 */
export async function createTrainingPlan(
  clubId: string,
  heldOn: string,
  copyOf?: string,
  startsAt?: string | null,
): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team) return failure(SIGNED_OUT);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(heldOn))
    return failure("Välj en dag för passet.");
  let row: {
    title: string;
    starts_at: string | null;
    expected_players: number | null;
    parts: unknown;
  } = {
    title: "",
    starts_at: startsAt && /^\d{2}:\d{2}$/.test(startsAt) ? startsAt : null,
    expected_players: null,
    parts: [emptyPart()],
  };
  if (copyOf) {
    if (!isUuid(copyOf)) return failure("Passet finns inte längre.");
    const { data } = await context.supabase
      .from("training_plans")
      .select("title, starts_at, expected_players, parts")
      .eq("id", copyOf)
      .eq("team_id", context.team.id)
      .maybeSingle();
    if (!data) return failure("Passet finns inte längre.");
    row = { ...data, parts: copyParts(readParts(data.parts)) };
  }
  // Players who aren't Spelbar (Begränsad, Ej spelbar, away for a holiday …)
  // start as away (TJ, 2026-12-28); the coach changes it by hand in Närvaro.
  const { data: squad } = await context.supabase
    .from("players")
    .select("id, full_name")
    .eq("team_id", context.team.id);
  const availability = await loadPlayerAvailability(
    context.supabase,
    (squad ?? []).map((p) => ({
      id: p.id as string,
      name: p.full_name as string,
    })),
    heldOn,
  );
  const absent = availability
    .filter((a) => a.status !== "available")
    .map((a) => a.id)
    .slice(0, 80);
  const { data, error } = await context.supabase
    .from("training_plans")
    .insert({ team_id: context.team.id, held_on: heldOn, absent, ...row })
    .select("id")
    .single();
  if (error || !data)
    return failure(
      error && refused(error)
        ? NO_RIGHTS
        : "Det gick inte att skapa passet. Försök igen.",
    );
  revalidatePath(`/klubb/${clubId}/fys/plan`);
  return { ok: true, id: data.id as string };
}

export async function deleteTrainingPlan(
  clubId: string,
  planId: string,
): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team || !isUuid(planId)) return failure(SIGNED_OUT);
  const { error, count } = await context.supabase
    .from("training_plans")
    .delete({ count: "exact" })
    .eq("id", planId)
    .eq("team_id", context.team.id);
  if (error) return failure("Det gick inte att ta bort. Försök igen.");
  if (!count) return failure(NO_RIGHTS);
  revalidatePath(`/klubb/${clubId}/fys/plan`);
  return { ok: true };
}

/** A month of the calendar that opens on Nytt pass. */
export async function loadTrainingPlanMonth(
  clubId: string,
  month: string,
): Promise<PlanCalendarMonth | null> {
  const context = await loadClubContext(clubId);
  if (!context?.team || !parseMonth(month)) return null;
  return loadPlanMonth(context, clubId, month, todayIso());
}
