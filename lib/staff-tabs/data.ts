import "server-only";
import { cache } from "react";
import { loadPlayers, requireClubMember, type ClubContext, type Player } from "@/lib/assessment/data";
import { isAttributeKey, isPositionGroup, POSITION_GROUPS, type PositionGroup } from "@/lib/playing-idea/attributes";
import { loadStoredProfile, type StoredProfile } from "@/lib/playing-idea/data";
import { isSubmissionKind, recipientOptions, type RecipientOption, type Submission, type SubmissionReply } from "./submissions";
import { defaultProfile } from "@/lib/playing-idea/profile";
import { isStaffArea, type StaffArea } from "@/lib/playing-idea/staff";
import { isPositionCode, type PositionCode } from "@/lib/positions";
import { isAbsenceReason, playerAvailability, type Absence, type PlayerAvailability } from "./absences";
import { staffAccess, type StaffAccess } from "./access";
import { isAssignmentStatus, isKind, isPriorityLevel, isReceiver, type Assignment } from "./assignments";
import { isAvailability, isQuality, type Availability, type Quality } from "./fitness";
import { isAspect, type Aspect, type Opponent } from "./matches";
import { isFoot, isScoutStatus, playerGroup, type Foot, type Ratings, type ScoutStatus } from "./scouting";

export type Supabase = ClubContext["supabase"];

export type StaffTabContext = ClubContext & {
  team: NonNullable<ClubContext["team"]>;
  area: StaffArea | null;
  roleName: string | null;
  access: StaffAccess;
  trackContracts: boolean;
};

export type MyStaffRoles = {
  /** The main role: Hem is laid out by it, and it is named first. */
  name: string;
  area: StaffArea;
  /** Every role the member holds, the main role first (TJ, 2026-12-25: one person can be several roles). */
  names: string[];
  areas: StaffArea[];
  /** Each role with its area, the main role first. */
  roles: { name: string; area: StaffArea }[];
};

/**
 * The signed-in member's staff roles in a club, for the nav and the pages:
 * the main role (club_members.staff_role_id) and any further roles
 * (club_member_roles). Rights are the sum of all of them. Null when none.
 */
export const loadMyStaffRole = cache(async (context: Pick<ClubContext, "supabase" | "userId" | "club">): Promise<MyStaffRoles | null> => {
  const [{ data: member }, { data: extra }] = await Promise.all([
    context.supabase.from("club_members").select("staff_role_id").eq("club_id", context.club.id).eq("user_id", context.userId).maybeSingle(),
    context.supabase.from("club_member_roles").select("staff_role_id").eq("club_id", context.club.id).eq("user_id", context.userId),
  ]);
  const mainId = (member?.staff_role_id as string | null | undefined) ?? null;
  const ids = [...new Set([mainId, ...(extra ?? []).map((r) => r.staff_role_id as string)].filter((id): id is string => Boolean(id)))];
  if (!ids.length) return null;
  const { data: roleRows } = await context.supabase.from("staff_roles").select("id, name, area, sort_order").in("id", ids).order("sort_order");
  const roles = (roleRows ?? []).flatMap((r) => (isStaffArea(r.area) ? [{ id: r.id as string, name: r.name as string, area: r.area }] : []));
  // The main role first; without one, the first further role stands in as main.
  roles.sort((a, b) => Number(b.id === mainId) - Number(a.id === mainId));
  const main = roles[0];
  if (!main) return null;
  return { name: main.name, area: main.area, names: roles.map((r) => r.name), areas: [...new Set(roles.map((r) => r.area))], roles: roles.map(({ name, area }) => ({ name, area })) };
});

/** For the staff tabs' pages: members only, and the club must have a team. */
export async function requireStaffTab(clubId: string): Promise<StaffTabContext | null> {
  const context = await requireClubMember(clubId);
  if (!context.team) return null;
  const [role, { data: club }] = await Promise.all([
    loadMyStaffRole(context),
    context.supabase.from("clubs").select("track_contracts").eq("id", clubId).maybeSingle(),
  ]);
  return {
    ...context,
    team: context.team,
    area: role?.area ?? null,
    roleName: role?.name ?? null,
    access: staffAccess(role?.areas ?? null, context.role === "admin"),
    trackContracts: Boolean(club?.track_contracts),
  };
}

export type SquadPlayer = Player & {
  birthYear: number | null;
  contractUntil: number | null;
  group: PositionGroup | null;
  /** True when the group is a guess from the squad group (no natural position assessed yet). */
  groupGuessed: boolean;
};

/**
 * Training sessions belong to the season they were held in: from the
 * season's first date (or the first day of the season) to its end.
 */
export function seasonWindow(
  season: { startsOn: string | null; endsOn: string | null; closed: boolean } | null | undefined,
  firstDate: string | null,
): { since: string | null; until: string | null } {
  const since = [firstDate, season?.startsOn].filter((d): d is string => Boolean(d)).sort().at(-1) ?? null;
  return { since, until: season?.closed ? season.endsOn : null };
}

/**
 * Active players with birth year, contract year and position group. With a
 * closed season, the squad as it was then.
 */
export async function loadSquad(
  supabase: Supabase,
  teamId: string,
  seasonId: string | null,
  rosterOf?: { id: string; closed: boolean } | null,
): Promise<SquadPlayer[]> {
  const players = await loadPlayers(supabase, teamId, rosterOf);
  const ids = players.map((p) => p.id);
  if (ids.length === 0) return [];
  const [{ data: details }, { data: positions }] = await Promise.all([
    supabase.from("players").select("id, birth_year, contract_until").in("id", ids),
    seasonId
      ? supabase
          .from("assessment_positions")
          .select("position_code, assessments!inner(player_id, season_id)")
          .eq("level", 3)
          .eq("assessments.season_id", seasonId)
      : Promise.resolve({ data: [] as { position_code: string; assessments: unknown }[] }),
  ]);
  const byId = new Map((details ?? []).map((d) => [d.id as string, d]));
  const natural = new Map<string, PositionCode[]>();
  for (const row of positions ?? []) {
    const a = row.assessments as { player_id: string } | { player_id: string }[] | null;
    const playerId = Array.isArray(a) ? a[0]?.player_id : a?.player_id;
    if (!playerId || !isPositionCode(row.position_code)) continue;
    natural.set(playerId, [...(natural.get(playerId) ?? []), row.position_code]);
  }
  return players.map((p) => ({
    ...p,
    birthYear: (byId.get(p.id)?.birth_year as number | null) ?? null,
    contractUntil: (byId.get(p.id)?.contract_until as number | null) ?? null,
    group: playerGroup(natural.get(p.id) ?? [], p.squadGroup),
    groupGuessed: !natural.get(p.id)?.length && p.squadGroup !== null,
  }));
}

export async function loadAvailability(supabase: Supabase, playerIds: string[]): Promise<Map<string, Availability>> {
  if (playerIds.length === 0) return new Map();
  const { data } = await supabase.from("player_availability").select("player_id, status").in("player_id", playerIds);
  return new Map((data ?? []).flatMap((r) => (isAvailability(r.status) ? [[r.player_id as string, r.status]] : [])));
}

/** When each player is expected back, set by the medical staff. Every member reads it; no reason. */
export async function loadExpectedBack(supabase: Supabase, playerIds: string[]): Promise<Map<string, string>> {
  if (playerIds.length === 0) return new Map();
  const { data } = await supabase
    .from("player_availability")
    .select("player_id, expected_back")
    .in("player_id", playerIds)
    .not("expected_back", "is", null);
  return new Map((data ?? []).map((r) => [r.player_id as string, r.expected_back as string]));
}

/**
 * Absences for other reasons than injury (holiday, studies, work, busy) that
 * are still going on or to come. Every member reads them.
 */
export async function loadAbsences(supabase: Supabase, playerIds: string[], today: string): Promise<Absence[]> {
  if (playerIds.length === 0) return [];
  const { data } = await supabase
    .from("player_absences")
    .select("id, player_id, reason, from_on, until_on")
    .in("player_id", playerIds)
    .or(`until_on.is.null,until_on.gte.${today}`)
    .order("from_on");
  return (data ?? []).flatMap((r) =>
    isAbsenceReason(r.reason)
      ? [{ id: r.id as string, playerId: r.player_id as string, reason: r.reason, fromOn: r.from_on as string, untilOn: (r.until_on as string | null) ?? null }]
      : [],
  );
}

/**
 * Each player's availability on a day, the one place to read it: the medical
 * status (never the cause) plus absences for a holiday, studies and the like.
 * Red ("unavailable") also while away for such a reason.
 */
export async function loadPlayerAvailability(
  supabase: Supabase,
  players: readonly { id: string; name: string }[],
  today: string,
): Promise<PlayerAvailability[]> {
  const ids = players.map((p) => p.id);
  const [rows, absences] = await Promise.all([
    ids.length
      ? supabase.from("player_availability").select("player_id, status, expected_back, set_by_coach").in("player_id", ids)
      : Promise.resolve({ data: [] }),
    loadAbsences(supabase, ids, today),
  ]);
  const row = new Map((rows.data ?? []).map((r) => [r.player_id as string, r]));
  return playerAvailability(
    players.map((p) => {
      const r = row.get(p.id);
      return {
        id: p.id,
        name: p.name,
        status: r && isAvailability(r.status) ? r.status : "available",
        expectedBack: (r?.expected_back as string | null) ?? null,
        setByCoach: Boolean(r?.set_by_coach),
      };
    }),
    absences,
    today,
  );
}

export type PlayerInjury = {
  id: string;
  playerId: string;
  kind: "injury" | "illness";
  typeKey: string;
  label: string | null;
  side: "left" | "right" | null;
  note: string | null;
  startedOn: string;
  expectedBack: string | null;
  backOn: string | null;
};

export type HealthRecords = { injuries: PlayerInjury[] };

/**
 * Injuries of a team. Only the medical role gets any rows (RLS); old
 * injuries are purged first.
 */
export async function loadHealthRecords(supabase: Supabase, teamId: string, playerIds: string[]): Promise<HealthRecords> {
  if (playerIds.length === 0) return { injuries: [] };
  await supabase.rpc("purge_old_injuries", { p_team_id: teamId });
  const { data: injuries } = await supabase
    .from("player_injuries")
    .select("id, player_id, kind, type_key, label, side, note, started_on, expected_back, back_on")
    .in("player_id", playerIds)
    .order("started_on", { ascending: false });
  return {
    injuries: (injuries ?? []).map((i) => ({
      id: i.id,
      playerId: i.player_id,
      kind: i.kind as PlayerInjury["kind"],
      typeKey: i.type_key,
      label: i.label,
      side: i.side as PlayerInjury["side"],
      note: i.note,
      startedOn: i.started_on,
      expectedBack: i.expected_back,
      backOn: i.back_on,
    })),
  };
}

/**
 * Matches each player took part in this season, counted from the match reports
 * (started, or got minutes). `reported` is false while the season has no report
 * with players, so Taktik and Trupp fall back on any imported season stats.
 */
export async function loadMatchesPlayed(
  supabase: Supabase,
  seasonId: string,
): Promise<{ reported: boolean; counts: Map<string, number> }> {
  const { data } = await supabase
    .from("match_report_players")
    .select("player_id, started, minutes, match_reports!inner(season_matches!inner(season_id))")
    .eq("match_reports.season_matches.season_id", seasonId)
    .returns<{ player_id: string; started: boolean; minutes: number }[]>();
  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    if (!row.started && row.minutes <= 0) continue;
    counts.set(row.player_id, (counts.get(row.player_id) ?? 0) + 1);
  }
  return { reported: (data ?? []).length > 0, counts };
}

// ---------------------------------------------------------------------------
// Matcher
// ---------------------------------------------------------------------------

export type MatchRow = {
  id: string;
  round: number | null;
  playedOn: string | null;
  opponentName: string;
  venue: "home" | "away" | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
};

export type MatchReport = {
  opponent: Opponent;
  oppFormation: string | null;
  summary: string | null;
  aspects: Partial<Record<Aspect, { score: number | null; note: string | null }>>;
  players: { playerId: string; started: boolean; minutes: number; rating: number | null; note: string | null }[];
  updatedAt: string;
};

/** The season's matches in order, with their evaluations where there is one. */
export async function loadMatchesWithReports(
  supabase: Supabase,
  seasonId: string,
): Promise<{ match: MatchRow; report: MatchReport | null }[]> {
  const { data: matches } = await supabase
    .from("season_matches")
    .select("id, round, played_on, opponent, venue, goals_for, goals_against")
    .eq("season_id", seasonId)
    .order("round", { nullsFirst: false })
    .order("played_on", { nullsFirst: false })
    .order("created_at");
  const ids = (matches ?? []).map((m) => m.id as string);
  const { data: reports } = ids.length
    ? await supabase
        .from("match_reports")
        .select(
          "id, match_id, opp_long_short, opp_press_block, opp_tall_short, opp_direct_patient, opp_formation, summary, updated_at, match_report_aspects(aspect, score, note), match_report_players(player_id, started, minutes, rating, note)",
        )
        .in("match_id", ids)
    : { data: [] };
  const byMatch = new Map((reports ?? []).map((r) => [r.match_id as string, r]));
  return (matches ?? []).map((m) => {
    const r = byMatch.get(m.id as string);
    return {
      match: {
        id: m.id as string,
        round: m.round as number | null,
        playedOn: m.played_on as string | null,
        opponentName: m.opponent as string,
        venue: m.venue as MatchRow["venue"],
        goalsFor: m.goals_for as number | null,
        goalsAgainst: m.goals_against as number | null,
      },
      report: r
        ? {
            opponent: {
              oppLongShort: r.opp_long_short,
              oppPressBlock: r.opp_press_block,
              oppTallShort: r.opp_tall_short,
              oppDirectPatient: r.opp_direct_patient,
            },
            oppFormation: r.opp_formation,
            summary: r.summary,
            aspects: Object.fromEntries(
              ((r.match_report_aspects ?? []) as { aspect: string; score: number | null; note: string | null }[])
                .filter((a) => isAspect(a.aspect))
                .map((a) => [a.aspect, { score: a.score, note: a.note }]),
            ),
            players: ((r.match_report_players ?? []) as {
              player_id: string;
              started: boolean;
              minutes: number;
              rating: number | null;
              note: string | null;
            }[]).map((p) => ({ playerId: p.player_id, started: p.started, minutes: p.minutes, rating: p.rating, note: p.note })),
            updatedAt: r.updated_at as string,
          }
        : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Fys
// ---------------------------------------------------------------------------

export type Session = { id: string; heldOn: string; kind: "training" | "gym"; absent: string[] };

export async function loadSessions(
  supabase: Supabase,
  teamId: string,
  since: string | null,
  until: string | null = null,
): Promise<Session[]> {
  let query = supabase
    .from("training_sessions")
    .select("id, held_on, kind, training_absences(player_id)")
    .eq("team_id", teamId)
    .order("held_on", { ascending: false });
  if (since) query = query.gte("held_on", since);
  if (until) query = query.lte("held_on", until);
  const { data } = await query;
  return (data ?? []).map((s) => ({
    id: s.id as string,
    heldOn: s.held_on as string,
    kind: s.kind as Session["kind"],
    absent: ((s.training_absences ?? []) as { player_id: string }[]).map((a) => a.player_id),
  }));
}

export type FitnessRating = { rating: number; testResult: string | null; ratedOn: string };

export async function loadFitnessRatings(
  supabase: Supabase,
  playerIds: string[],
): Promise<Map<string, Partial<Record<Quality, FitnessRating>>>> {
  const out = new Map<string, Partial<Record<Quality, FitnessRating>>>();
  if (playerIds.length === 0) return out;
  const { data } = await supabase
    .from("fitness_ratings")
    .select("player_id, quality, rating, test_result, rated_on")
    .in("player_id", playerIds);
  for (const r of data ?? []) {
    if (!isQuality(r.quality)) continue;
    const cur = out.get(r.player_id as string) ?? {};
    cur[r.quality] = { rating: r.rating as number, testResult: r.test_result as string | null, ratedOn: r.rated_on as string };
    out.set(r.player_id as string, cur);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Scouting
// ---------------------------------------------------------------------------

export type ScoutReport = {
  id: string;
  watchedOn: string | null;
  matchLabel: string | null;
  method: "live" | "video" | null;
  ratings: Ratings;
  summary: string | null;
  authorId: string;
  authorName: string;
  createdAt: string;
};

export type ScoutedPlayer = {
  id: string;
  fullName: string;
  birthYear: number | null;
  currentClub: string | null;
  group: PositionGroup;
  foot: Foot | null;
  status: ScoutStatus;
  targetYear: number | null;
  closedReason: string | null;
  closedAt: string | null;
  updatedAt: string;
  reports: ScoutReport[];
};

const cleanRatings = (raw: unknown): Ratings =>
  Object.fromEntries(
    Object.entries((raw ?? {}) as Record<string, unknown>).filter(
      ([k, v]) => isAttributeKey(k) && typeof v === "number" && v >= 1 && v <= 10,
    ),
  ) as Ratings;

export async function loadScouted(supabase: Supabase, teamId: string, id?: string): Promise<ScoutedPlayer[]> {
  let query = supabase
    .from("scouted_players")
    .select(
      "id, full_name, birth_year, current_club, position_group, foot, status, target_year, closed_reason, closed_at, updated_at, scout_reports(id, watched_on, match_label, method, ratings, summary, author_id, created_at)",
    )
    .eq("team_id", teamId)
    .order("updated_at", { ascending: false });
  if (id) query = query.eq("id", id);
  const { data } = await query;
  const authorIds = [
    ...new Set((data ?? []).flatMap((p) => ((p.scout_reports ?? []) as { author_id: string }[]).map((r) => r.author_id))),
  ];
  const { data: profiles } = authorIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", authorIds)
    : { data: [] };
  const names = new Map(
    (profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null) || "Ledare"]),
  );
  return (data ?? []).flatMap((p) =>
    POSITION_GROUPS.includes(p.position_group as PositionGroup) && isScoutStatus(p.status)
      ? [
          {
            id: p.id as string,
            fullName: p.full_name as string,
            birthYear: p.birth_year as number | null,
            currentClub: p.current_club as string | null,
            group: p.position_group as PositionGroup,
            foot: isFoot(p.foot) ? p.foot : null,
            status: p.status,
            targetYear: p.target_year as number | null,
            closedReason: p.closed_reason as string | null,
            closedAt: p.closed_at as string | null,
            updatedAt: p.updated_at as string,
            reports: ((p.scout_reports ?? []) as {
              id: string;
              watched_on: string | null;
              match_label: string | null;
              method: "live" | "video" | null;
              ratings: unknown;
              summary: string | null;
              author_id: string;
              created_at: string;
            }[])
              .map((r) => ({
                id: r.id,
                watchedOn: r.watched_on,
                matchLabel: r.match_label,
                method: r.method,
                ratings: cleanRatings(r.ratings),
                summary: r.summary,
                authorId: r.author_id,
                authorName: names.get(r.author_id) ?? "Okänd",
                createdAt: r.created_at,
              }))
              .sort((a, b) => (b.watchedOn ?? b.createdAt).localeCompare(a.watchedOn ?? a.createdAt)),
          },
        ]
      : [],
  );
}

/** The stored requirement profile, or a starting one from the default formation and roles. */
export async function loadProfileOrDefault(supabase: Supabase, teamId: string): Promise<StoredProfile> {
  return (await loadStoredProfile(supabase, teamId)) ?? defaultProfile();
}

export async function loadNeeds(supabase: Supabase, teamId: string): Promise<Map<string, number>> {
  const { data } = await supabase.from("squad_needs").select("year, position_group, wanted").eq("team_id", teamId);
  return new Map((data ?? []).map((r) => [`${r.year}:${r.position_group}`, r.wanted as number]));
}

export type ScoutPerson = { userId: string; name: string; area: string | null; isHead: boolean };

/** The recruitment team with names and areas, the head scout first. */
export async function loadScouts(supabase: Supabase, clubId: string): Promise<ScoutPerson[]> {
  const { data } = await supabase.rpc("club_scouts", { p_club_id: clubId });
  return ((data ?? []) as { user_id: string; full_name: string; area: string | null; is_head: boolean }[]).map((r) => ({
    userId: r.user_id,
    name: r.full_name,
    area: r.area,
    isHead: r.is_head,
  }));
}

/** Who sends and who distributes assignments, for the signed-in member. */
export async function loadAssignmentRights(supabase: Supabase, clubId: string, userId: string) {
  const [direct, head] = await Promise.all([
    supabase.rpc("can_direct_scouting", { p_club_id: clubId }),
    supabase.rpc("head_scout_id", { p_club_id: clubId }),
  ]);
  const headScoutId = (head.data as string | null) ?? null;
  const canDirect = direct.data === true;
  return { canDirect, headScoutId, isHeadScout: headScoutId === userId, canLead: canDirect || headScoutId === userId };
}

/** The team's assignments, newest first, with who has them and what came back. */
export async function loadAssignments(supabase: Supabase, teamId: string): Promise<Assignment[]> {
  const { data } = await supabase
    .from("scout_assignments")
    .select(
      "id, kind, title, position_group, age_min, age_max, foot, attributes, where_note, note, priority, due_on, scouted_player_id, priorities, receiver, delegate_note, status, done_at, created_by, created_at, scout_assignment_people(user_id, done_at, created_at), scouted_players!scout_assignments_scouted_player_id_fkey(id, full_name, current_club, birth_year, position_group)",
    )
    .eq("team_id", teamId)
    .order("created_at", { ascending: false });
  const rows = data ?? [];
  const ids = rows.map((r) => r.id as string);
  const [{ data: proposals }, { data: reports }] = ids.length
    ? await Promise.all([
        supabase.from("scouted_players").select("assignment_id").in("assignment_id", ids),
        supabase.from("scout_reports").select("assignment_id, scouted_player_id, author_id, created_at").in("assignment_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  type PersonRow = { user_id: string; done_at: string | null; created_at: string };
  const userIds = new Set<string>();
  for (const r of rows) {
    if (r.created_by) userIds.add(r.created_by as string);
    for (const p of (r.scout_assignment_people ?? []) as PersonRow[]) userIds.add(p.user_id);
  }
  for (const r of reports ?? []) userIds.add(r.author_id as string);
  const { data: profiles } = userIds.size
    ? await supabase.from("profiles").select("id, full_name").in("id", [...userIds])
    : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || "Ledare"]));
  const name = (id: string | null) => (id ? (names.get(id) ?? "Ledare") : "Ledare");

  return rows.flatMap((r): Assignment[] => {
    if (!isKind(r.kind) || !isReceiver(r.receiver) || !isAssignmentStatus(r.status)) return [];
    const sp = r.scouted_players as unknown as {
      id: string;
      full_name: string;
      current_club: string | null;
      birth_year: number | null;
      position_group: string;
    } | null;
    return [
      {
        id: r.id as string,
        kind: r.kind,
        title: r.title as string,
        group: isPositionGroup(r.position_group) ? r.position_group : null,
        ageMin: (r.age_min as number | null) ?? null,
        ageMax: (r.age_max as number | null) ?? null,
        foot: isFoot(r.foot) ? r.foot : null,
        attributes: ((r.attributes as string[] | null) ?? []).filter(isAttributeKey),
        where: (r.where_note as string | null) ?? null,
        note: (r.note as string | null) ?? null,
        priority: isPriorityLevel(r.priority) ? r.priority : "normal",
        dueOn: (r.due_on as string | null) ?? null,
        player:
          sp && isPositionGroup(sp.position_group)
            ? { id: sp.id, name: sp.full_name, club: sp.current_club, birthYear: sp.birth_year, group: sp.position_group }
            : null,
        priorities: ((r.priorities as { group: unknown; level: unknown }[] | null) ?? []).flatMap((p) =>
          isPositionGroup(p.group) && isPriorityLevel(p.level) ? [{ group: p.group, level: p.level }] : [],
        ),
        receiver: r.receiver,
        delegateNote: (r.delegate_note as string | null) ?? null,
        status: r.status,
        doneAt: (r.done_at as string | null) ?? null,
        createdBy: (r.created_by as string | null) ?? null,
        createdByName: name((r.created_by as string | null) ?? null),
        createdAt: r.created_at as string,
        people: ((r.scout_assignment_people ?? []) as PersonRow[])
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((p) => ({ userId: p.user_id, name: name(p.user_id), doneAt: p.done_at })),
        proposals: (proposals ?? []).filter((p) => p.assignment_id === r.id).length,
        reports: (reports ?? [])
          .filter((x) => x.assignment_id === r.id)
          .map((x) => ({ scoutedPlayerId: x.scouted_player_id as string, authorName: name(x.author_id as string), createdAt: x.created_at as string }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      },
    ];
  });
}

/**
 * Reports sent to the sporting director, newest first. The database decides
 * who sees what: the sporting director, the board and admins see all, a
 * scout only their own.
 */
/** How a recipient role reads in a list: "Sportchefen", "Styrelsen", the coaching team, or the role's own name. */
function recipientLabel(role: { key: string | null; name: string; area: string } | null) {
  if (!role) return "Ledare";
  if (role.key === "board") return "Styrelsen";
  if (role.key === "sporting_director") return "Sportchefen";
  if (role.key === "head_coach") return "Huvudtränaren";
  return role.name;
}

/** The roles a report can go to (Skicka internt), as choices. */
export async function loadRecipientOptions(supabase: Supabase, clubId: string): Promise<RecipientOption[]> {
  const { data } = await supabase.rpc("scout_recipient_options", { p_club_id: clubId });
  return recipientOptions((data ?? []) as { id: string; key: string | null; name: string; area: string; members: number }[]);
}

export async function loadSubmissions(supabase: Supabase, teamId: string): Promise<Submission[]> {
  const [{ data }, { data: replyRows }, { data: inboxRows }] = await Promise.all([
    supabase
      .from("scout_submissions")
      .select(
        "id, kind, title, message, sent_by, created_at, read_at, read_by, scouted_players(id, full_name), scout_reports(id, summary, watched_on), opponent_reports(id, opponent, played_on), scout_submission_recipients(staff_role_id, added_by, created_at, staff_roles(key, name, area)), scout_submission_reads(user_id)",
      )
      .eq("team_id", teamId)
      .order("created_at", { ascending: false })
      .limit(200),
    // Read marks are only ever the signed-in person's own (RLS).
    supabase
      .from("scout_submission_replies")
      .select("id, submission_id, audience, message, sent_by, created_at, scout_submission_reply_reads(user_id)")
      .eq("team_id", teamId)
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.rpc("my_scout_inbox", { p_team_id: teamId }),
  ]);
  const inbox = new Map(((inboxRows ?? []) as { submission_id: string; read: boolean }[]).map((r) => [r.submission_id, r.read]));
  type RecipientRow = { staff_role_id: string; added_by: string | null; created_at: string; staff_roles: { key: string | null; name: string; area: string } | null };
  const rows = data ?? [];
  const ids = new Set<string>();
  for (const r of rows) {
    if (r.sent_by) ids.add(r.sent_by as string);
    if (r.read_by) ids.add(r.read_by as string);
    for (const x of (r.scout_submission_recipients ?? []) as unknown as RecipientRow[]) if (x.added_by) ids.add(x.added_by);
    for (const x of (r.scout_submission_reads ?? []) as { user_id: string }[]) ids.add(x.user_id);
  }
  for (const r of replyRows ?? []) if (r.sent_by) ids.add(r.sent_by as string);
  const { data: profiles } = ids.size ? await supabase.from("profiles").select("id, full_name").in("id", [...ids]) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || "Ledare"]));
  const replies = new Map<string, SubmissionReply[]>();
  for (const r of replyRows ?? []) {
    const list = replies.get(r.submission_id as string) ?? [];
    list.push({
      id: r.id as string,
      submissionId: r.submission_id as string,
      audience: r.audience === "team" ? "team" : "sender",
      message: r.message as string,
      sentBy: (r.sent_by as string | null) ?? null,
      sentByName: r.sent_by ? (names.get(r.sent_by as string) ?? "Ledare") : "Ledare",
      createdAt: r.created_at as string,
      read: ((r.scout_submission_reply_reads ?? []) as unknown[]).length > 0,
    });
    replies.set(r.submission_id as string, list);
  }
  return rows.flatMap((r): Submission[] => {
    if (!isSubmissionKind(r.kind)) return [];
    const sp = r.scouted_players as unknown as { id: string; full_name: string } | null;
    const sr = r.scout_reports as unknown as { id: string; summary: string | null; watched_on: string | null } | null;
    const op = r.opponent_reports as unknown as { id: string; opponent: string; played_on: string } | null;
    return [
      {
        id: r.id as string,
        kind: r.kind,
        title: r.title as string,
        message: (r.message as string | null) ?? null,
        player: sp ? { id: sp.id, name: sp.full_name } : null,
        report: sr ? { id: sr.id, summary: sr.summary, watchedOn: sr.watched_on } : null,
        opponent: op ? { id: op.id, name: op.opponent, playedOn: op.played_on } : null,
        sentBy: (r.sent_by as string | null) ?? null,
        sentByName: r.sent_by ? (names.get(r.sent_by as string) ?? "Ledare") : "Ledare",
        createdAt: r.created_at as string,
        readAt: (r.read_at as string | null) ?? null,
        readByName: r.read_by ? (names.get(r.read_by as string) ?? "Ledare") : null,
        replies: replies.get(r.id as string) ?? [],
        recipients: ((r.scout_submission_recipients ?? []) as unknown as RecipientRow[])
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((x) => ({
            roleId: x.staff_role_id,
            label: recipientLabel(x.staff_roles),
            addedBy: x.added_by,
            addedByName: x.added_by ? (names.get(x.added_by) ?? "Ledare") : "Ledare",
          })),
        toMe: inbox.has(r.id as string),
        readByMe: inbox.get(r.id as string) === true,
        readers: ((r.scout_submission_reads ?? []) as { user_id: string }[])
          .filter((x) => x.user_id !== r.sent_by)
          .map((x) => names.get(x.user_id) ?? "Ledare"),
      },
    ];
  });
}
