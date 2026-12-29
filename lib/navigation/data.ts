import "server-only";
import { cache } from "react";
import { loadClubContext, loadPlayers, previousSeasonOf } from "@/lib/assessment/data";
import { loadStoredProfile } from "@/lib/playing-idea/data";
import { loadBoardAccess, loadBoardYear } from "@/lib/board/data";
import { boardYearLabel, yearToReview } from "@/lib/board/year";
import { staffAccess } from "@/lib/staff-tabs/access";
import { loadMyStaffRole } from "@/lib/staff-tabs/data";
import { isMenuItemOff } from "@/lib/settings/features";
import { confirmWindow, dateOf, formatSeasonDate } from "@/lib/season/calendar";
import { canConfirmSquad, loadSeasonCalendar, loadSquadDecisions } from "@/lib/season/calendar-data";
import { nextSeason, startState } from "@/lib/season/chapter";
import type { StaffArea } from "@/lib/playing-idea/staff";
import { cleanHidden, cleanSections, type MenuSection } from "./layout";
import { clubMenu, type Menu, type MenuItem } from "./menu";
import { buildNotices, withoutDismissed, type Notice } from "./notices";
import { unreadCount } from "@/lib/messages/data";

export type ClubNavData = {
  isAdmin: boolean;
  /** What the member's main staff role works with; Hem lays its cards out by it. */
  area: StaffArea | null;
  /** Every area of every role the member holds; the menu and the rights add them up. */
  areas: StaffArea[];
  /** The member's roles, main role first, e.g. "Huvudtränare · Styrelse". */
  roleName: string | null;
  /** The signed-in person's name (or e-mail), shown with the role at the bottom of the menu. */
  personName: string | null;
  menu: Menu;
  /** The member's own order and headings for the menu (Anpassa menyn), or null for the standard menu. */
  menuLayout: MenuSection[] | null;
  /** Pages the member has hidden from their menu. */
  menuHidden: MenuItem[];
  /**
   * The menu of the main role alone: Hem lays its cards out by it, so a head
   * coach who also sits on the board keeps the coach's even Hem. The further
   * roles' pages are in the side menu and the calendar strip.
   */
  homeMenu: Menu["main"];
  /**
   * For a member with roles in more than one area (TJ, 2026-12-25): one Hem
   * per area, main role first, to switch between on Hem itself. Empty with a
   * single area.
   */
  homeRoles: { area: StaffArea; name: string; menu: Menu["main"] }[];
  notices: Notice[];
  /** Notices the member removed (Rensa) that would otherwise show: "Visa rensade" brings them back. */
  clearedNotices: number;
  /** Conversations in Meddelanden with something the member hasn't read: the number on the menu item. */
  unreadMessages: number;
};

/**
 * The signed-in member's menu and notices for a club. Cached per request: the
 * side menu, Notiser and Hem all use it. Null when not a member.
 */
export const loadClubNav = cache(async (clubId: string): Promise<ClubNavData | null> => {
  const context = await loadClubContext(clubId);
  if (!context) return null;
  // Notices are about the season going on now, also while an old one is open.
  const { supabase, userId, team, activeSeason: season } = context;
  const isAdmin = context.role === "admin";
  // Everything that depends only on the club comes at once, not one after
  // another: each wait is a trip to the database (TJ wanted quicker clicks, 2026-12-29).
  const [role, boardAccess, canMarketRes, players] = await Promise.all([
    loadMyStaffRole(context),
    loadBoardAccess(clubId),
    supabase.rpc("can_manage_marketing", { p_club_id: clubId }),
    team ? loadPlayers(supabase, team.id) : Promise.resolve([]),
  ]);
  const canMarket = canMarketRes.data === true;
  const area = role?.area ?? null;
  const areas = role?.areas ?? [];
  const access = staffAccess(areas, isAdmin);
  // Notices about the daily work follow the role, not the admin rights: an
  // admin who is on the board isn't asked to evaluate matches.
  const work = areas.length ? staffAccess(areas, false) : access;
  const today = new Date().toISOString().slice(0, 10);

  const playerIds = players.map((p) => p.id);
  // Scouting's numbers are fetched alongside the rest.
  const scoutingOn = Boolean(team) && !isMenuItemOff("scouting", context.club.features);
  const scoutData =
    team && scoutingOn && access.scouting
      ? Promise.all([
          supabase
            .from("scout_assignments")
            .select("status, receiver, created_by, done_at, scout_assignment_people(user_id, done_at)")
            .eq("team_id", team.id)
            .in("status", ["new", "active", "done"]),
          supabase.rpc("head_scout_id", { p_club_id: clubId }),
          supabase.rpc("my_scout_inbox", { p_team_id: team.id }),
          supabase
            .from("scout_submission_replies")
            .select("audience, sent_by, scout_submissions(sent_by), scout_submission_reply_reads(user_id)")
            .eq("team_id", team.id)
            .limit(500),
        ])
      : null;
  const scoutInboxOnly = team && scoutingOn && !access.scouting ? supabase.rpc("my_scout_inbox", { p_team_id: team.id }) : null;
  const [me, mine, availability, matches, targets, profile, invites, calendar, myDecisions, ownMenu, unreadMessages, requestRows, dismissed] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    season
      ? supabase.from("assessments").select("player_id, status").eq("season_id", season.id).eq("leader_id", userId)
      : Promise.resolve({ data: null }),
    playerIds.length
      ? supabase.from("player_availability").select("status").in("player_id", playerIds)
      : Promise.resolve({ data: null }),
    season && work.writeMatches
      ? supabase.from("season_matches").select("id, played_on, goals_for, match_reports(id)").eq("season_id", season.id)
      : Promise.resolve({ data: null }),
    team && work.scouting
      ? supabase
          .from("scouted_players")
          .select("id", { count: "exact", head: true })
          .eq("team_id", team.id)
          .eq("status", "target")
      : Promise.resolve({ count: 0 }),
    team ? loadStoredProfile(supabase, team.id) : Promise.resolve(null),
    isAdmin
      ? supabase
          .from("invites")
          .select("id", { count: "exact", head: true })
          .eq("club_id", clubId)
          .is("accepted_at", null)
          .gt("expires_at", new Date().toISOString())
      : Promise.resolve({ count: 0 }),
    loadSeasonCalendar(supabase, season?.id),
    // Board decisions given to this member that are not done yet.
    boardAccess.read
      ? supabase
          .from("board_decisions")
          .select("due_on")
          .eq("club_id", clubId)
          .eq("owner_id", userId)
          .neq("status", "done")
          .is("dropped_on", null)
      : Promise.resolve({ data: null }),
    // The member's own order and headings in the side menu (Anpassa menyn).
    supabase.from("menu_layouts").select("sections, hidden").eq("club_id", clubId).eq("user_id", userId).maybeSingle(),
    unreadCount(supabase, clubId, userId),
    // Förfrågningar in Meddelanden this member is asked to do.
    supabase
      .from("message_requests")
      .select("due_on, message_threads!inner(club_id)")
      .eq("message_threads.club_id", clubId)
      .eq("assignee_id", userId)
      .is("done_at", null)
      .limit(200),
    // Notices the member removed after reading them (Rensa, TJ 2026-12-29).
    supabase.from("notice_dismissals").select("notice_key, notice_count, notice_text").eq("club_id", clubId).eq("user_id", userId),
  ]);
  const myRequests = requestRows.data;

  // Scouting assignments: the head scout passes new ones on, scouts do theirs,
  // and the sender hears when they come back done.
  let scoutAssignments: { toDistribute: number; mine: number; free: number; doneForMe: number; unreadReports?: number; unreadReplies?: number } | null = null;
  if (scoutData) {
    const [{ data: rows }, { data: head }, { data: inboxRows }, { data: replyRows }] = await scoutData;
    // Reports sent to this member, not read yet (never their own). And
    // answers this member has not read: to a report they sent, or to the
    // whole recruitment team.
    const isScoutMember = areas.includes("scouting") || head === userId;
    const unreadReports = ((inboxRows ?? []) as { read: boolean }[]).filter((r) => !r.read).length;
    const unreadReplies = (replyRows ?? []).filter((r) => {
      const sub = r.scout_submissions as unknown as { sent_by: string | null } | null;
      const read = ((r.scout_submission_reply_reads ?? []) as unknown[]).length > 0;
      return !read && (sub?.sent_by === userId || (r.sent_by !== userId && r.audience === "team" && isScoutMember));
    }).length;
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const people = (r: NonNullable<typeof rows>[number]) => (r.scout_assignment_people ?? []) as { user_id: string; done_at: string | null }[];
    const isScout = areas.includes("scouting") || head === userId;
    scoutAssignments = {
      toDistribute: head === userId ? (rows ?? []).filter((r) => r.status === "new").length : 0,
      mine: (rows ?? []).filter((r) => r.status === "active" && people(r).some((p) => p.user_id === userId && !p.done_at)).length,
      free: isScout ? (rows ?? []).filter((r) => r.status === "active" && r.receiver === "team" && people(r).length === 0).length : 0,
      doneForMe: (rows ?? []).filter((r) => r.status === "done" && r.created_by === userId && (r.done_at as string) > weekAgo).length,
      unreadReports,
      unreadReplies,
    };
  } else if (scoutInboxOnly) {
    // Someone without Scouting who has been sent a report still hears about it.
    const { data: inboxRows } = await scoutInboxOnly;
    const unreadReports = ((inboxRows ?? []) as { read: boolean }[]).filter((r) => !r.read).length;
    if (unreadReports) scoutAssignments = { toDistribute: 0, mine: 0, free: 0, doneForMe: 0, unreadReports };
  }

  // The squad is confirmed from a few weeks before the league starts.
  const confirm = calendar ? confirmWindow(calendar, today) : null;
  let squadToConfirm: { left: number; total: number; leagueStart: string } | null = null;
  if (season && calendar && confirm?.open && (await canConfirmSquad(context))) {
    const decisions = await loadSquadDecisions(supabase, season.id);
    const leaving = [...decisions.values()].filter((s) => s === "leaving").length;
    const total = playerIds.length + leaving;
    squadToConfirm = {
      left: playerIds.filter((id) => !decisions.has(id)).length,
      total,
      leagueStart: formatSeasonDate(dateOf(calendar, "league_start")!),
    };
  }

  // In the season's last month, those who may start the next one are asked to.
  let seasonToStart: { current: string; next: string } | null = null;
  if (season?.endsOn && startState(season, new Date()) === "soon") {
    const allowed =
      isAdmin ||
      (await supabase.rpc("has_club_permission", { p_club_id: clubId, p_permission: "start_season" })).data === true;
    if (allowed) {
      seasonToStart = {
        current: season.label,
        next: nextSeason(context.club.seasonFormat, context.club.seasonStartMonth, season.endsOn).label,
      };
    }
  }

  // From a month before the board's next year, the board is asked to go through it.
  let boardYearToReview: { label: string; started: boolean } | null = null;
  if (boardAccess.board && !isMenuItemOff("board", context.club.features)) {
    const by = await loadBoardYear(clubId);
    const year = yearToReview(today, by.startMonth, { year: by.current, reviewed: by.reviewed });
    if (year !== null) boardYearToReview = { label: boardYearLabel(year, by.startMonth), started: year === by.current };
  }

  const done = new Set(
    (mine.data ?? [])
      .filter((a) => a.status === "submitted" || a.status === "skipped")
      .map((a) => a.player_id as string),
  );
  const statuses = (availability.data ?? []).map((r) => r.status as string);
  const played = (matches.data ?? []).filter(
    (m) => m.goals_for !== null || (m.played_on !== null && (m.played_on as string) <= today),
  );
  const withoutReport = played.filter((m) => {
    const r = m.match_reports as unknown;
    return Array.isArray(r) ? r.length === 0 : !r;
  });

  // Parts the club has turned off give no notices either.
  const on = (item: Parameters<typeof isMenuItemOff>[0]) => !isMenuItemOff(item, context.club.features);
  const allNotices = buildNotices({
    clubId,
    area,
    areas,
    isAdmin,
    access: work,
    playersLeft: season ? playerIds.filter((id) => !done.has(id)).length : null,
    previousSeason: previousSeasonOf(context)?.label ?? null,
    unavailable: on("training") ? statuses.filter((s) => s === "unavailable").length : 0,
    limited: on("training") ? statuses.filter((s) => s === "limited").length : 0,
    matchesWithoutReport: on("match") ? withoutReport.length : 0,
    signingTargets: on("scouting") ? (targets.count ?? 0) : 0,
    hasProfile: Boolean(profile),
    guardianInfoPending: Boolean(team?.hasMinors && !team.guardianInfoConfirmedAt),
    openInvites: invites.count ?? 0,
    squadToConfirm,
    seasonDatesMissing: Boolean(calendar && calendar.dates.length === 0),
    seasonToStart,
    boardYearToReview,
    scoutAssignments,
    messageRequests: myRequests
      ? { open: myRequests.length, late: myRequests.filter((r) => r.due_on && (r.due_on as string) < today).length }
      : null,
    boardDecisions: myDecisions.data
      ? {
          open: myDecisions.data.length,
          late: myDecisions.data.filter((d) => d.due_on && (d.due_on as string) < today).length,
        }
      : null,
  });

  const notices = withoutDismissed(
    allNotices,
    (dismissed.data ?? []).map((d) => ({
      key: d.notice_key as string,
      count: d.notice_count as number | null,
      text: d.notice_text as string,
    })),
  );

  const menuInput = {
    isAdmin,
    hasTeam: Boolean(team),
    canScout: access.scouting,
    canReadBoard: boardAccess.read,
    canSeeFinance: boardAccess.finance,
    canMarket,
    features: context.club.features,
  };
  // What one role alone would have of Scouting, Styrelse and Ekonomi.
  const only = (a: StaffArea) => ({
    canScout: staffAccess(a, isAdmin).scouting,
    canReadBoard: a === "board" ? true : boardAccess.read && !boardAccess.board,
    canSeeFinance: a === "board" || (a === "finance" && boardAccess.finance),
  });
  const mainOnly = area ? only(area) : {};
  const homeRoles =
    role && areas.length > 1
      ? areas.map((a) => ({
          area: a,
          // Two roles in one area (Huvudtränare and Hjälptränare) share one Hem, named after the first.
          name: role.roles.find((r) => r.area === a)?.name ?? a,
          menu: clubMenu({ ...menuInput, areas: [a], ...only(a) }).main,
        }))
      : [];

  return {
    isAdmin,
    area,
    areas,
    roleName: role ? role.names.join(" · ") : null,
    personName: (me.data?.full_name as string | null) || null,
    menu: clubMenu({ ...menuInput, areas }),
    menuLayout: ownMenu.data ? cleanSections(ownMenu.data.sections) : null,
    menuHidden: ownMenu.data ? cleanHidden(ownMenu.data.hidden) : [],
    homeMenu: areas.length > 1 && area ? clubMenu({ ...menuInput, areas: [area], ...mainOnly }).main : clubMenu({ ...menuInput, areas }).main,
    homeRoles,
    // Someone who may only look at this team has nothing to do here.
    notices: context.canEditTeam ? notices : [],
    clearedNotices: context.canEditTeam ? allNotices.length - notices.length : 0,
    unreadMessages,
  };
});
