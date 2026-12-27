import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { monthWeeks } from "@/lib/calendar/month";
import {
  buildCalendar,
  type CalendarEventKind,
  type CalendarShow,
} from "@/lib/home/calendar";
import { loadCalendarRows } from "@/lib/home/calendar-data";
import { loadClubNav } from "@/lib/navigation/data";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { totalMinutes } from "./model";
import { readParts } from "./parse";

/** One thing on a day in the plan's calendar: what Kalender shows. */
export type PlanCalendarEvent = {
  key: string;
  kind: CalendarEventKind;
  title: string;
  detail: string;
  time: string | null;
  planned: boolean;
  cancelled: boolean;
};
export type PlanCalendarSession = {
  id: string;
  title: string;
  startsAt: string | null;
  minutes: number;
};
export type PlanCalendarDay = {
  date: string;
  isToday: boolean;
  isPast: boolean;
  events: PlanCalendarEvent[];
  plans: PlanCalendarSession[];
};
export type PlanCalendarMonth = {
  month: string;
  weeks: { number: number; days: PlanCalendarDay[] }[];
};

/**
 * A month for the calendar that opens on Nytt pass (TJ, 2026-12-26): the
 * same trainings, matches and meetings as Kalender shows the member, plus the
 * training plans already made, per day.
 */
export async function loadPlanMonth(
  context: ClubContext,
  clubId: string,
  month: string,
  today: string,
): Promise<PlanCalendarMonth> {
  const { supabase, team, season } = context;
  const weeks = monthWeeks(month);
  const dates = weeks.flatMap((w) => w.dates);
  const nav = await loadClubNav(clubId);
  const menu = new Set([...(nav?.menu.main ?? []), ...(nav?.menu.more ?? [])]);
  const show: CalendarShow = {
    matches: menu.has("match"),
    training: menu.has("training"),
    board: menu.has("board"),
    squad: menu.has("squad"),
    seasonPage: menu.has("season"),
  };
  const [rows, seasonCalendar, plans] = await Promise.all([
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
    team
      ? supabase
          .from("training_plans")
          .select("id, held_on, starts_at, title, parts")
          .eq("team_id", team.id)
          .gte("held_on", dates[0])
          .lte("held_on", dates[dates.length - 1])
          .order("starts_at", { nullsFirst: true })
      : null,
  ]);
  const days = new Map(
    buildCalendar({ today, show, season: seasonCalendar, dates, ...rows }).map(
      (d) => [d.date, d],
    ),
  );
  const byDay = new Map<string, PlanCalendarSession[]>();
  for (const r of plans?.data ?? []) {
    const list = byDay.get(r.held_on as string) ?? [];
    list.push({
      id: r.id as string,
      title: (r.title as string) ?? "",
      startsAt: r.starts_at ? (r.starts_at as string).slice(0, 5) : null,
      minutes: totalMinutes(readParts(r.parts)),
    });
    byDay.set(r.held_on as string, list);
  }
  return {
    month,
    weeks: weeks.map((w) => ({
      number: w.number,
      days: w.dates.map((date) => {
        const day = days.get(date);
        return {
          date,
          isToday: date === today,
          isPast: date < today,
          events: (day?.events ?? []).map((e) => ({
            key: e.key,
            kind: e.kind,
            title: e.title,
            detail: e.detail,
            time: e.time,
            planned: Boolean(e.planned),
            cancelled: Boolean(e.cancelled),
          })),
          plans: byDay.get(date) ?? [],
        };
      }),
    })),
  };
}
