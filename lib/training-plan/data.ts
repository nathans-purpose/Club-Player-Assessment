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
 * For Hem's Träningsplan card: the coming plans, nearest first, or the latest
 * one when nothing is planned ahead.
 */
export async function loadHomePlans(
  supabase: Supabase,
  teamId: string,
  today: string,
): Promise<{ coming: TrainingPlan[]; latest: TrainingPlan | null }> {
  const [coming, latest] = await Promise.all([
    supabase
      .from("training_plans")
      .select(COLUMNS)
      .eq("team_id", teamId)
      .gte("held_on", today)
      .order("held_on")
      .order("starts_at", { nullsFirst: true })
      .limit(5),
    supabase
      .from("training_plans")
      .select(COLUMNS)
      .eq("team_id", teamId)
      .lt("held_on", today)
      .order("held_on", { ascending: false })
      .limit(1),
  ]);
  return {
    coming: ((coming.data ?? []) as PlanRow[]).map(planFromRow),
    latest: latest.data?.[0] ? planFromRow(latest.data[0] as PlanRow) : null,
  };
}
