// Frånvarohistorik (TJ, 2027-01-01): how much of the season's matches and
// trainings each player was available for, when they were away and why.
// Pure functions; the page reads the stretches from player_availability_log,
// player_absences and (medical staff only) player_injuries.
//
// Who sees which reason follows the rules for the availability page:
//   * medical staff see the injury or illness itself ("Hamstring", "Influensa"),
//   * coaches, the sporting director and admins see "Skada" (a coach's mark)
//     or "Skada eller sjukdom" (the medical staff's Ej spelbar), never the cause,
//   * everyone else sees only "Ej spelbar".
// Holidays, studies, work and busy are not health data, so everyone sees them.

import { ABSENCE_LABELS, type AbsenceReason } from "./absences";
import { injuryLabel } from "./injuries";
import { periodForMonth, type TrainingPeriod } from "@/lib/season/calendar";

export type HistoryViewer = "medical" | "staff" | "member";

/** A stretch of days (both ends included) with one reason. `untilOn` null: still going on. */
export type HistoryStretch = { playerId: string; fromOn: string; untilOn: string | null } & (
  | { source: "status"; status: "limited" | "unavailable"; setByCoach: boolean }
  | { source: "absence"; reason: AbsenceReason }
  | { source: "injury"; kind: "injury" | "illness"; typeKey: string; label: string | null }
);

export type HistoryEvent = { date: string; kind: "match" | "training" };

/** "away" counts against the player's availability; "limited" (Osäker) does not, but is shown. */
export type DayState = "away" | "limited";
export type CauseGroup = "health" | "other" | "limited";

export type Cause = { key: string; label: string; state: DayState; group: CauseGroup };

// Which reason wins when two cover the same day.
const RANK = { injury: 0, unavailable: 1, absence: 2, limited: 3 } as const;

function rank(s: HistoryStretch): number {
  if (s.source === "injury") return RANK.injury;
  if (s.source === "absence") return RANK.absence;
  return s.status === "unavailable" ? RANK.unavailable : RANK.limited;
}

/** The reason of one stretch as the viewer may see it. */
export function causeOf(s: HistoryStretch, viewer: HistoryViewer): Cause {
  if (s.source === "absence") return { key: s.reason, label: ABSENCE_LABELS[s.reason], state: "away", group: "other" };
  if (s.source === "status" && s.status === "limited") return { key: "limited", label: "Osäker", state: "limited", group: "limited" };
  if (s.source === "injury") {
    // Only the medical staff ever get injury rows (RLS), but never show one to anyone else.
    if (viewer === "medical") return { key: `injury:${s.typeKey}:${s.label ?? ""}`, label: injuryLabel(s.typeKey, s.label), state: "away", group: "health" };
    return viewer === "staff"
      ? { key: "health", label: "Skada eller sjukdom", state: "away", group: "health" }
      : { key: "unavailable", label: "Ej spelbar", state: "away", group: "health" };
  }
  if (viewer === "member") return { key: "unavailable", label: "Ej spelbar", state: "away", group: "health" };
  if (s.setByCoach) return { key: "coach_injury", label: "Skada", state: "away", group: "health" };
  return viewer === "staff"
    ? { key: "health", label: "Skada eller sjukdom", state: "away", group: "health" }
    : { key: "unavailable", label: "Ej spelbar", state: "away", group: "health" };
}

export function addDay(date: string, n = 1): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const covers = (s: Pick<HistoryStretch, "fromOn" | "untilOn">, date: string, today: string) =>
  s.fromOn <= date && (s.untilOn ?? today) >= date;

/** The reason of a player's day, or null when they were available. */
export function dayCause(stretches: readonly HistoryStretch[], date: string, today: string, viewer: HistoryViewer): Cause | null {
  let best: HistoryStretch | null = null;
  for (const s of stretches) {
    if (!covers(s, date, today)) continue;
    if (!best || rank(s) < rank(best)) best = s;
  }
  return best ? causeOf(best, viewer) : null;
}

export type Counts = { total: number; away: number; limited: number };
export type CauseCount = Cause & { days: number; matches: number; trainings: number };
export type Span = { fromOn: string; untilOn: string; cause: Cause };

export type PlayerHistory = {
  id: string;
  name: string;
  matches: Counts;
  trainings: Counts;
  /** Share (0–1) of the season's matches and trainings so far the player was available for; null with none yet. */
  available: number | null;
  daysAway: number;
  daysLimited: number;
  /** Most common first: by matches and trainings missed, then by days. */
  causes: CauseCount[];
  /** Days away or Osäker, joined into stretches, for the timeline. */
  spans: Span[];
  /** Away or Osäker today, also after the season. */
  today: Cause | null;
};

export type HistoryRange = { from: string; to: string };

function share(c: Counts, d: Counts): number | null {
  const total = c.total + d.total;
  return total ? (total - c.away - d.away) / total : null;
}

/** One player's season so far: `range.to` is today or the season's last day, whichever comes first. */
export function playerHistory(
  player: { id: string; name: string },
  stretches: readonly HistoryStretch[],
  events: readonly HistoryEvent[],
  range: HistoryRange,
  today: string,
  viewer: HistoryViewer,
): PlayerHistory {
  const own = stretches.filter((s) => s.playerId === player.id && s.fromOn <= range.to && (s.untilOn ?? today) >= range.from);
  const matches: Counts = { total: 0, away: 0, limited: 0 };
  const trainings: Counts = { total: 0, away: 0, limited: 0 };
  const causes = new Map<string, CauseCount>();
  const spans: Span[] = [];
  let daysAway = 0;
  let daysLimited = 0;
  const bump = (cause: Cause) => {
    const c = causes.get(cause.key) ?? { ...cause, days: 0, matches: 0, trainings: 0 };
    causes.set(cause.key, c);
    return c;
  };
  for (let d = range.from; d <= range.to; d = addDay(d)) {
    const cause = own.length ? dayCause(own, d, today, viewer) : null;
    if (!cause) continue;
    bump(cause).days += 1;
    if (cause.state === "away") daysAway += 1;
    else daysLimited += 1;
    const last = spans.at(-1);
    if (last && last.cause.key === cause.key && addDay(last.untilOn) === d) last.untilOn = d;
    else spans.push({ fromOn: d, untilOn: d, cause });
  }
  for (const e of events) {
    if (e.date < range.from || e.date > range.to) continue;
    const bucket = e.kind === "match" ? matches : trainings;
    bucket.total += 1;
    const cause = own.length ? dayCause(own, e.date, today, viewer) : null;
    if (!cause) continue;
    if (cause.state === "away") bucket.away += 1;
    else bucket.limited += 1;
    const c = bump(cause);
    if (e.kind === "match") c.matches += 1;
    else c.trainings += 1;
  }
  return {
    id: player.id,
    name: player.name,
    matches,
    trainings,
    available: share(matches, trainings),
    daysAway,
    daysLimited,
    causes: sortCauses([...causes.values()]),
    spans,
    today: dayCause(
      stretches.filter((s) => s.playerId === player.id),
      today,
      today,
      viewer,
    ),
  };
}

function sortCauses(list: CauseCount[]): CauseCount[] {
  return list.sort(
    (a, b) =>
      (a.state === b.state ? 0 : a.state === "away" ? -1 : 1) ||
      b.matches + b.trainings - (a.matches + a.trainings) ||
      b.days - a.days ||
      a.label.localeCompare(b.label, "sv"),
  );
}

export type TeamHistory = {
  players: PlayerHistory[];
  matches: number;
  trainings: number;
  /** Share (0–1) of all player places at matches and trainings that were available; null with none yet. */
  available: number | null;
  /** Players away today, and Osäker today. */
  awayToday: number;
  limitedToday: number;
  /** The whole squad's reasons, most common first. */
  causes: CauseCount[];
};

/** The squad's season so far; players with the lowest availability first. */
export function teamHistory(
  players: readonly { id: string; name: string }[],
  stretches: readonly HistoryStretch[],
  events: readonly HistoryEvent[],
  range: HistoryRange,
  today: string,
  viewer: HistoryViewer,
): TeamHistory {
  const list = players.map((p) => playerHistory(p, stretches, events, range, today, viewer));
  const inRange = events.filter((e) => e.date >= range.from && e.date <= range.to);
  const matches = inRange.filter((e) => e.kind === "match").length;
  const trainings = inRange.length - matches;
  const places = list.length * inRange.length;
  const away = list.reduce((n, p) => n + p.matches.away + p.trainings.away, 0);
  const causes = new Map<string, CauseCount>();
  for (const p of list)
    for (const c of p.causes) {
      const cur = causes.get(c.key) ?? { ...c, days: 0, matches: 0, trainings: 0 };
      cur.days += c.days;
      cur.matches += c.matches;
      cur.trainings += c.trainings;
      causes.set(c.key, cur);
    }
  return {
    players: sortByAbsence(list),
    matches,
    trainings,
    available: places ? (places - away) / places : null,
    awayToday: list.filter((p) => p.today?.state === "away").length,
    limitedToday: list.filter((p) => p.today?.state === "limited").length,
    causes: sortCauses([...causes.values()]),
  };
}

/** Most away first: lowest availability, then most days away, then name. */
export function sortByAbsence(list: readonly PlayerHistory[]): PlayerHistory[] {
  return [...list].sort(
    (a, b) =>
      (a.available ?? 1) - (b.available ?? 1) ||
      b.daysAway - a.daysAway ||
      b.daysLimited - a.daysLimited ||
      a.name.localeCompare(b.name, "sv"),
  );
}

/** "87 %", or a dash with nothing to count yet. */
export function formatShare(value: number | null): string {
  return value === null ? "–" : `${Math.round(value * 100)} %`;
}

/**
 * Training days from the club's schedule, for a season with no training
 * registered in Träning: each weekday of the period that covers the month.
 */
export function scheduledTrainings(periods: readonly TrainingPeriod[], range: HistoryRange): string[] {
  const out: string[] = [];
  for (let d = range.from; d <= range.to; d = addDay(d)) {
    const period = periodForMonth(periods, d.slice(0, 7));
    if (!period) continue;
    const weekday = ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
    if (period.weekdays.includes(weekday)) out.push(d);
  }
  return out;
}

export type WeekLoad = { weekStart: string; days: number } & Record<CauseGroup, number>;

/**
 * How many players were away (or Osäker) on an average day of each week, per
 * kind of reason, for the squad's bar chart. Weeks start on Monday.
 */
export function squadByWeek(players: readonly Pick<PlayerHistory, "spans">[], range: HistoryRange): WeekLoad[] {
  const weeks: WeekLoad[] = [];
  const index = new Map<string, WeekLoad>();
  const mondayOf = (d: string) => addDay(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));
  for (let d = range.from; d <= range.to; d = addDay(d)) {
    const w = mondayOf(d);
    let week = index.get(w);
    if (!week) {
      week = { weekStart: w, days: 0, health: 0, other: 0, limited: 0 };
      index.set(w, week);
      weeks.push(week);
    }
    week.days += 1;
  }
  for (const p of players)
    for (const s of p.spans)
      for (let d = s.fromOn < range.from ? range.from : s.fromOn; d <= s.untilOn && d <= range.to; d = addDay(d)) {
        const week = index.get(mondayOf(d));
        if (week) week[s.cause.group] += 1;
      }
  for (const w of weeks) {
    w.health /= w.days;
    w.other /= w.days;
    w.limited /= w.days;
  }
  return weeks;
}

/** Matches and trainings that fell inside a stretch. */
export function eventsIn(events: readonly HistoryEvent[], span: Pick<Span, "fromOn" | "untilOn">): { matches: number; trainings: number } {
  let matches = 0;
  let trainings = 0;
  for (const e of events) {
    if (e.date < span.fromOn || e.date > span.untilOn) continue;
    if (e.kind === "match") matches += 1;
    else trainings += 1;
  }
  return { matches, trainings };
}
