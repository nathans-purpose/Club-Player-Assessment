import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { loadOverview } from "@/lib/overview-data";
import { averageScores } from "@/lib/playing-idea/fit";
import { loadPlayingIdea, loadStaff } from "@/lib/playing-idea/data";
import { DEFAULT_FORMATION, isFormation, SLOT_KEYS } from "@/lib/playing-idea/formations";
import { FORMATION_IN, FORMATION_OUT, optionLabel, roleKey } from "@/lib/playing-idea/questions";
import { loadAvailability, loadMatchesPlayed } from "@/lib/staff-tabs/data";
import { formationsOf, type Format } from "./formations";
import type { Tactic, TacticPlayer } from "./model";
import { tacticFromRow } from "./parse";

export const TACTIC_SELECT = "id, name, formation_in, formation_out, mentality, lineup, roles, bench, situations, notes, layout";

/** What the playing idea says about the shape: formations with and without the ball, the role per slot, the style. */
export type IdeaShape = {
  formationIn: string;
  formationOut: string;
  roles: Record<string, string>;
  /** "Hur tar ni er framåt?" in words, when answered. */
  style: string | null;
  /** True when the playing idea has a formation at all. */
  answered: boolean;
};

export type TacticsPage = {
  tactics: Tactic[];
  players: TacticPlayer[];
  idea: IdeaShape;
  canWrite: boolean;
  format: Format;
};

function defaultFormation(format: Format, idea: string): string {
  if (format === 11) return idea;
  return formationsOf(format)[0]!;
}

export async function loadTacticsPage(
  context: ClubContext & { team: NonNullable<ClubContext["team"]>; season: NonNullable<ClubContext["season"]> },
): Promise<TacticsPage> {
  const { supabase, team, season, role } = context;
  const [overview, { answers }, staff, { data: tacticRows }, { data: attributeRows }] = await Promise.all([
    loadOverview(context),
    loadPlayingIdea(supabase, team.id),
    loadStaff(context),
    supabase.from("team_tactics").select(TACTIC_SELECT).eq("team_id", team.id).order("sort_order").order("created_at"),
    supabase
      .from("assessments")
      .select("player_id, assessment_attribute_scores(attribute_key, score)")
      .eq("season_id", season.id)
      .eq("status", "submitted")
      .returns<{ player_id: string; assessment_attribute_scores: { attribute_key: string; score: number }[] | null }[]>(),
  ]);

  const playerIds = overview.players.map((p) => p.id);
  const [availability, played] = await Promise.all([
    loadAvailability(supabase, playerIds),
    loadMatchesPlayed(supabase, season.id),
  ]);
  const scoresByPlayer = new Map<string, { attribute_key: string; score: number }[]>();
  for (const row of attributeRows ?? []) {
    const list = scoresByPlayer.get(row.player_id) ?? [];
    list.push(...(row.assessment_attribute_scores ?? []));
    scoresByPlayer.set(row.player_id, list);
  }

  const players: TacticPlayer[] = overview.players.map((p) => ({
    id: p.id,
    shirtNumber: p.shirtNumber,
    fullName: p.fullName,
    total: p.totalAverage,
    positions: p.positions.map(({ code, level }) => ({ code, level })),
    attributes: averageScores(scoresByPlayer.get(p.id) ?? []),
    availability: availability.get(p.id) ?? null,
    matches: played.reported ? (played.counts.get(p.id) ?? 0) : (p.stats.matches ?? null),
  }));

  const ideaIn = isFormation(answers[FORMATION_IN]) ? answers[FORMATION_IN] : DEFAULT_FORMATION;
  const ideaOut = isFormation(answers[FORMATION_OUT]) ? answers[FORMATION_OUT] : ideaIn;
  const roles: Record<string, string> = {};
  for (const key of SLOT_KEYS) {
    const value = answers[roleKey(key)];
    if (value) roles[key] = value;
  }
  const format: Format = [11, 9, 7, 5].includes(team.gameFormat) ? (team.gameFormat as Format) : 11;
  const idea: IdeaShape = {
    formationIn: defaultFormation(format, ideaIn),
    formationOut: defaultFormation(format, ideaOut),
    roles,
    style: optionLabel("game.style", answers["game.style"]) ?? null,
    answered: isFormation(answers[FORMATION_IN]),
  };

  // Any of the member's roles may give the right (one person can hold several).
  const canWrite = role === "admin" || staff.mine.some((r) => ["coaching", "scouting", "sporting"].includes(r.area));

  return {
    tactics: (tacticRows ?? []).map((r) => tacticFromRow(r as Parameters<typeof tacticFromRow>[0])),
    players,
    idea,
    canWrite,
    format,
  };
}
