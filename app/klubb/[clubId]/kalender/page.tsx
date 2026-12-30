import type { Metadata } from "next";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
import { monthWeeks, parseDay, parseMonth } from "@/lib/calendar/month";
import { clubLabel } from "@/lib/club/label";
import { APP_NAME } from "@/lib/config";
import { buildCalendar, type CalendarShow } from "@/lib/home/calendar";
import { loadCalendarRows } from "@/lib/home/calendar-data";
import { t } from "@/lib/i18n";
import { loadClubNav } from "@/lib/navigation/data";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { staffAccess } from "@/lib/staff-tabs/access";
import { loadMyStaffRole } from "@/lib/staff-tabs/data";
import { MonthView, type CalendarRights } from "./month-view";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Kalender – ${APP_NAME}` };

// Kalender (TJ, 2026-12-26): the month at a glance, with what the member's
// role may see (like the strip on Hem), and the place to add or change
// things: press a day to add, press an entry to change it.
export default function CalendarPage({ params, searchParams }: PageProps<"/klubb/[clubId]/kalender">) {
  return (
    <main className="calendar-page mx-auto flex w-full max-w-7xl flex-col gap-(--home-gap) p-(--home-gap) sm:px-4 lg:flex-1">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Calendar params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Calendar({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/kalender">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <CalendarKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function CalendarKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const context = await requireClubMember(clubId);
  const [nav, role, boardAccess] = await Promise.all([loadClubNav(clubId), loadMyStaffRole(context), loadBoardAccess(clubId)]);
  const { supabase, team, season, activeSeason } = context;

  const today = new Date().toISOString().slice(0, 10);
  const openDay = parseDay(query.dag);
  const month = parseMonth(query.manad) ?? openDay?.slice(0, 7) ?? today.slice(0, 7);
  const weeks = monthWeeks(month);
  const dates = weeks.flatMap((w) => w.dates);

  // What the calendar shows follows the menu, as on Hem; Fler sidor counts for admins.
  const menu = new Set([...(nav?.menu.main ?? []), ...(nav?.menu.more ?? [])]);
  const show: CalendarShow = {
    matches: menu.has("match"),
    training: menu.has("training"),
    board: menu.has("board"),
    squad: menu.has("squad"),
    seasonPage: menu.has("season"),
  };
  const [rows, seasonCalendar] = await Promise.all([
    loadCalendarRows(supabase, {
      clubId,
      teamId: team?.id ?? null,
      seasonId: season?.id ?? null,
      from: dates[0],
      to: dates[dates.length - 1],
      show,
      userId: context.userId,
    }),
    loadSeasonCalendar(supabase, season?.id),
  ]);
  const days = buildCalendar({ today, show, season: seasonCalendar, dates, ...rows });

  const access = staffAccess(role?.areas ?? null, context.role === "admin");
  const current = Boolean(season && activeSeason && season.id === activeSeason.id);
  // An old season is read-only (no line about it, TJ 2026-12-26: the year shows at the top): adding matches and training needs the current one.
  const rights: CalendarRights = {
    matches: show.matches && access.writeMatches && context.canEditTeam && current,
    training: show.training && access.writeFitness && context.canEditTeam && current,
    board: boardAccess.board,
    team: Boolean(team) && context.canEditTeam,
  };

  return (
    <MonthView
      key={`${month}-${openDay ?? ""}`}
      clubId={clubId}
      clubName={clubLabel(context.club)}
      month={month}
      today={today}
      openDay={openDay && dates.includes(openDay) ? openDay : null}
      weeks={weeks.map((w, i) => ({ number: w.number, days: days.slice(i * 7, i * 7 + 7) }))}
      rights={rights}
      kinds={[
        ...(show.matches ? (["match"] as const) : []),
        ...(show.training ? (["training"] as const) : []),
        ...(show.board ? (["meeting", "board"] as const) : []),
        "season",
        "own",
      ]}
    />
  );
}
