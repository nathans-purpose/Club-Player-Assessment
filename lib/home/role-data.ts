import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import {
  loadBoardYear,
  loadBudget,
  loadPlans,
  loadSponsors,
} from "@/lib/board/data";
import { boardYearRange } from "@/lib/board/year";
import {
  addDays,
  fromLocal,
  localDate,
  weekStart,
} from "@/lib/marketing/model";
import { loadPostsBetween } from "@/lib/marketing/data";
import {
  loadAssignmentRights,
  loadAssignments,
  loadPlayerAvailability,
  loadMatchesWithReports,
  loadNeeds,
  loadScouted,
  loadSessions,
  loadSquad,
  seasonWindow,
} from "@/lib/staff-tabs/data";
import { daysAgo } from "@/lib/staff-tabs/fitness";
import { playingTime } from "@/lib/staff-tabs/matches";
import { assignmentState, myOpenPart } from "@/lib/staff-tabs/assignments";
import {
  comingYears,
  defaultWanted,
  planCell,
} from "@/lib/staff-tabs/scouting";
import { POSITION_GROUPS } from "@/lib/playing-idea/attributes";
import type { BlockGroup, MedicalPlayer } from "./roles";

// What the roles' own Hem (TJ, 2026-12-25) reads. Each loader reads only what
// its cards show; the database still decides what the member may see, so a
// member without the right gets empty lists, never someone else's data.

type Supabase = ClubContext["supabase"];
type Season = ClubContext["season"];

// ---------------------------------------------------------------------------
// Ekonom
// ---------------------------------------------------------------------------

export async function loadFinanceHome(
  supabase: Supabase,
  clubId: string,
  today: string,
) {
  const { current: year, startMonth } = await loadBoardYear(clubId);
  const [budget, sponsors, plans] = await Promise.all([
    loadBudget(supabase, clubId, year, today, startMonth),
    loadSponsors(supabase, clubId),
    loadPlans(supabase, clubId),
  ]);
  return {
    year,
    startMonth,
    range: boardYearRange(year, startMonth),
    budget,
    sponsors,
    plans,
  };
}
export type FinanceHome = Awaited<ReturnType<typeof loadFinanceHome>>;

// ---------------------------------------------------------------------------
// Marknadsansvarig
// ---------------------------------------------------------------------------

export type SponsorName = {
  id: string;
  name: string;
  level: string | null;
  endsOn: string | null;
};
export type OpenComment = {
  id: string;
  postId: string;
  author: string;
  body: string;
  commentedAt: string;
};
export type PostStat = {
  id: string;
  caption: string;
  publishedAt: string;
  reach: number | null;
  likes: number | null;
  comments: number | null;
};

export async function loadMarketingHome(
  supabase: Supabase,
  clubId: string,
  now = new Date(),
) {
  const monday = weekStart(localDate(now));
  const from = fromLocal(monday, "00:00") ?? new Date(`${monday}T00:00:00Z`);
  const to =
    fromLocal(addDays(monday, 7), "00:00") ??
    new Date(`${addDays(monday, 7)}T00:00:00Z`);
  const since = new Date(now.getTime() - 30 * 86400000).toISOString();
  const [week, comments, open, sponsors, stats] = await Promise.all([
    loadPostsBetween(supabase, clubId, from, to),
    supabase
      .from("marketing_comments")
      .select("id, post_id, author, body, commented_at")
      .eq("club_id", clubId)
      .is("reply", null)
      .eq("hidden", false)
      .order("commented_at", { ascending: false })
      .limit(6),
    supabase
      .from("marketing_comments")
      .select("id", { count: "exact", head: true })
      .eq("club_id", clubId)
      .is("reply", null)
      .eq("hidden", false),
    // Names only, through the database's sponsor_names(): the amounts stay with the board and the Ekonom.
    supabase.rpc("sponsor_names", { p_club_id: clubId }),
    loadStats(supabase, clubId, since),
  ]);
  return {
    monday,
    week,
    comments: (comments.data ?? []).map((c): OpenComment => ({
      id: c.id as string,
      postId: c.post_id as string,
      author: c.author as string,
      body: c.body as string,
      commentedAt: c.commented_at as string,
    })),
    openComments: open.count ?? 0,
    sponsors: (
      (sponsors.data ?? []) as {
        id: string;
        name: string;
        level: string | null;
        ends_on: string | null;
      }[]
    ).map((s): SponsorName => ({
      id: s.id,
      name: s.name,
      level: s.level,
      endsOn: s.ends_on,
    })),
    stats,
  };
}
export type MarketingHome = Awaited<ReturnType<typeof loadMarketingHome>>;

/** The last 30 days' published posts with their numbers (Marknadsföring › Statistik), newest first. */
async function loadStats(
  supabase: Supabase,
  clubId: string,
  since: string,
): Promise<PostStat[]> {
  const { data } = await supabase
    .from("marketing_posts")
    .select("id, caption, published_at, stat_reach, stat_likes, stat_comments")
    .eq("club_id", clubId)
    .eq("status", "published")
    .gte("published_at", since)
    .order("published_at", { ascending: false });
  return (data ?? []).map((r) => ({
    id: r.id as string,
    caption: r.caption as string,
    publishedAt: r.published_at as string,
    reach: (r.stat_reach as number | null) ?? null,
    likes: (r.stat_likes as number | null) ?? null,
    comments: (r.stat_comments as number | null) ?? null,
  }));
}

// ---------------------------------------------------------------------------
// Medicinskt ansvarig
// ---------------------------------------------------------------------------

/** The team's lines on the pitch, for "how many can play" per part of the team. */
export const BLOCK_OF: Record<(typeof POSITION_GROUPS)[number], BlockGroup> = {
  GK: "keepers",
  CB: "defence",
  FB: "defence",
  CM: "midfield",
  W: "attack",
  ST: "attack",
};

export async function loadMedicalHome(
  supabase: Supabase,
  teamId: string,
  season: Season,
) {
  const squad = await loadSquad(supabase, teamId, season?.id ?? null);
  const ids = squad.map((p) => p.id);
  const { since, until } = seasonWindow(season, daysAgo(28));
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
  // The same availability as everywhere else: absences (holiday, studies …) count as away too (TJ, 2026-12-27).
  const [availability, back, sessions, matches] = await Promise.all([
    loadPlayerAvailability(
      supabase,
      squad.map((p) => ({ id: p.id, name: p.fullName })),
      today,
    ).then((rows) => new Map(rows.map((r) => [r.id, r.status]))),
    loadReturns(supabase, ids),
    loadSessions(supabase, teamId, since, until),
    season ? loadMatchesWithReports(supabase, season.id) : Promise.resolve([]),
  ]);
  const time = playingTime(
    matches.flatMap((m) => (m.report ? [m.report] : [])),
  );
  const absent = new Map<string, number>();
  for (const s of sessions)
    for (const id of s.absent) absent.set(id, (absent.get(id) ?? 0) + 1);
  const players = squad.map((p): MedicalPlayer => ({
    id: p.id,
    name: p.fullName,
    block: p.group ? BLOCK_OF[p.group] : null,
    status: availability.get(p.id) ?? "available",
    since: back.get(p.id)?.since ?? null,
    expectedBack: back.get(p.id)?.expectedBack ?? null,
    sessions: sessions.length,
    attended: sessions.length - (absent.get(p.id) ?? 0),
    matches: time.get(p.id)?.matches ?? 0,
    minutes: time.get(p.id)?.minutes ?? 0,
  }));
  const next =
    matches.find(
      (m) => m.match.goalsFor === null || m.match.goalsAgainst === null,
    )?.match ?? null;
  return { players, next, sessions: sessions.length };
}
export type MedicalHome = Awaited<ReturnType<typeof loadMedicalHome>>;

/** When each player's status last changed, and when they are expected back (set with the injury, never its cause). */
async function loadReturns(supabase: Supabase, ids: string[]) {
  const out = new Map<string, { since: string; expectedBack: string | null }>();
  if (ids.length === 0) return out;
  const { data } = await supabase
    .from("player_availability")
    .select("player_id, updated_at, expected_back")
    .in("player_id", ids);
  for (const r of data ?? []) {
    out.set(r.player_id as string, {
      since: (r.updated_at as string).slice(0, 10),
      expectedBack: (r.expected_back as string | null) ?? null,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rekryteringsteamet
// ---------------------------------------------------------------------------

export async function loadRecruitmentHome(
  supabase: Supabase,
  clubId: string,
  team: { id: string; gameFormat: number },
  season: Season,
  today: string,
  userId: string,
) {
  const [scouted, squad, needs, matches, { data: club }, assignments, rights] =
    await Promise.all([
      loadScouted(supabase, team.id),
      loadSquad(supabase, team.id, season?.id ?? null),
      loadNeeds(supabase, team.id),
      season
        ? loadMatchesWithReports(supabase, season.id)
        : Promise.resolve([]),
      supabase
        .from("clubs")
        .select("track_contracts")
        .eq("id", clubId)
        .maybeSingle(),
      loadAssignments(supabase, team.id),
      loadAssignmentRights(supabase, clubId, userId),
    ]);
  const trackContracts = Boolean(club?.track_contracts);
  const year = comingYears(season?.label ?? null)[0];
  const gaps = POSITION_GROUPS.map((group) => {
    const wanted =
      needs.get(`${year}:${group}`) ?? defaultWanted(group, team.gameFormat);
    const cell = planCell(squad, group, year, wanted, trackContracts);
    const candidates = scouted.filter(
      (s) => s.group === group && s.status !== "closed",
    ).length;
    return { group, ...cell, candidates };
  });
  const next =
    matches
      .map((m) => m.match)
      .find(
        (m) =>
          (m.goalsFor === null || m.goalsAgainst === null) &&
          (!m.playedOn || m.playedOn >= today),
      ) ?? null;
  // Reports on the coming opponent: made for the match, or on the same team earlier.
  const reportsOn = (column: "match_id" | "opponent", value: string) => {
    const q = supabase
      .from("opponent_reports")
      .select("id, played_on, status, against")
      .eq("team_id", team.id);
    return (
      column === "match_id"
        ? q.eq(column, value)
        : q.ilike(column, value.replace(/[%_\\]/g, ""))
    ).order("played_on", { ascending: false });
  };
  const found = next
    ? await Promise.all([
        reportsOn("match_id", next.id),
        reportsOn("opponent", next.opponentName),
      ])
    : [];
  const reports = [
    ...new Map(
      found.flatMap((r) => r.data ?? []).map((r) => [r.id as string, r]),
    ).values(),
  ].sort((a, b) =>
    (b.played_on as string).localeCompare(a.played_on as string),
  );
  const open = scouted.filter((s) => s.status !== "closed");
  const latestReports = open
    .flatMap((p) =>
      p.reports.map((r) => ({
        ...r,
        playerId: p.id,
        playerName: p.fullName,
        group: p.group,
      })),
    )
    .sort((a, b) =>
      (b.watchedOn ?? b.createdAt.slice(0, 10)).localeCompare(
        a.watchedOn ?? a.createdAt.slice(0, 10),
      ),
    )
    .slice(0, 8);
  // Mina uppdrag (TJ, 2026-12-25 late): my open parts, what the head scout
  // has left to distribute, and my parts finished in the last two weeks.
  const recent = new Date(`${today}T00:00:00Z`);
  recent.setUTCDate(recent.getUTCDate() - 14);
  const since = recent.toISOString();
  const mine = assignments.filter(
    (a) => a.kind !== "priority" && a.people.some((p) => p.userId === userId),
  );
  const myAssignments = {
    open: mine.filter((a) => myOpenPart(a, userId)),
    toDistribute: rights.isHeadScout
      ? assignments.filter((a) => a.status === "new")
      : [],
    free: assignments.filter(
      (a) => a.kind !== "priority" && assignmentState(a) === "free",
    ),
    done: mine.filter(
      (a) =>
        !myOpenPart(a, userId) &&
        a.status !== "cancelled" &&
        (a.people.find((p) => p.userId === userId)?.doneAt ?? a.doneAt ?? "") >=
          since,
    ),
  };
  // Prioriteringar: the sporting director's active list, if there is one.
  const priorityList =
    assignments.find((a) => a.kind === "priority" && a.status === "active") ??
    null;
  return {
    year,
    followed: open,
    gaps,
    myAssignments,
    priorityList,
    next,
    opponentReports: reports.map((r) => ({
      id: r.id as string,
      playedOn: r.played_on as string,
      live: r.status === "live",
      against: (r.against as string | null) ?? null,
    })),
    latestReports,
  };
}
export type RecruitmentHome = Awaited<ReturnType<typeof loadRecruitmentHome>>;
