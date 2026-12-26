import "server-only";

import type { Supabase } from "@/lib/staff-tabs/data";
import { planFromRow, type PlanRow } from "./parse";
import type { TrainingPlan } from "./model";

const COLUMNS =
  "id, held_on, starts_at, title, expected_players, absent, parts";

/** The team's plans, newest day first. */
export async function loadPlans(
  supabase: Supabase,
  teamId: string,
): Promise<TrainingPlan[]> {
  const { data } = await supabase
    .from("training_plans")
    .select(COLUMNS)
    .eq("team_id", teamId)
    .order("held_on", { ascending: false })
    .order("starts_at", { ascending: false, nullsFirst: false })
    .limit(200);
  return ((data ?? []) as PlanRow[]).map(planFromRow);
}

export async function loadPlan(
  supabase: Supabase,
  teamId: string,
  planId: string,
): Promise<TrainingPlan | null> {
  const { data } = await supabase
    .from("training_plans")
    .select(COLUMNS)
    .eq("team_id", teamId)
    .eq("id", planId)
    .maybeSingle();
  return data ? planFromRow(data as PlanRow) : null;
}

/**
 * The plan to open first: the next one from today, else the latest one.
 * Plans are sorted newest first.
 */
export function pickPlan(
  plans: TrainingPlan[],
  today: string,
): TrainingPlan | null {
  const upcoming = plans.filter((p) => p.heldOn >= today);
  return upcoming.at(-1) ?? plans[0] ?? null;
}
