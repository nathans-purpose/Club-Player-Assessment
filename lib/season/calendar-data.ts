import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import type { DateKind, SeasonCalendar, TrainingPeriod } from "./calendar";

type Supabase = ClubContext["supabase"];

/** The active season's dates and training schedule. Null without a season. */
export async function loadSeasonCalendar(supabase: Supabase, seasonId: string | null | undefined): Promise<SeasonCalendar | null> {
  if (!seasonId) return null;
  const [{ data: season }, { data: dates }, { data: periods }] = await Promise.all([
    supabase.from("seasons").select("id, label, has_cup, squad_confirm_days").eq("id", seasonId).maybeSingle(),
    supabase.from("season_dates").select("kind, on_date, exact, note").eq("season_id", seasonId).order("on_date"),
    supabase
      .from("training_periods")
      .select("name, from_month, to_month, weekdays, per_week, sort_order")
      .eq("season_id", seasonId)
      .order("sort_order"),
  ]);
  if (!season) return null;
  const month = (d: string | null) => (d ? d.slice(0, 7) : null);
  return {
    seasonId: season.id as string,
    label: season.label as string,
    hasCup: season.has_cup as boolean | null,
    confirmDays: season.squad_confirm_days as number,
    dates: (dates ?? []).map((d) => ({
      kind: d.kind as DateKind,
      date: d.on_date as string,
      exact: d.exact as boolean,
      note: d.note as string | null,
    })),
    periods: (periods ?? []).map(
      (p): TrainingPeriod => ({
        name: p.name as string,
        fromMonth: month(p.from_month as string | null),
        toMonth: month(p.to_month as string | null),
        weekdays: (p.weekdays as number[]) ?? [],
        perWeek: p.per_week as number | null,
      }),
    ),
  };
}

/** May the signed-in member mark who stays in the squad? Asks the database's has_club_permission(). */
export async function canConfirmSquad(context: ClubContext): Promise<boolean> {
  if (context.role === "admin") return true;
  const { data } = await context.supabase.rpc("has_club_permission", {
    p_club_id: context.club.id,
    p_permission: "confirm_squad",
  });
  return data === true;
}

/** The staff roles allowed to confirm the squad. */
export async function loadSquadConfirmers(supabase: Supabase, clubId: string): Promise<string[]> {
  const { data } = await supabase
    .from("club_permissions")
    .select("staff_role_id")
    .eq("club_id", clubId)
    .eq("permission", "confirm_squad");
  return (data ?? []).map((r) => r.staff_role_id as string);
}

export type SquadDecision = "staying" | "leaving";

/** This season's marks, by player id. */
export async function loadSquadDecisions(supabase: Supabase, seasonId: string): Promise<Map<string, SquadDecision>> {
  const { data } = await supabase.from("squad_decisions").select("player_id, status").eq("season_id", seasonId);
  return new Map((data ?? []).map((r) => [r.player_id as string, r.status as SquadDecision]));
}
