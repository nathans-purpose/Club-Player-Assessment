import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { SeasonCalendar } from "@/lib/season/calendar";
import { addDays } from "@/lib/season/calendar";
import { cleanLayout } from "./custom";
import type { HomeChoice } from "./custom-data";
import { hasDynamicHem, situationLayout } from "./dynamic";
import { boardSituation, matchSituation, situationKey, situationKind, type Situation } from "./situation";
import type { HomeSlot } from "./summary";

export type DynamicHome = {
  /** The member's answer to the pop-up: null when not asked yet. */
  dynamic: boolean | null;
  /** Whether the role's Hem changes with the situation at all (the pop-up is only asked then). */
  offered: boolean;
  /** The situation right now, when the Hem is dynamic and Regia can tell. */
  situation: Situation | null;
  /** The cards to show. */
  slots: HomeSlot[];
};

/** The member's answer to "Vill du att Hem ändras efter läget?", null when not asked yet. */
export async function loadDynamicSetting(supabase: SupabaseClient, clubId: string): Promise<boolean | null> {
  const { data } = await supabase.from("home_settings").select("dynamic").eq("club_id", clubId).maybeSingle();
  return data ? Boolean(data.dynamic) : null;
}

/** The situation a role is in today, read from the season's dates, matches and the board's meetings. */
export async function loadSituation(
  supabase: SupabaseClient,
  { clubId, area, seasonId, calendar, today }: { clubId: string; area: HomeChoice["roleArea"]; seasonId: string | null; calendar: SeasonCalendar | null; today: string },
): Promise<Situation | null> {
  const kind = situationKind(area);
  if (kind === "match") {
    const { data } = seasonId
      ? await supabase
          .from("season_matches")
          .select("played_on")
          .eq("season_id", seasonId)
          .gte("played_on", addDays(today, -7))
          .lte("played_on", addDays(today, 14))
      : { data: [] };
    return matchSituation(today, calendar, (data ?? []).map((m) => m.played_on as string | null));
  }
  if (kind === "board") {
    // The database decides who reads the meetings; without them the board's year is ordinary.
    const { data } = await supabase
      .from("board_meetings")
      .select("held_on, kind")
      .eq("club_id", clubId)
      .gte("held_on", today)
      .lte("held_on", addDays(today, 31));
    return boardSituation(
      today,
      (data ?? []).map((m) => ({ heldOn: m.held_on as string, annual: m.kind === "annual" || m.kind === "extra_annual" })),
    );
  }
  return null;
}

/**
 * Which cards Hem shows: with a dynamic Hem the situation's (the member's
 * own arrangement of it, else Regia's), otherwise the member's own Hem or the
 * role's, as before.
 */
export async function loadDynamicHome(
  supabase: SupabaseClient,
  choice: HomeChoice,
  { clubId, seasonId, calendar, today }: { clubId: string; seasonId: string | null; calendar: SeasonCalendar | null; today: string },
): Promise<DynamicHome> {
  const offered = hasDynamicHem(choice.roleArea);
  const fixed = choice.own ?? choice.standard;
  if (!offered) return { dynamic: null, offered, situation: null, slots: fixed };
  const dynamic = await loadDynamicSetting(supabase, clubId);
  if (!dynamic) return { dynamic, offered, situation: null, slots: fixed };
  const situation = await loadSituation(supabase, { clubId, area: choice.roleArea, seasonId, calendar, today });
  if (!situation) return { dynamic, offered, situation, slots: fixed };
  const own = await loadSituationLayout(supabase, clubId, choice, situation);
  return { dynamic, offered, situation, slots: own ?? situationLayout(choice.menu, choice.roleArea, situation) };
}

/** The member's own arrangement of a situation's Hem, if they have made one that can still be shown. */
export async function loadSituationLayout(
  supabase: SupabaseClient,
  clubId: string,
  choice: HomeChoice,
  situation: Situation,
): Promise<HomeSlot[] | null> {
  const { data } = await supabase
    .from("home_layouts")
    .select("slots")
    .eq("club_id", clubId)
    .eq("area", situationKey(choice.area, situation))
    .maybeSingle();
  return data ? cleanLayout(data.slots, choice.menu) : null;
}
