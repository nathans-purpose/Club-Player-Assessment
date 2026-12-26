// The calendar strip at the bottom of Hem (TJ, 2026-12-24): two days back,
// today, and the coming two weeks, across the whole width. What it shows
// follows the member's role, like the menu: a coach sees matches and
// training, the board its meetings and year-wheel dates, and a role the club
// lets read Styrelse (e.g. the sporting director) sees those too. Pure
// functions; the rows are read in calendar-data.ts.

import { addDays, DATE_LABELS, dateOf, periodForMonth, monthOf, type SeasonCalendar } from "@/lib/season/calendar";

/** Days shown before today, and after it. 2 + today + 13 = 16 columns, about two weeks ahead. */
export const DAYS_BEFORE = 2;
export const DAYS_AFTER = 13;

export type CalendarEventKind = "match" | "training" | "meeting" | "board" | "season" | "own";

/** One colour per kind, the same in the strip and its legend. */
export const EVENT_COLORS: Record<CalendarEventKind, string> = {
  match: "var(--primary)",
  training: "var(--scale-high)",
  meeting: "var(--accent)",
  board: "var(--scale-mid)",
  season: "#2f8f88",
  own: "var(--muted)",
};

/** The kinds of match a club plays (Kalender, TJ 2026-12-26). */
export type MatchKind = "league" | "cup" | "friendly";
export const MATCH_KIND_LABELS: Record<MatchKind, string> = { league: "Seriematch", cup: "Cupmatch", friendly: "Träningsmatch" };

export type EntryKind = "training" | "reminder" | "note" | "other";
export type EntryAudience = "me" | "team" | "board";
export const ENTRY_KIND_LABELS: Record<EntryKind, string> = { training: "Träning", reminder: "Påminnelse", note: "Anteckning", other: "Händelse" };
export const AUDIENCE_LABELS: Record<EntryAudience, string> = { me: "Bara jag", team: "Lagets ledare", board: "Styrelsen" };

/**
 * What the calendar may change about an event, when it is pressed (Kalender).
 * Recorded training, the year wheel and the season's dates are changed on
 * their own pages and have none.
 */
export type CalendarEdit =
  | {
      type: "match";
      id: string;
      date: string | null;
      time: string | null;
      place: string | null;
      note: string | null;
      matchKind: MatchKind;
      opponent: string;
      venue: "home" | "away" | null;
      movedFrom: string | null;
      played: boolean;
    }
  | { type: "meeting"; id: string; date: string; time: string | null; place: string | null }
  | {
      type: "entry";
      id: string;
      entryKind: EntryKind;
      title: string;
      date: string;
      time: string | null;
      endTime: string | null;
      place: string | null;
      note: string | null;
      audience: EntryAudience;
      mine: boolean;
      /** The planned training day this entry stands in for. */
      plannedOn: string | null;
    }
  | { type: "planned"; date: string; period: string | null }
  | { type: "decision"; id: string; date: string; text: string };

export type CalendarEvent = {
  key: string;
  kind: CalendarEventKind;
  /** Short, fits a narrow column: "AIK (H)", "Träning", "Styrelsemöte". */
  title: string;
  /** Longer text for hover and screen readers. */
  detail: string;
  /** "18:30" when known. */
  time: string | null;
  /** Under /klubb/[clubId]/, or null when the member has no page for it. */
  path: string | null;
  /** Planned from the training schedule rather than recorded. */
  planned?: boolean;
  /** A cancelled training, shown struck through. */
  cancelled?: boolean;
  /** Where it is, shown in Kalender. */
  place?: string | null;
  /** What Kalender lets the member change. */
  edit?: CalendarEdit;
};

export type CalendarDay = {
  date: string;
  /** ISO weekday, 1 = Monday. */
  weekday: number;
  isToday: boolean;
  isPast: boolean;
  events: CalendarEvent[];
};

/** What the member's role works with; from the menu. */
export type CalendarShow = {
  matches: boolean;
  training: boolean;
  board: boolean;
  /** Fastställ truppen, for those who work with the squad. */
  squad: boolean;
  /** Links to Säsong only when the member has the page. */
  seasonPage: boolean;
};

export type CalendarInput = {
  today: string;
  show: CalendarShow;
  /** The dates to build; Hem's strip by default, a month's weeks in Kalender. */
  dates?: readonly string[];
  matches?: readonly {
    id: string;
    playedOn: string | null;
    opponent: string;
    venue: "home" | "away" | null;
    goalsFor: number | null;
    goalsAgainst: number | null;
    kind?: MatchKind;
    startsAt?: string | null;
    place?: string | null;
    comment?: string | null;
    movedFrom?: string | null;
  }[];
  /** Kalender's own entries the member may read (the database decides). */
  entries?: readonly {
    id: string;
    kind: EntryKind;
    title: string;
    onDate: string;
    startsAt: string | null;
    endsAt: string | null;
    place: string | null;
    note: string | null;
    audience: EntryAudience;
    mine: boolean;
    plannedOn: string | null;
    cancelled: boolean;
  }[];
  /** Recorded sessions (Träning › Närvaro). */
  sessions?: readonly { id: string; heldOn: string; kind: "training" | "gym" }[];
  season?: Pick<SeasonCalendar, "dates" | "periods" | "confirmDays"> | null;
  meetings?: readonly { id: string; title: string; heldOn: string; startsAt: string | null; place: string | null }[];
  /** The year wheel's own items: only those with a day land on a date. */
  wheelItems?: readonly { id: string; title: string; month: number; day: number | null; kind: "board" | "finance" }[];
  decisions?: readonly { id: string; text: string; dueOn: string | null; status: string }[];
};

export const WEEKDAY_SHORT = ["", "Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"] as const;

export function isoWeekday(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** The dates in the strip, oldest first. */
export function calendarDates(today: string, before = DAYS_BEFORE, after = DAYS_AFTER): string[] {
  return Array.from({ length: before + 1 + after }, (_, i) => addDays(today, i - before));
}

const ORDER: Record<CalendarEventKind, number> = { match: 0, meeting: 1, season: 2, training: 3, board: 4, own: 5 };

function shorten(text: string, max = 40): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function buildCalendar(input: CalendarInput): CalendarDay[] {
  const { today, show } = input;
  const dates = input.dates ? [...input.dates] : calendarDates(today);
  const first = dates[0];
  const last = dates[dates.length - 1];
  const inWindow = (d: string | null | undefined): d is string => Boolean(d) && d! >= first && d! <= last;
  const byDate = new Map<string, CalendarEvent[]>(dates.map((d) => [d, []]));
  const add = (date: string, event: CalendarEvent) => byDate.get(date)?.push(event);

  if (show.matches) {
    for (const m of input.matches ?? []) {
      if (!inWindow(m.playedOn)) continue;
      const where = m.venue === "home" ? "H" : m.venue === "away" ? "B" : null;
      const played = m.goalsFor !== null && m.goalsAgainst !== null;
      const result = played ? ` ${m.goalsFor}–${m.goalsAgainst}` : "";
      const kind = m.kind ?? "league";
      const time = m.startsAt ? m.startsAt.slice(0, 5) : null;
      const friendly = kind === "friendly" ? `${MATCH_KIND_LABELS.friendly}: ` : kind === "cup" ? "Cup: " : "";
      add(m.playedOn, {
        key: `match-${m.id}`,
        kind: "match",
        title: `${m.opponent}${where ? ` (${where})` : ""}${result}`,
        detail: `${friendly}${m.venue === "home" ? "Hemma mot" : m.venue === "away" ? "Borta mot" : "Match mot"} ${m.opponent}${played ? `, ${m.goalsFor}–${m.goalsAgainst}` : ""}${m.movedFrom ? ` (flyttad från ${m.movedFrom})` : ""}`,
        time,
        path: `matcher/${m.id}`,
        place: m.place ?? null,
        edit: {
          type: "match",
          id: m.id,
          date: m.playedOn,
          time,
          place: m.place ?? null,
          note: m.comment ?? null,
          matchKind: kind,
          opponent: m.opponent,
          venue: m.venue,
          movedFrom: m.movedFrom ?? null,
          played,
        },
      });
    }
  }

  if (show.training) {
    const recorded = new Set<string>();
    for (const s of input.sessions ?? []) {
      if (!inWindow(s.heldOn)) continue;
      recorded.add(s.heldOn);
      const gym = s.kind === "gym";
      add(s.heldOn, {
        key: `session-${s.id}`,
        kind: "training",
        title: gym ? "Gym" : "Träning",
        detail: gym ? "Gympass, närvaro inlagd" : "Träning, närvaro inlagd",
        time: null,
        path: `fys/narvaro?pass=${s.id}`,
      });
    }
    // Training added or changed in Kalender. One that stands in for a planned day hides that day's planned training.
    const replaced = new Set<string>();
    for (const e of input.entries ?? []) {
      if (e.kind !== "training") continue;
      if (e.plannedOn) replaced.add(e.plannedOn);
      if (!inWindow(e.onDate) || recorded.has(e.onDate)) continue;
      add(e.onDate, entryEvent(e));
    }
    // Coming training from the schedule (Säsong › Träningsdagar), not on match days.
    const periods = input.season?.periods ?? [];
    const preseason = input.season ? dateOf(input.season, "preseason_start") : null;
    for (const date of dates) {
      if (date < today || recorded.has(date) || replaced.has(date)) continue;
      if (preseason?.exact && date < preseason.date) continue;
      const matchDay = (byDate.get(date) ?? []).some((e) => e.kind === "match");
      if (matchDay) continue;
      const period = periodForMonth(periods, monthOf(date));
      if (!period?.weekdays.includes(isoWeekday(date))) continue;
      add(date, {
        key: `plan-${date}`,
        kind: "training",
        title: "Träning",
        detail: `Träning enligt schemat${period.name ? ` (${period.name.toLowerCase()})` : ""}`,
        time: null,
        path: "fys",
        planned: true,
        edit: { type: "planned", date, period: period.name ?? null },
      });
    }
  }

  // The season's key dates are for everyone; only those with a known day land on a date.
  if (input.season) {
    for (const d of input.season.dates) {
      if (!d.exact || !inWindow(d.date)) continue;
      add(d.date, {
        key: `season-${d.kind}-${d.date}`,
        kind: "season",
        title: d.kind === "cup_match" && d.note ? shorten(d.note, 24) : DATE_LABELS[d.kind],
        detail: d.note ? `${DATE_LABELS[d.kind]}: ${d.note}` : DATE_LABELS[d.kind],
        time: null,
        path: show.seasonPage ? "sasong" : null,
      });
    }
    const league = dateOf(input.season, "league_start");
    const confirm = league?.exact ? addDays(league.date, -input.season.confirmDays) : null;
    if (show.squad && inWindow(confirm)) {
      add(confirm, {
        key: "season-confirm",
        kind: "season",
        title: "Fastställ truppen",
        detail: "Sista dag att fastställa truppen inför seriestarten",
        time: null,
        path: "faststall",
      });
    }
  }

  if (show.board) {
    for (const m of input.meetings ?? []) {
      if (!inWindow(m.heldOn)) continue;
      add(m.heldOn, {
        key: `meeting-${m.id}`,
        kind: "meeting",
        title: m.title,
        detail: [m.title, m.startsAt, m.place].filter(Boolean).join(", "),
        time: m.startsAt,
        path: `styrelse/moten/${m.id}`,
        place: m.place,
        edit: { type: "meeting", id: m.id, date: m.heldOn, time: m.startsAt, place: m.place },
      });
    }
    for (const item of input.wheelItems ?? []) {
      if (item.day === null) continue;
      for (const date of dates) {
        if (Number(date.slice(5, 7)) !== item.month || Number(date.slice(8, 10)) !== item.day) continue;
        add(date, {
          key: `wheel-${item.id}-${date}`,
          kind: "board",
          title: item.title,
          detail: `Årshjulet: ${item.title}`,
          time: null,
          path: "styrelse/arshjul",
        });
      }
    }
    for (const d of input.decisions ?? []) {
      if (d.status === "done" || !inWindow(d.dueOn)) continue;
      add(d.dueOn, {
        key: `decision-${d.id}`,
        kind: "board",
        title: shorten(d.text, 30),
        detail: `Beslut ska vara klart: ${d.text}`,
        time: null,
        path: "styrelse/beslut",
        edit: { type: "decision", id: d.id, date: d.dueOn, text: d.text },
      });
    }
  }

  // Reminders, notes and other own entries: shown to whoever may read them, whatever the role.
  for (const e of input.entries ?? []) {
    if (e.kind === "training" || !inWindow(e.onDate)) continue;
    add(e.onDate, entryEvent(e));
  }

  return dates.map((date) => ({
    date,
    weekday: isoWeekday(date),
    isToday: date === today,
    isPast: date < today,
    events: (byDate.get(date) ?? []).sort(
      (a, b) => ORDER[a.kind] - ORDER[b.kind] || (a.time ?? "99").localeCompare(b.time ?? "99") || a.title.localeCompare(b.title, "sv"),
    ),
  }));
}

type Entry = NonNullable<CalendarInput["entries"]>[number];

function entryEvent(e: Entry): CalendarEvent {
  const time = e.startsAt ? e.startsAt.slice(0, 5) : null;
  const endTime = e.endsAt ? e.endsAt.slice(0, 5) : null;
  const training = e.kind === "training";
  const label = ENTRY_KIND_LABELS[e.kind];
  const title = e.cancelled ? `Inställd: ${e.title}` : e.title;
  return {
    key: `entry-${e.id}`,
    kind: training ? "training" : e.kind === "other" && e.audience === "board" ? "board" : "own",
    title,
    detail: [e.title === label ? label : `${label}: ${e.title}`, e.cancelled ? "inställd" : null, time && (endTime ? `${time}–${endTime}` : time), e.place, e.note]
      .filter(Boolean)
      .join(", "),
    time,
    path: null,
    place: e.place,
    cancelled: e.cancelled,
    edit: {
      type: "entry",
      id: e.id,
      entryKind: e.kind,
      title: e.title,
      date: e.onDate,
      time,
      endTime,
      place: e.place,
      note: e.note,
      audience: e.audience,
      mine: e.mine,
      plannedOn: e.plannedOn,
    },
  };
}
