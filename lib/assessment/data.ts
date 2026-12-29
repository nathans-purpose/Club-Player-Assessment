import "server-only";
import { cookies } from "next/headers";
import { VIEW_SEASON_COOKIE } from "@/lib/season/look-back";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { setRequestTexts } from "@/lib/i18n";
import type { Assessment, AssessmentStatus, AttendanceValue, Category } from "@/lib/calc";
import type { SquadGroup } from "@/lib/players/squad-groups";
import type { PositionCode, PositionLevel } from "@/lib/positions";
import { createClient } from "@/lib/supabase/server";
import { parseFeatures, type ClubFeature } from "@/lib/settings/features";
import { type ChapterSeason, isSeasonFormat, previousSeason, type SeasonFormat, startState } from "@/lib/season/chapter";
import { isAttributeKey, isPositionGroup } from "@/lib/playing-idea/attributes";
import type { Profile } from "@/lib/playing-idea/fit";
import { hasProfile, ideaCategories, ideaScoreRows } from "@/lib/playing-idea/rating";
import { attributeRatingKey, type FormCategory, type FormState, fromPayload, type Payload, scoreKey } from "./form";
import type { LeaderScale } from "./scale";
import { type AssessmentList, type AssessmentMode, effectiveProfile, isAssessmentMode, parseAssessmentList } from "./mode";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** How a member reaches a team: admin (every team), works in it, or may only look. */
export type TeamAccess = "admin" | "member" | "viewer";

/** A team the member may open, in the order the club's admin set. */
export type TeamOption = { id: string; name: string; access: TeamAccess };

export type ClubContext = {
  supabase: Supabase;
  userId: string;
  role: "admin" | "leader";
  /** Set while someone from Regia is inside the club to help (Admin › Föreningar): until when. */
  supportUntil: string | null;
  /** Every team this member may open, in the club's order. */
  teams: TeamOption[];
  /** False when the member may only look at the team on screen. */
  canEditTeam: boolean;
  club: {
    id: string;
    name: string;
    /** Optional short name such as SFC; see lib/club/label.ts. */
    shortName: string | null;
    crestUrl: string | null;
    anonymousLeaderView: boolean;
    screenFriendly: boolean;
    /** The optional parts of the app the club uses (lib/settings/features.ts). */
    features: ClubFeature[];
    /** Calendar year (2027) or autumn to spring (2026/27). */
    seasonFormat: SeasonFormat;
    seasonStartMonth: number;
  };
  team: {
    id: string;
    name: string;
    access: TeamAccess;
    gameFormat: number;
    hasMinors: boolean;
    guardianInfoConfirmedAt: string | null;
  } | null;
  /**
   * The season on screen: the active one, or a closed one the member chose to
   * look back at (read-only). Writes for the current season use activeSeason.
   */
  season: ContextSeason | null;
  /** The team's active season. */
  activeSeason: ContextSeason | null;
  /**
   * True while a closed season is on screen. Actions that save from a
   * season's pages refuse while this is set and write to activeSeason, so
   * nothing from an old page lands in the wrong season. `season` itself
   * stays the viewed one in actions too: Next renders the page again in the
   * same request after an action, and the top bar must keep the chosen year.
   */
  viewingPast: boolean;
  /** The team's seasons, newest first: the active one and the closed ones. */
  seasons: ChapterSeason[];
};

export type ContextSeason = { id: string; label: string; startsOn: string | null; endsOn: string | null; closed: boolean };

export { VIEW_SEASON_COOKIE } from "@/lib/season/look-back";

/** Cookie holding the team a member chose in a club (one per club). */
export function teamCookie(clubId: string): string {
  return `cpa-team-${clubId}`;
}

/**
 * The signed-in user's view of a club: their role, the team they chose (or the
 * first one they work in) and its active season. Null when signed out or not a member. Cached per request,
 * since the layout's header and the page both need it. Also puts the club's
 * text overrides in place, so every `t()` after this uses them.
 */
export const loadClubContext = cache(async (clubId: string): Promise<ClubContext | null> => {
  if (!isUuid(clubId)) return null;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const [{ data: membership }, { data: club }, { data: teamRows }, { data: accessRows }, { data: texts }, cookieStore] =
    await Promise.all([
      supabase.from("club_members").select("role, all_teams, support_until").eq("club_id", clubId).eq("user_id", userId).maybeSingle(),
      supabase
        .from("clubs")
        .select("id, name, short_name, crest_url, anonymous_leader_view, screen_friendly, features, season_format, season_start_month")
        .eq("id", clubId)
        .maybeSingle(),
      // The database only returns the teams this member may open.
      supabase
        .from("teams")
        .select("id, name, game_format, has_minors, guardian_info_confirmed_at")
        .eq("club_id", clubId)
        .order("sort_order")
        .order("created_at"),
      supabase.from("team_access").select("team_id, level").eq("club_id", clubId).eq("user_id", userId),
      supabase.from("ui_text_overrides").select("key, value").eq("club_id", clubId),
      cookies(),
    ]);
  if (!membership || !club) return null;
  setRequestTexts(Object.fromEntries((texts ?? []).map((row) => [row.key as string, row.value as string])));

  const levels = new Map((accessRows ?? []).map((row) => [row.team_id as string, row.level as "member" | "viewer"]));
  const accessOf = (teamId: string): TeamAccess =>
    membership.role === "admin" ? "admin" : membership.all_teams ? "member" : (levels.get(teamId) ?? "viewer");
  const teams: TeamOption[] = (teamRows ?? []).map((row) => ({ id: row.id, name: row.name, access: accessOf(row.id) }));
  // The team the member chose last in this club, else the first one they may work in.
  const chosenId = cookieStore.get(teamCookie(clubId))?.value;
  const team =
    (teamRows ?? []).find((row) => row.id === chosenId) ??
    (teamRows ?? []).find((row) => accessOf(row.id) !== "viewer") ??
    (teamRows ?? [])[0] ??
    null;
  const teamAccess = team ? accessOf(team.id) : null;

  const loadSeasonRows = () =>
    team
      ? supabase.from("seasons").select("id, label, is_active, starts_on, ends_on, closed_at").eq("team_id", team.id)
      : Promise.resolve({ data: [] as never[] });
  const first = await loadSeasonRows();
  let seasonRows = first.data;
  // Once the season is over and nobody started the next, the first visit
  // starts it with everything carried over (start_new_season checks the date).
  const ended = (seasonRows ?? []).find((s) => s.is_active && s.ends_on && startState({ endsOn: s.ends_on }, new Date()) === "over");
  if (team && ended && teamAccess !== "viewer") {
    const { error } = await supabase.rpc("start_new_season", { p_team_id: team.id, p_auto: true });
    if (!error) seasonRows = (await loadSeasonRows()).data;
  }
  const seasons: ChapterSeason[] = (seasonRows ?? [])
    .map((s) => ({
      id: s.id as string,
      label: s.label as string,
      isActive: s.is_active as boolean,
      startsOn: s.starts_on as string | null,
      endsOn: s.ends_on as string | null,
      closed: s.closed_at !== null,
    }))
    // Seasons made for planning ahead are not chapters yet.
    .filter((s) => s.isActive || s.closed)
    .sort((a, b) => (b.startsOn ?? "").localeCompare(a.startsOn ?? "") || b.label.localeCompare(a.label, "sv"));
  const toContext = (s: ChapterSeason | undefined): ContextSeason | null =>
    s ? { id: s.id, label: s.label, startsOn: s.startsOn, endsOn: s.endsOn, closed: s.closed } : null;
  const activeSeason = toContext(seasons.find((s) => s.isActive));
  const viewed = toContext(seasons.find((s) => s.closed && s.id === cookieStore.get(VIEW_SEASON_COOKIE)?.value));

  return {
    supabase,
    userId,
    role: membership.role as "admin" | "leader",
    supportUntil: (membership.support_until as string | null) ?? null,
    teams,
    canEditTeam: teamAccess !== "viewer",
    club: {
      id: club.id,
      name: club.name,
      shortName: (club.short_name as string | null) ?? null,
      crestUrl: club.crest_url,
      anonymousLeaderView: club.anonymous_leader_view,
      screenFriendly: club.screen_friendly,
      features: parseFeatures(club.features as unknown[] | null),
      seasonFormat: isSeasonFormat(club.season_format) ? club.season_format : "calendar",
      seasonStartMonth: (club.season_start_month as number | null) ?? 1,
    },
    team: team
      ? {
          id: team.id,
          name: team.name,
          access: teamAccess ?? "viewer",
          gameFormat: team.game_format,
          hasMinors: team.has_minors,
          guardianInfoConfirmedAt: team.guardian_info_confirmed_at,
        }
      : null,
    season: viewed ?? activeSeason,
    activeSeason,
    viewingPast: viewed !== null,
    seasons,
  };
});

/**
 * For pages: signed-out visitors go to the login page; anyone who is not a
 * member gets a 404, so club ids cannot be probed.
 */
export async function requireClubMember(clubId: string): Promise<ClubContext> {
  const context = await loadClubContext(clubId);
  if (context) return context;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/logga-in");
  notFound();
}

/** For admin-only pages: leaders get a 404, as if the page did not exist. */
export async function requireClubAdmin(clubId: string): Promise<ClubContext> {
  const context = await requireClubMember(clubId);
  if (context.role !== "admin") notFound();
  return context;
}

export type Player = {
  id: string;
  shirtNumber: string | null;
  fullName: string;
  squadGroup: SquadGroup | null;
};

/**
 * Active players in list order: by shirt number, then name. With a closed
 * season, the players who were in the squad when that season closed.
 */
export async function loadPlayers(
  supabase: Supabase,
  teamId: string,
  season?: Pick<ContextSeason, "id" | "closed"> | null,
): Promise<Player[]> {
  const query = supabase.from("players").select("id, shirt_number, full_name, squad_group").eq("team_id", teamId);
  let data;
  if (season?.closed) {
    const { data: roster } = await supabase.from("season_rosters").select("player_id").eq("season_id", season.id);
    ({ data } = await query.in("id", (roster ?? []).map((r) => r.player_id as string)));
  } else {
    ({ data } = await query.eq("is_active", true));
  }
  const number = (n: string | null) => (n && /^\d+$/.test(n) ? Number(n) : Number.POSITIVE_INFINITY);
  return (data ?? [])
    .map((p) => ({
      id: p.id as string,
      shirtNumber: p.shirt_number as string | null,
      fullName: p.full_name as string,
      squadGroup: p.squad_group as SquadGroup | null,
    }))
    .sort(
      (a, b) =>
        number(a.shirtNumber) - number(b.shirtNumber) ||
        (a.shirtNumber ?? "").localeCompare(b.shirtNumber ?? "", "sv") ||
        a.fullName.localeCompare(b.fullName, "sv"),
    );
}

type CategoryRow = {
  id: string;
  name: string;
  question: string | null;
  is_active: boolean;
  sort_order: number;
  subcategories: { id: string; name: string; is_active: boolean; sort_order: number }[];
};

/** How the team's players are assessed (Inställningar › Bedömning); see lib/assessment/mode.ts. */
export async function loadAssessmentSetup(
  supabase: Supabase,
  teamId: string,
): Promise<{ mode: AssessmentMode | null; list: AssessmentList }> {
  const { data } = await supabase.from("teams").select("assessment_mode, assessment_list").eq("id", teamId).maybeSingle();
  return {
    mode: isAssessmentMode(data?.assessment_mode) ? data.assessment_mode : null,
    list: parseAssessmentList(data?.assessment_list),
  };
}

/** The team's requirement profile (Identitet › Kravprofil), or null when none is saved. */
export async function loadProfile(supabase: Supabase, teamId: string): Promise<Profile | null> {
  const { data } = await supabase.from("position_profiles").select("position_group, attribute_key, importance").eq("team_id", teamId);
  const profile: Profile = { GK: {}, CB: {}, FB: {}, CM: {}, W: {}, ST: {} };
  for (const row of data ?? []) {
    if (isPositionGroup(row.position_group) && isAttributeKey(row.attribute_key) && (row.importance === 2 || row.importance === 3)) {
      profile[row.position_group][row.attribute_key] = row.importance;
    }
  }
  return hasProfile(profile) ? profile : null;
}

/**
 * All of the team's categories (for calculations) and the active ones (for the
 * form). With a requirement profile the card asks the position's attributes
 * instead (`profile`), and `all` also holds one summary category per attribute
 * group, so summaries cover both older category scores and attribute scores.
 */
export async function loadCategories(
  supabase: Supabase,
  teamId: string,
): Promise<{ all: Category[]; form: FormCategory[]; profile: Profile | null }> {
  const [{ data }, stored, setup] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, question, is_active, sort_order, subcategories(id, name, is_active, sort_order)")
      .eq("team_id", teamId)
      .order("sort_order")
      .returns<CategoryRow[]>(),
    loadProfile(supabase, teamId),
    loadAssessmentSetup(supabase, teamId),
  ]);
  // Per position, all attributes or the team's own list (lib/assessment/mode.ts).
  const profile = effectiveProfile(setup.mode, stored, setup.list);
  const rows = (data ?? []).map((c) => ({
    ...c,
    subcategories: [...c.subcategories].sort((a, b) => a.sort_order - b.sort_order),
  }));
  return {
    profile,
    all: [
      ...rows.map((c) => ({
        id: c.id,
        name: c.name,
        isActive: c.is_active,
        subcategories: c.subcategories.map((s) => ({ id: s.id, name: s.name, isActive: s.is_active })),
      })),
      ...ideaCategories(profile ?? stored),
    ],
    form: rows
      .filter((c) => c.is_active)
      .map((c) => ({
        id: c.id,
        name: c.name,
        question: c.question,
        subcategories: c.subcategories.filter((s) => s.is_active).map((s) => ({ id: s.id, name: s.name })),
      })),
  };
}

export type Phase = { id: string; name: string; startsOn: string | null; endsOn: string | null };

export async function loadPhases(supabase: Supabase, seasonId: string): Promise<Phase[]> {
  const { data } = await supabase
    .from("season_phases")
    .select("id, name, starts_on, ends_on")
    .eq("season_id", seasonId)
    .order("sort_order");
  return (data ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
    startsOn: p.starts_on as string | null,
    endsOn: p.ends_on as string | null,
  }));
}

/** Positions shown on the team's pitch (spec: a target row means shown). */
export async function loadPositionTargets(
  supabase: Supabase,
  teamId: string,
): Promise<{ code: PositionCode; target: number }[]> {
  const { data } = await supabase.from("position_targets").select("position_code, target_count").eq("team_id", teamId);
  return (data ?? []).map((r) => ({ code: r.position_code as PositionCode, target: r.target_count as number }));
}

export const ASSESSMENT_SELECT =
  "id, player_id, leader_id, status, comment, submitted_at, " +
  "assessment_scores(category_id, subcategory_id, score), " +
  "assessment_positions(position_code, level), " +
  "assessment_attendance(phase_id, value), " +
  "assessment_attribute_scores(attribute_key, score)";

export type AssessmentRow = {
  id: string;
  player_id: string;
  leader_id: string;
  status: AssessmentStatus;
  comment: string | null;
  submitted_at: string | null;
  assessment_scores: { category_id: string; subcategory_id: string | null; score: number }[];
  assessment_positions: { position_code: string; level: number }[];
  assessment_attendance: { phase_id: string; value: number }[];
  assessment_attribute_scores: { attribute_key: string; score: number }[];
};

export function toCalcAssessment(row: AssessmentRow): Assessment {
  return {
    leaderId: row.leader_id,
    status: row.status,
    scores: [
      ...row.assessment_scores.map((s) => ({
        categoryId: s.category_id,
        subcategoryId: s.subcategory_id,
        score: s.score,
      })),
      ...ideaScoreRows(row.assessment_attribute_scores ?? []),
    ],
    positions: row.assessment_positions.map((p) => ({
      code: p.position_code as PositionCode,
      level: p.level as PositionLevel,
    })),
    attendance: row.assessment_attendance.map((a) => ({ phaseId: a.phase_id, value: a.value as AttendanceValue })),
  };
}

export function toPayloadFromRow(row: AssessmentRow): Payload {
  const calc = toCalcAssessment(row);
  return {
    comment: row.comment ?? "",
    scores: row.assessment_scores.map((s) => ({ categoryId: s.category_id, subcategoryId: s.subcategory_id, score: s.score })),
    positions: calc.positions,
    attendance: calc.attendance,
    attributeScores: (row.assessment_attribute_scores ?? []).map((a) => ({ key: a.attribute_key, score: a.score })),
  };
}

async function loadOwnPlayerIds(supabase: Supabase, seasonId: string, userId: string, status: AssessmentStatus) {
  const { data } = await supabase
    .from("assessments")
    .select("player_id")
    .eq("season_id", seasonId)
    .eq("leader_id", userId)
    .eq("status", status);
  return (data ?? []).map((r) => r.player_id as string);
}

/** Player ids this leader has submitted in the season. */
export async function loadSubmittedPlayerIds(supabase: Supabase, seasonId: string, userId: string): Promise<string[]> {
  return loadOwnPlayerIds(supabase, seasonId, userId, "submitted");
}

/** This leader's own status per player in the season (players without an assessment are left out). */
export async function loadMyStatuses(
  supabase: Supabase,
  seasonId: string,
  userId: string,
): Promise<Map<string, AssessmentStatus>> {
  const { data } = await supabase
    .from("assessments")
    .select("player_id, status")
    .eq("season_id", seasonId)
    .eq("leader_id", userId);
  return new Map((data ?? []).map((a) => [a.player_id as string, a.status as AssessmentStatus]));
}

/** Player ids this leader has skipped ("Hoppa över") in the season. */
export async function loadSkippedPlayerIds(supabase: Supabase, seasonId: string, userId: string): Promise<string[]> {
  return loadOwnPlayerIds(supabase, seasonId, userId, "skipped");
}

/**
 * The leader's own scale: every score this leader has given in the season
 * (drafts and submitted, not skipped), per rating key, with the player's name.
 */
export async function loadLeaderScale(
  supabase: Supabase,
  seasonId: string,
  userId: string,
  players: readonly Pick<Player, "id" | "fullName" | "squadGroup">[],
): Promise<LeaderScale> {
  const { data } = await supabase
    .from("assessments")
    .select("player_id, assessment_scores(category_id, subcategory_id, score), assessment_attribute_scores(attribute_key, score)")
    .eq("season_id", seasonId)
    .eq("leader_id", userId)
    .in("status", ["draft", "submitted"])
    .returns<
      Pick<AssessmentRow, "player_id" | "assessment_scores" | "assessment_attribute_scores">[]
    >();
  const byId = new Map(players.map((p) => [p.id, p]));
  const scale: LeaderScale = {};
  for (const row of data ?? []) {
    const player = byId.get(row.player_id);
    if (!player) continue;
    const rated = [
      ...row.assessment_scores.map((s) => ({ key: scoreKey(s.category_id, s.subcategory_id), score: s.score })),
      ...(row.assessment_attribute_scores ?? []).map((a) => ({ key: attributeRatingKey(a.attribute_key), score: a.score })),
    ];
    for (const s of rated) {
      const key = s.key;
      (scale[key] ??= []).push({
        playerId: row.player_id,
        name: player.fullName,
        squadGroup: player.squadGroup,
        score: s.score,
      });
    }
  }
  return scale;
}

/** What a leader sent in for a player last season, shown when rating them again. */
export type PreviousRatings = { label: string } & Pick<FormState, "scores" | "positions">;

/** The season before the one on screen, when the current season is on screen. */
export function previousSeasonOf(context: Pick<ClubContext, "seasons" | "season" | "viewingPast">) {
  if (context.viewingPast || !context.season) return null;
  return previousSeason(context.seasons, context.season);
}

/**
 * The leader's own submitted ratings of one player in the season before the
 * one on screen. Null in a team's first season or when the leader didn't rate
 * the player then. Never filled in by itself: the card only shows them.
 */
export async function loadPreviousRatings(context: ClubContext, playerId: string): Promise<PreviousRatings | null> {
  const previous = previousSeasonOf(context);
  if (!previous) return null;
  const { data } = await context.supabase
    .from("assessments")
    .select(ASSESSMENT_SELECT)
    .eq("season_id", previous.id)
    .eq("player_id", playerId)
    .eq("leader_id", context.userId)
    .eq("status", "submitted")
    .maybeSingle<AssessmentRow>();
  if (!data) return null;
  const { scores, positions } = fromPayload(toPayloadFromRow(data));
  return { label: previous.label, scores, positions };
}
