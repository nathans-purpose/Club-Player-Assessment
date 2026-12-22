// How the season looks: key dates (a month is enough, the day when known),
// the training schedule per part of the year, and when the squad is to be
// confirmed. Pure functions; the database side is
// supabase/migrations/20261225000000_season_calendar.sql.

import { z } from "zod";

export const DATE_KINDS = ["preseason_start", "cup_start", "cup_match", "league_start", "league_end"] as const;
export type DateKind = (typeof DATE_KINDS)[number];

export const DATE_LABELS: Record<DateKind, string> = {
  preseason_start: "Försäsongen börjar",
  cup_start: "Cupen börjar",
  cup_match: "Cupmatch",
  league_start: "Serien börjar",
  league_end: "Säsongen slutar",
};

/** A key date. `date` is YYYY-MM-DD; without `exact` only its month is known and it is the 1st. */
export type SeasonDate = { kind: DateKind; date: string; exact: boolean; note: string | null };

/** Training in one part of the year. Months are YYYY-MM; both null = the whole year. */
export type TrainingPeriod = {
  name: string;
  fromMonth: string | null;
  toMonth: string | null;
  /** ISO weekdays, 1 = Monday … 7 = Sunday. */
  weekdays: number[];
  /** Sessions a week when the days are not fixed. */
  perWeek: number | null;
};

export type SeasonCalendar = {
  seasonId: string;
  label: string;
  hasCup: boolean | null;
  confirmDays: number;
  dates: SeasonDate[];
  periods: TrainingPeriod[];
};

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const WEEKDAY_SHORT: Record<number, string> = { 1: "Mån", 2: "Tis", 3: "Ons", 4: "Tors", 5: "Fre", 6: "Lör", 7: "Sön" };
const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
const MONTHS_SHORT = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** How long before the league starts the squad is confirmed; the choices offered. */
export const CONFIRM_DAY_CHOICES = [7, 14, 21, 28, 42] as const;

// ---------------------------------------------------------------------------
// Months and dates
// ---------------------------------------------------------------------------

export const monthOf = (date: string) => date.slice(0, 7);

/** "2027-04" + n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string, short = false): string {
  const [y, m] = month.split("-").map(Number);
  return `${(short ? MONTHS_SHORT : MONTHS)[m - 1]} ${y}`;
}

/** "11 april 2027", or "april 2027" when only the month is known. */
export function formatSeasonDate(d: Pick<SeasonDate, "date" | "exact">): string {
  const day = Number(d.date.slice(8, 10));
  return d.exact ? `${day} ${monthLabel(monthOf(d.date))}` : monthLabel(monthOf(d.date));
}

/** The months to pick from: a year back and a year and a half ahead, plus any month already saved. */
export function monthChoices(today: string, saved: readonly string[] = []): string[] {
  const start = addMonths(monthOf(today), -12);
  const months = new Set(Array.from({ length: 31 }, (_, i) => addMonths(start, i)));
  for (const m of saved) months.add(m);
  return [...months].sort();
}

/** Builds a date from a month and an optional day; a day past the month's end is clamped. */
export function makeDate(month: string, day: number | null): { date: string; exact: boolean } {
  if (!day) return { date: `${month}-01`, exact: false };
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { date: `${month}-${String(Math.min(Math.max(1, day), last)).padStart(2, "0")}`, exact: true };
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

export const dateOf = (calendar: Pick<SeasonCalendar, "dates">, kind: DateKind) =>
  calendar.dates.find((d) => d.kind === kind) ?? null;

// ---------------------------------------------------------------------------
// Where in the season we are
// ---------------------------------------------------------------------------

export type SeasonPhase = "unknown" | "before" | "preseason" | "league" | "after";

export const PHASE_LABELS: Record<SeasonPhase, string> = {
  unknown: "",
  before: "Före försäsongen",
  preseason: "Försäsong",
  league: "Säsong",
  after: "Säsongen är slut",
};

export type SeasonStatus = {
  phase: SeasonPhase;
  /** The next key date, if any. */
  next: (SeasonDate & { daysLeft: number }) | null;
};

export function seasonStatus(calendar: Pick<SeasonCalendar, "dates">, today: string): SeasonStatus {
  const pre = dateOf(calendar, "preseason_start");
  const league = dateOf(calendar, "league_start");
  const end = dateOf(calendar, "league_end");
  // With only a month, the phase starts with that month.
  let phase: SeasonPhase = "unknown";
  if (end && today > (end.exact ? end.date : `${monthOf(end.date)}-31`)) phase = "after";
  else if (league && today >= league.date) phase = "league";
  else if (pre && today >= pre.date) phase = "preseason";
  else if (pre || league) phase = "before";
  const upcoming = [...calendar.dates]
    .filter((d) => d.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return { phase, next: upcoming ? { ...upcoming, daysLeft: daysBetween(today, upcoming.date) } : null };
}

/** "Försäsong · seriestart om 23 dagar", for Hem. Null when nothing is filled in. */
export function seasonStatusLine(calendar: Pick<SeasonCalendar, "dates">, today: string): string | null {
  const { phase, next } = seasonStatus(calendar, today);
  if (phase === "unknown") return null;
  // Before preseason the next date says it all.
  const parts = phase === "before" && next ? [] : [PHASE_LABELS[phase]];
  if (next) {
    const what = parts.length ? DATE_LABELS[next.kind].toLowerCase() : DATE_LABELS[next.kind];
    parts.push(
      next.exact
        ? `${what} ${next.daysLeft === 1 ? "i morgon" : `om ${next.daysLeft} dagar`}`
        : `${what} i ${monthLabel(monthOf(next.date)).split(" ")[0]}`,
    );
  }
  return parts.join(" · ");
}

// ---------------------------------------------------------------------------
// Training
// ---------------------------------------------------------------------------

export function sessionsPerWeek(p: Pick<TrainingPeriod, "weekdays" | "perWeek">): number {
  return p.weekdays.length || p.perWeek || 0;
}

/** "Mån, Tis, Tors, Fre", or "3 gånger i veckan" when the days are not fixed. */
export function weekLabel(p: Pick<TrainingPeriod, "weekdays" | "perWeek">): string {
  if (p.weekdays.length) return [...p.weekdays].sort().map((d) => WEEKDAY_SHORT[d]).join(", ");
  if (p.perWeek) return `${p.perWeek} ${p.perWeek === 1 ? "gång" : "gånger"} i veckan`;
  return "Inga träningsdagar valda";
}

/** The period that applies to a month: the first one covering it, or the whole-year one. */
export function periodForMonth(periods: readonly TrainingPeriod[], month: string): TrainingPeriod | null {
  return (
    periods.find((p) => p.fromMonth && p.toMonth && p.fromMonth <= month && month <= p.toMonth) ??
    periods.find((p) => !p.fromMonth) ??
    null
  );
}

/**
 * Periods suggested from the dates: preseason up to the league start, then
 * the league season to its end (or six months on). Empty without dates.
 */
export function suggestPeriods(dates: readonly SeasonDate[]): TrainingPeriod[] {
  const pre = dates.find((d) => d.kind === "preseason_start");
  const league = dates.find((d) => d.kind === "league_start");
  const end = dates.find((d) => d.kind === "league_end");
  const periods: TrainingPeriod[] = [];
  if (pre && league && monthOf(pre.date) < monthOf(league.date)) {
    periods.push({
      name: "Försäsong",
      fromMonth: monthOf(pre.date),
      toMonth: addMonths(monthOf(league.date), -1),
      weekdays: [1, 2, 4, 5],
      perWeek: null,
    });
  }
  if (league) {
    const from = monthOf(league.date);
    periods.push({
      name: "Säsong",
      fromMonth: from,
      toMonth: end && monthOf(end.date) >= from ? monthOf(end.date) : addMonths(from, 6),
      weekdays: [2, 4],
      perWeek: null,
    });
  }
  return periods;
}

// ---------------------------------------------------------------------------
// The timeline drawn in the form and on the squad page
// ---------------------------------------------------------------------------

export type TimelineSegment = { kind: "preseason" | "league"; from: number; to: number };
export type TimelineMark = { kind: DateKind; at: number; label: string };
export type Timeline = { months: string[]; segments: TimelineSegment[]; marks: TimelineMark[]; today: number | null };

/** Positions 0–1 along the months from the first date to the last (at least six months). */
export function timeline(dates: readonly SeasonDate[], today: string): Timeline | null {
  if (!dates.length) return null;
  const sorted = [...dates].sort((a, b) => a.date.localeCompare(b.date));
  const first = monthOf(sorted[0].date);
  let last = monthOf(sorted[sorted.length - 1].date);
  const league = dates.find((d) => d.kind === "league_start");
  const end = dates.find((d) => d.kind === "league_end");
  if (league && !end) last = addMonths(monthOf(league.date), 6) > last ? addMonths(monthOf(league.date), 6) : last;
  if (addMonths(first, 5) > last) last = addMonths(first, 5);
  const months: string[] = [];
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m);
  const startMs = Date.parse(`${first}-01T00:00:00Z`);
  const endMs = Date.parse(`${addMonths(last, 1)}-01T00:00:00Z`);
  const pos = (date: string) => Math.min(1, Math.max(0, (Date.parse(`${date}T00:00:00Z`) - startMs) / (endMs - startMs)));
  const pre = dates.find((d) => d.kind === "preseason_start");
  const segments: TimelineSegment[] = [];
  if (pre) segments.push({ kind: "preseason", from: pos(pre.date), to: league ? pos(league.date) : pos(pre.date) });
  if (league) {
    // A month-only end runs to the end of that month.
    const endDate = end ? (end.exact ? end.date : `${addMonths(monthOf(end.date), 1)}-01`) : null;
    segments.push({ kind: "league", from: pos(league.date), to: endDate ? pos(endDate) : 1 });
  }
  return {
    months,
    segments,
    marks: sorted.map((d) => ({ kind: d.kind, at: pos(d.date), label: `${DATE_LABELS[d.kind]}: ${formatSeasonDate(d)}` })),
    today: today >= `${first}-01` && today < `${addMonths(last, 1)}-01` ? pos(today) : null,
  };
}

// ---------------------------------------------------------------------------
// Confirming the squad
// ---------------------------------------------------------------------------

export type ConfirmWindow = { deadline: string; opensOn: string; open: boolean; daysLeft: number };

/**
 * When the squad is confirmed: from `confirmDays` before the league starts
 * until a month after, so a late club is still reminded. Null without a
 * league start.
 */
export function confirmWindow(calendar: Pick<SeasonCalendar, "dates" | "confirmDays">, today: string): ConfirmWindow | null {
  const league = dateOf(calendar, "league_start");
  if (!league) return null;
  const opensOn = addDays(league.date, -calendar.confirmDays);
  return {
    deadline: league.date,
    opensOn,
    open: today >= opensOn && today <= addDays(league.date, 30),
    daysLeft: daysBetween(today, league.date),
  };
}

// ---------------------------------------------------------------------------
// The form's payload
// ---------------------------------------------------------------------------

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const day = z.number().int().min(1).max(31).nullable();

export const calendarInput = z.object({
  label: z.string().trim().min(1).max(20),
  hasCup: z.boolean().nullable(),
  confirmDays: z.number().int().min(0).max(120),
  dates: z
    .array(z.object({ kind: z.enum(DATE_KINDS), month, day, note: z.string().trim().max(60).nullable() }))
    .max(40),
  periods: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        fromMonth: month.nullable(),
        toMonth: month.nullable(),
        weekdays: z.array(z.number().int().min(1).max(7)).max(7),
        perWeek: z.number().int().min(1).max(14).nullable(),
      }),
    )
    .max(12),
});
export type CalendarInput = z.infer<typeof calendarInput>;

export type ParsedCalendar =
  | { ok: true; label: string; hasCup: boolean | null; confirmDays: number; dates: SeasonDate[]; periods: TrainingPeriod[] }
  | { ok: false; message: string };

/** Checks the form's JSON and turns it into rows. Swedish messages for the person filling in. */
export function parseCalendarInput(raw: unknown): ParsedCalendar {
  const parsed = calendarInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Något i formuläret ser inte rätt ut. Kontrollera och försök igen." };
  const v = parsed.data;
  const singles = v.dates.filter((d) => d.kind !== "cup_match").map((d) => d.kind);
  if (new Set(singles).size !== singles.length) return { ok: false, message: "Varje datum kan bara finnas en gång." };
  // Without a cup, cup dates are dropped rather than refused.
  const kept = v.dates.filter((d) => v.hasCup !== false || (d.kind !== "cup_start" && d.kind !== "cup_match"));
  const dates: SeasonDate[] = kept.map((d) => ({ kind: d.kind, ...makeDate(d.month, d.day), note: d.note || null }));
  const at = (k: DateKind) => dates.find((d) => d.kind === k)?.date;
  const pre = at("preseason_start");
  const league = at("league_start");
  const end = at("league_end");
  if (pre && league && monthOf(pre) > monthOf(league)) return { ok: false, message: "Försäsongen kan inte börja efter serien." };
  if (league && end && monthOf(end) < monthOf(league)) return { ok: false, message: "Säsongen kan inte sluta innan serien börjar." };
  const periods: TrainingPeriod[] = [];
  for (const p of v.periods) {
    if ((p.fromMonth === null) !== (p.toMonth === null)) return { ok: false, message: `Välj både första och sista månad för ${p.name}.` };
    if (p.fromMonth && p.toMonth && p.fromMonth > p.toMonth)
      return { ok: false, message: `${p.name} slutar innan den börjar. Byt plats på månaderna.` };
    periods.push({ ...p, weekdays: [...new Set(p.weekdays)].sort(), perWeek: p.weekdays.length ? null : p.perWeek });
  }
  return { ok: true, label: v.label, hasCup: v.hasCup, confirmDays: v.confirmDays, dates, periods };
}

/** The season's label suggested for a new club: next year from October on. */
export function suggestedSeasonLabel(today: string): string {
  const year = Number(today.slice(0, 4));
  return String(Number(today.slice(5, 7)) >= 10 ? year + 1 : year);
}
