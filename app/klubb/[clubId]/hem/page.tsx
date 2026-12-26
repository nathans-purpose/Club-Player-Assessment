import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { loadPlayers, requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { homeLayout, ROLE_COOKIE, type HomeSize, matchSummary, scoutingSummary, trainingSummary } from "@/lib/home/summary";
import { t, te } from "@/lib/i18n";
import { loadClubNav } from "@/lib/navigation/data";
import { loadOverview } from "@/lib/overview-data";
import { loadPlayingIdea, loadStaff, loadStoredProfile } from "@/lib/playing-idea/data";
import { partProgress } from "@/lib/playing-idea/questions";
import { canReadPart, IDEA_PARTS, PART_LABELS, PART_SLUGS } from "@/lib/playing-idea/staff";
import { monthOf, periodForMonth, seasonStatusLine, weekLabel } from "@/lib/season/calendar";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { daysAgo } from "@/lib/staff-tabs/fitness";
import { loadAvailability, loadMatchesWithReports, loadSessions, seasonWindow } from "@/lib/staff-tabs/data";
import { loadHomeShape, loadHomeTactic } from "@/lib/tactics/home-shape";
import { leagueTableCopy } from "@/lib/table/copy";
import { loadShownTables } from "@/lib/table/data";
import { loadBoardYear, loadBudget, loadCalendarItems, loadDecisions, loadMeetings } from "@/lib/board/data";
import { daysLabel, daysUntil, decisionCounts, filterDecisions, isLate, monthName, seasonWheelDates, shortDate, splitMeetings, wheelEntries } from "@/lib/board/model";
import { BoardCard, ClubCard, MatchCard, PitchCard, ReportsCard, ScoutingCard, SquadCard, TrainingCard, type ReportInbox } from "./cards";
import { DecisionsCard, FinanceCard, MeetingsCard, UpcomingCard, WheelCard } from "./board-cards";
import { TodoStrip } from "./tile";
import { TableCard, TacticsCard } from "./table-cards";
import { CalendarStrip } from "./calendar-strip";
import { RoleSwitch } from "./role-switch";
import { AwayCard, NextOpponentCard } from "./coach-cards";
import { loadCoachHome } from "@/lib/home/coach-data";
import { buildCalendar, calendarDates, type CalendarShow } from "@/lib/home/calendar";
import { loadCalendarRows } from "@/lib/home/calendar-data";
import { loadFinanceHome, loadMarketingHome, loadMedicalHome, loadRecruitmentHome } from "@/lib/home/role-data";
import { staffAccess } from "@/lib/staff-tabs/access";
import {
  AvailabilityCard,
  CashCard,
  CommentsCard,
  DeviationsCard,
  EntriesCard,
  AssignmentsCard,
  FollowedCard,
  LoadCard,
  MatchdayCard,
  PrioritiesCard,
  OpponentCard,
  PostsCard,
  ReturningCard,
  SponsorNamesCard,
  SponsorsCard,
  StatsCard,
  ToBookCard,
} from "./role-cards";

export const metadata: Metadata = { title: `Hem – ${APP_NAME}` };

// Hem: a short summary of everything in the app, meant to fit one computer
// screen. Each card shows a number or a small chart and links to the page
// with the details. The cards follow the member's role, like the menu.
export default function HomePage({ params, searchParams }: PageProps<"/klubb/[clubId]/hem">) {
  return (
    <main className="home-page mx-auto flex w-full flex-col gap-3 lg:flex-1 px-3 py-3 max-sm:min-h-[calc(100dvh-4px)] sm:gap-4 sm:px-4 sm:py-4">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Home params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Home({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/hem">, "params" | "searchParams">) {
  const { clubId } = await params;
  const { roll } = await searchParams;
  const context = await requireClubMember(clubId);
  const nav = await loadClubNav(clubId);
  const { supabase, team, season } = context;
  // With several roles, Hem shows one role's cards at a time: the one asked for, else the last chosen on this device, else the main role.
  const roles = nav?.homeRoles ?? [];
  const remembered = (await cookies()).get(`${ROLE_COOKIE}-${clubId}`)?.value;
  const homeRole = roles.find((r) => r.area === roll) ?? roles.find((r) => r.area === remembered) ?? roles[0] ?? null;
  const slots = homeRole ? homeLayout(homeRole.menu, homeRole.area) : homeLayout(nav?.homeMenu ?? [], nav?.area ?? null);
  const cards = new Set(slots.map((s) => s.card));
  const boardTiles = cards.has("meetings") || cards.has("decisions");
  const base = `/klubb/${clubId}`;
  const todos = (nav?.notices ?? []).filter((n) => n.kind === "todo");

  // The calendar strip at the bottom follows the menu: matches, training, Styrelse.
  const today = new Date().toISOString().slice(0, 10);
  const menu = nav?.menu.main ?? [];
  const show: CalendarShow = {
    matches: menu.includes("match"),
    training: menu.includes("training"),
    board: menu.includes("board"),
    squad: menu.includes("squad"),
    seasonPage: menu.includes("season"),
  };
  const stripDates = calendarDates(today);
  const now = new Date();
  const anyOf = (...names: string[]) => names.some((n) => cards.has(n as (typeof slots)[number]["card"]));

  // Only what the member's cards need; the database decides what they may read.
  const coachCards = cards.has("away") || cards.has("nextOpponent");
  const [overview, matches, training, scouted, idea, profile, staff, calendar, shape, board, stripRows, tactic, tables, finance, marketing, medical, recruitment] = await Promise.all([
    (cards.has("squad") || cards.has("pitch")) && team && season ? loadOverview({ ...context, team, season }) : null,
    (cards.has("match") || coachCards) && season ? loadMatchesWithReports(supabase, season.id) : null,
    cards.has("training") && team ? loadTraining(context.supabase, team.id, season) : null,
    cards.has("scouting") && team
      ? supabase
          .from("scouted_players")
          .select("id, full_name, status, position_group")
          .eq("team_id", team.id)
          .neq("status", "closed")
          .order("updated_at", { ascending: false })
      : null,
    cards.has("club") && team ? loadPlayingIdea(supabase, team.id) : null,
    cards.has("club") && team ? loadStoredProfile(supabase, team.id) : null,
    cards.has("club") && team ? loadStaff(context) : null,
    loadSeasonCalendar(supabase, season?.id),
    cards.has("pitch") && team ? loadHomeShape(supabase, team.id) : null,
    cards.has("board") || boardTiles
      ? loadBoardYear(clubId).then(({ current }) =>
          Promise.all([
            loadMeetings(supabase, clubId),
            loadDecisions(supabase, clubId, { year: current }),
            loadCalendarItems(supabase, clubId, current),
          ]),
        )
      : null,
    loadCalendarRows(supabase, {
      clubId,
      teamId: team?.id ?? null,
      seasonId: season?.id ?? null,
      from: stripDates[0],
      to: stripDates[stripDates.length - 1],
      show,
    }),
    cards.has("tactics") && team ? loadHomeTactic(supabase, team.id) : null,
    cards.has("table") && team ? loadShownTables(context, team.id) : null,
    // The roles' own Hem (TJ, 2026-12-25).
    anyOf("cash", "toBook", "deviations", "sponsors", "entries") ? loadFinanceHome(supabase, clubId, today) : null,
    anyOf("posts", "comments", "stats", "sponsorNames") ? loadMarketingHome(supabase, clubId, now) : null,
    anyOf("availability", "matchday", "returning", "load") && team ? loadMedicalHome(supabase, team.id, season) : null,
    anyOf("assignments", "priorities", "followed", "opponent") && team
      ? loadRecruitmentHome(supabase, clubId, team, season, today, context.userId)
      : null,
  ]);
  // The board's own cards: the year wheel with the season's dates (like Årshjul), and this year's budget.
  const boardYear = boardTiles ? await loadBoardYear(clubId) : null;
  const thisYear = boardYear?.current ?? new Date().getUTCFullYear();
  const [wheelCalendar, budget] = boardTiles
    ? await Promise.all([
        context.activeSeason?.id === season?.id ? calendar : loadSeasonCalendar(supabase, context.activeSeason?.id),
        cards.has("finance") ? loadBudget(supabase, clubId, thisYear, today, boardYear?.startMonth) : null,
      ])
    : [null, null];
  // Rapporter (TJ, 2026-12-26): what the recruitment team sent the sporting director.
  const inbox = anyOf("reports") && team ? await loadInbox(supabase, team.id, today) : null;
  // The coach's Hem (TJ, 2026-12-25): who is away, and the scouts' report on the next opponent.
  const coach = coachCards && team ? await loadCoachHome(supabase, team.id, season, matches, today) : null;
  const marks = coach ? new Map([...coach.away.map((p) => [p.id, "unavailable"] as const), ...coach.doubtful.map((p) => [p.id, "limited"] as const)]) : undefined;
  const stripDays = buildCalendar({ today, show, season: calendar, ...stripRows });
  // Where in the season we are and this month's training days, on one line under the heading.
  const boardCard = board && cards.has("board") ? boardSummary(board, context.userId, today) : null;
  const wheel = board && boardTiles ? wheelEntries({ items: board[2], meetings: board[0], seasonDates: seasonWheelDates(wheelCalendar) }, today) : [];
  const period = calendar ? periodForMonth(calendar.periods, monthOf(today)) : null;
  const seasonLine = [
    calendar ? seasonStatusLine(calendar, today) : null,
    period && (period.weekdays.length || period.perWeek) ? `${t("home.training", "Träning")}: ${weekLabel(period)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <EditableText as="h1" className="text-xl font-semibold" {...te("home.title", "Hem")} />
        {homeRole && (
          <RoleSwitch
            clubId={clubId}
            current={homeRole.area}
            roles={roles.map(({ area, name }) => ({ area, name }))}
            labels={{ button: t("home.role.switch", "Byt roll"), heading: t("home.role.heading", "Visa Hem för") }}
          />
        )}
        <span className="flex-1" />
        {seasonLine && (
          <p className="order-last w-full rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium sm:order-none sm:w-auto sm:px-3 sm:py-1 sm:text-sm" data-testid="season-line">
            {seasonLine}
          </p>
        )}
        {(nav?.notices.length ?? 0) > 0 && (
          // With the role switch beside Hem there is no room on a phone; Notiser is in the menu there.
          <Link
            href={`${base}/notiser`}
            className={`-my-2 ml-auto inline-flex min-h-11 items-center text-[13px] font-medium text-primary-ink hover:underline sm:my-0 sm:ml-0 ${homeRole ? "max-sm:hidden" : ""}`}
          >
            {t("home.allNotices", "Alla notiser")}
          </Link>
        )}
      </div>

      {todos.length > 0 && (
        <section aria-labelledby="home-todo" className="flex flex-col">
          <h2 id="home-todo" className="sr-only">
            {t("home.todo", "Väntar på dig")}
          </h2>
          <TodoStrip
            summary={(todos.length === 1
              ? t("home.todoOne", "1 sak väntar på dig")
              : t("home.todoMany", "{n} saker väntar på dig")
            ).replace("{n}", String(Math.min(todos.length, 3)))}
          >
          <ul className="grid gap-2 md:grid-cols-3">
            {todos.slice(0, 3).map((n) => (
              <li key={n.key}>
                <Link
                  href={n.href}
                  className="flex h-full min-h-11 items-center gap-3 card rounded-2xl px-3 py-2 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
                >
                  <span className="size-2 shrink-0 rounded-full bg-danger shadow-[0_0_0_4px_color-mix(in_srgb,var(--danger)_18%,transparent)]" aria-hidden="true" />
                  <span className="home-todo-text min-w-0 flex-1 leading-snug" title={n.text}>{n.text}</span>
                  <span className="shrink-0 font-semibold text-primary-ink">{n.action} ›</span>
                </Link>
              </li>
            ))}
          </ul>
          </TodoStrip>
        </section>
      )}

      {slots.length === 0 || (!team && !slots.some((slot) => !NEEDS_TEAM.has(slot.card))) ? (
        <EditableText as="p" className="card p-4" {...te("settings.noTeam", "Klubben har inget lag ännu.")} />
      ) : (
        <div className="home-grid grid grid-flow-row-dense grid-cols-2 gap-2 max-sm:flex-1 max-sm:auto-rows-fr xl:flex-1 xl:auto-rows-fr sm:grid-cols-1 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {slots
            .filter((slot) => team || !NEEDS_TEAM.has(slot.card))
            .map((slot, i, shown) => (
              <div
                key={slot.card}
                className={`flex min-w-0 *:flex-1 home-tile ${SIZE_CLASS[slot.size]} ${
                  slot.card === "upcoming" ? "max-sm:order-last max-sm:col-span-2" : FILL_LAST(shown, i) ? "max-sm:col-span-2" : ""
                }`}
              >
                {slot.card === "board" && boardCard && <BoardCard base={base} {...boardCard} />}
                {slot.card === "meetings" && board && <MeetingsCard base={base} today={today} {...meetingLists(board[0], today)} />}
                {slot.card === "table" && (
                  <TableCard
                    base={base}
                    tables={tables?.tables ?? []}
                    seasonLabel={tables?.seasonLabel ?? null}
                    earlier={tables?.earlier ?? false}
                    copy={leagueTableCopy()}
                    tall={slot.size === "tall"}
                  />
                )}
                {slot.card === "tactics" && <TacticsCard base={base} tactic={tactic} marks={marks} />}
                {coach && slot.card === "away" && <AwayCard base={base} data={coach} today={today} />}
                {coach && slot.card === "nextOpponent" && <NextOpponentCard base={base} data={coach} today={today} />}
                {finance && slot.card === "cash" && <CashCard clubId={clubId} data={finance} today={today} />}
                {finance && slot.card === "toBook" && <ToBookCard clubId={clubId} data={finance} today={today} />}
                {finance && slot.card === "deviations" && <DeviationsCard clubId={clubId} data={finance} />}
                {finance && slot.card === "sponsors" && <SponsorsCard clubId={clubId} data={finance} today={today} />}
                {finance && slot.card === "entries" && <EntriesCard clubId={clubId} data={finance} today={today} />}
                {marketing && slot.card === "posts" && <PostsCard base={base} data={marketing} now={now} />}
                {marketing && slot.card === "comments" && <CommentsCard base={base} data={marketing} now={now} />}
                {marketing && slot.card === "stats" && <StatsCard base={base} data={marketing} wide={slot.size === "wide"} />}
                {marketing && slot.card === "sponsorNames" && <SponsorNamesCard base={base} data={marketing} today={today} />}
                {medical && slot.card === "availability" && (
                  <AvailabilityCard base={base} clubId={clubId} data={medical} canEdit={staffAccess(nav?.areas ?? [], nav?.isAdmin ?? false).writeAvailability} />
                )}
                {medical && slot.card === "matchday" && <MatchdayCard base={base} data={medical} />}
                {medical && slot.card === "returning" && <ReturningCard base={base} data={medical} today={today} />}
                {medical && slot.card === "load" && <LoadCard base={base} data={medical} wide={slot.size === "wide"} />}
                {recruitment && slot.card === "assignments" && <AssignmentsCard base={base} data={recruitment} today={today} />}
                {recruitment && slot.card === "priorities" && <PrioritiesCard base={base} data={recruitment} />}
                {recruitment && slot.card === "followed" && <FollowedCard base={base} data={recruitment} today={today} tall={slot.size === "tall"} />}
                {recruitment && slot.card === "opponent" && <OpponentCard base={base} data={recruitment} today={today} />}
                {slot.card === "decisions" && board && (
                  <DecisionsCard
                    base={base}
                    today={today}
                    counts={boardCounts(board[1], context.userId, today)}
                    open={filterDecisions(board[1], "open", context.userId, today).map((d) => ({
                      id: d.id,
                      text: d.text,
                      dueOn: d.dueOn,
                      late: isLate(d, today),
                    }))}
                  />
                )}
                {slot.card === "wheel" && <WheelCard base={base} today={today} entries={wheel} />}
                {slot.card === "finance" && (
                  <FinanceCard
                    base={base}
                    year={thisYear}
                    lines={budget?.lines ?? []}
                    actualThrough={budget?.actualThrough ?? null}
                    startMonth={boardYear?.startMonth}
                  />
                )}
                {slot.card === "upcoming" && <UpcomingCard base={base} today={today} entries={wheel} />}
                {slot.card === "squad" && (
                  <SquadCard base={base} overview={overview} hasSeason={Boolean(season)} toSquad={slots.some((x) => x.card === "pitch" && x.size !== "small")} />
                )}
                {slot.card === "match" && (
                  <MatchCard
                    base={base}
                    summary={
                      matches
                        ? matchSummary(
                            matches.map(({ match, report }) => ({
                              id: match.id,
                              opponent: match.opponentName,
                              playedOn: match.playedOn,
                              goalsFor: match.goalsFor,
                              goalsAgainst: match.goalsAgainst,
                              hasReport: report !== null,
                            })),
                          )
                        : null
                    }
                  />
                )}
                {slot.card === "training" && <TrainingCard base={base} summary={training?.summary ?? null} players={training?.players} />}
                {slot.card === "pitch" && (
                  <PitchCard base={base} overview={overview} shape={shape} asDatahub={slot.size !== "small" || cards.has("reports")} upright={slot.size === "tall"} />
                )}
                {slot.card === "reports" && <ReportsCard base={base} inbox={inbox} />}
                {slot.card === "scouting" && (
                  <ScoutingCard
                    base={base}
                    tall={slot.size === "tall"}
                    summary={scoutingSummary((scouted?.data ?? []).map((r) => r.status as string))}
                    players={(scouted?.data ?? []).map((r) => ({
                      id: r.id as string,
                      name: r.full_name as string,
                      status: r.status as string,
                      group: r.position_group as string | null,
                    }))}
                  />
                )}
                {slot.card === "club" && (
                  <ClubCard
                    base={base}
                    showIdea={nav?.menu.main.includes("playingIdea") ?? false}
                    showSeason={nav?.menu.main.includes("season") ?? false}
                    parts={IDEA_PARTS.filter((part) => staff && canReadPart(staff.mine, part, staff.rules))
                      .map((part) => ({
                        label: PART_LABELS[part],
                        href: `${base}/spelide/${PART_SLUGS[part]}`,
                        ...partProgress(part, idea?.answers ?? {}),
                      }))
                      // Parts written as free text (goals, finance) have no questions to count.
                      .filter((p) => p.total > 0)}
                    hasProfile={Boolean(profile)}
                  />
                )}
              </div>
            ))}
        </div>
      )}

      <CalendarStrip base={base} days={stripDays} />
    </>
  );
}

/** Cards that show a team's data; the board's cards don't need a team. */
const NEEDS_TEAM = new Set(["away", "nextOpponent", "squad", "pitch", "tactics", "match", "training", "scouting", "table", "club", "availability", "matchday", "returning", "load", "assignments", "priorities", "followed", "opponent", "reports"]);

/** A wide card takes two places side by side, a tall one two on top of each other Not on a tablet's one column, and not on a phone, where every card is a small tile; only Närmaste, the fifth of the board's, fills the last row there. */
const SIZE_CLASS: Record<HomeSize, string> = {
  small: "",
  wide: "md:col-span-2",
  tall: "md:row-span-2",
};

/**
 * On a phone the tiles go two by two; with an odd number the last one fills
 * its row, so no gap is left (TJ: tiles side by side look even). The board's
 * Närmaste does this on its own.
 */
function FILL_LAST(shown: readonly { card: string }[], i: number): boolean {
  return i === shown.length - 1 && shown.length % 2 === 1 && !shown.some((s) => s.card === "upcoming");
}

/** Möten on Hem: the coming meetings, nearest first, and the latest one held. */
function meetingLists(meetings: Awaited<ReturnType<typeof loadMeetings>>, today: string) {
  const { upcoming, past } = splitMeetings(meetings, today);
  return { upcoming, latest: past[0] ?? null };
}

function boardCounts(decisions: Awaited<ReturnType<typeof loadDecisions>>, userId: string, today: string) {
  const c = decisionCounts(decisions, userId, today);
  return { open: c.open, late: c.late, done: c.doneThisYear, inProgress: c.inProgress, notStarted: c.notStarted };
}

/** What the Styrelsen card shows: the next meeting, the decisions and the next things in the year wheel. */
function boardSummary(
  [meetings, decisions, items]: [Awaited<ReturnType<typeof loadMeetings>>, Awaited<ReturnType<typeof loadDecisions>>, Awaited<ReturnType<typeof loadCalendarItems>>],
  userId: string,
  today: string,
) {
  const next = meetings.filter((m) => m.heldOn >= today).sort((a, b) => a.heldOn.localeCompare(b.heldOn))[0];
  const counts = decisionCounts(decisions, userId, today);
  return {
    nextMeeting: next ? { label: shortDate(next.heldOn, today), days: daysLabel(daysUntil(next.heldOn, today)) } : null,
    counts: { open: counts.open, late: counts.late, done: counts.doneThisYear, inProgress: counts.inProgress, notStarted: counts.notStarted },
    upcoming: wheelEntries({ items, meetings: [], seasonDates: [] }, today)
      .slice(0, 3)
      .map((e) => ({ key: e.key, title: e.title, when: e.exact ? shortDate(e.date, today) : monthName(Number(e.date.slice(5, 7))) })),
  };
}

async function loadTraining(
  supabase: Parameters<typeof loadSessions>[0],
  teamId: string,
  season: { id: string; startsOn: string | null; endsOn: string | null; closed: boolean } | null,
) {
  const squad = await loadPlayers(supabase, teamId, season);
  const ids = squad.map((p) => p.id);
  // The last half year, but only this season's sessions.
  const { since, until } = seasonWindow(season, daysAgo(180));
  const [sessions, availability] = await Promise.all([
    loadSessions(supabase, teamId, since, until),
    loadAvailability(supabase, ids),
  ]);
  return {
    summary: trainingSummary(sessions, ids, [...availability.values()]),
    players: squad.map((p) => ({ id: p.id, name: p.fullName })),
  };
}

/** Rapporter on the sporting director's Hem: the unread count and the latest reports, unread first. */
async function loadInbox(
  supabase: Awaited<ReturnType<typeof requireClubMember>>["supabase"],
  teamId: string,
  today: string,
): Promise<ReportInbox> {
  // What was sent to your roles, also by yourself in another role.
  const { data: inboxRows } = await supabase.rpc("my_scout_inbox", { p_team_id: teamId });
  const mine = new Map(((inboxRows ?? []) as { submission_id: string; read: boolean }[]).map((r) => [r.submission_id, r.read]));
  const count = [...mine.values()].filter((r) => !r).length;
  const { data } = mine.size
    ? await supabase
        .from("scout_submissions")
        .select("id, kind, title, sent_by, created_at")
        .in("id", [...mine.keys()])
        .order("created_at", { ascending: false })
        .limit(12)
    : { data: [] };
  const isRead = (id: string) => mine.get(id) === true;
  const rows = (data ?? []).sort((a, b) => Number(isRead(a.id as string)) - Number(isRead(b.id as string)));
  const ids = [...new Set(rows.map((r) => r.sent_by as string | null).filter((x): x is string => Boolean(x)))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || "Ledare"]));
  return {
    unread: count ?? 0,
    items: rows.map((r) => ({
      id: r.id as string,
      kind: r.kind as string,
      title: r.title as string,
      from: names.get(r.sent_by as string) ?? "",
      sentOn: shortDate((r.created_at as string).slice(0, 10), today),
      read: isRead(r.id as string),
    })),
  };
}
