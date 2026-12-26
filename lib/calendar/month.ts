// Kalender's month (TJ, 2026-12-26): weeks Monday to Sunday, starting with the
// week that holds day 1, so the 1st is always in the top row. The weeks run
// until the month's last day: five rows most months, four for a February
// that starts on a Monday, six when the month touches six weeks. The last row
// shows the start of the next month, greyed. Pure functions.

import { addDays } from "@/lib/season/calendar";
import { isoWeekday } from "@/lib/home/calendar";

export type MonthWeek = { number: number; dates: string[] };

/** "2027-03" from "2027-03-14"; null when not a month. */
export function parseMonth(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  return year >= 2000 && year <= 2100 ? value : null;
}

/** "2027-03-14" or null. */
export function parseDay(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : value;
}

export function shiftMonth(month: string, n: number): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

export function lastDayOf(month: string): string {
  return addDays(`${shiftMonth(month, 1)}-01`, -1);
}

/** ISO week number (Swedish calendars count weeks this way). */
export function isoWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - isoWeekday(date));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

/** The month's weeks, from the week of the 1st to the week of the last day. */
export function monthWeeks(month: string): MonthWeek[] {
  const first = `${month}-01`;
  const last = lastDayOf(month);
  let monday = addDays(first, 1 - isoWeekday(first));
  const weeks: MonthWeek[] = [];
  while (monday <= last) {
    weeks.push({ number: isoWeek(monday), dates: Array.from({ length: 7 }, (_, i) => addDays(monday, i)) });
    monday = addDays(monday, 7);
  }
  return weeks;
}

const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

/** "mars 2027". */
export function monthTitle(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** "fredag 14 mars". */
export function dayTitle(date: string): string {
  const days = ["", "måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag", "söndag"];
  return `${days[isoWeekday(date)]} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}
