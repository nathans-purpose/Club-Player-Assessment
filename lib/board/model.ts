// Styrelse: the board's meetings, decisions, year wheel and finances. Pure
// functions that turn stored rows into what the pages show; the database
// decides who may read what (supabase/migrations/20270103000000_board.sql).

import type { MeetingKind } from "./templates";
import { addDays, DATE_LABELS, dateOf, type DateKind, type SeasonCalendar } from "@/lib/season/calendar";

export type DecisionStatus = "not_started" | "in_progress" | "done";
export const DECISION_STATUSES: readonly DecisionStatus[] = ["not_started", "in_progress", "done"];
export const STATUS_LABELS: Record<DecisionStatus | "late" | "dropped", string> = {
  not_started: "Ej påbörjat",
  in_progress: "Pågår",
  done: "Klart",
  late: "Försenat",
  dropped: "Lades ner",
};

export type DecisionLink = "goals" | "club_line" | "recruitment" | "finance";
export const LINK_LABELS: Record<DecisionLink, string> = {
  goals: "Identitet, Mål",
  club_line: "Identitet, Klubbens linje",
  recruitment: "Säsong, rekrytering",
  finance: "Ekonomi",
};
/** Where a link leads, under /klubb/[clubId]/. */
export const LINK_PATHS: Record<DecisionLink, string> = {
  goals: "spelide/mal",
  club_line: "spelide/klubbens-linje",
  recruitment: "sasong",
  finance: "ekonomi",
};

export function isDecisionStatus(v: unknown): v is DecisionStatus {
  return typeof v === "string" && (DECISION_STATUSES as readonly string[]).includes(v);
}
export function isDecisionLink(v: unknown): v is DecisionLink {
  return typeof v === "string" && v in LINK_LABELS;
}

export type Meeting = {
  id: string;
  title: string;
  heldOn: string;
  startsAt: string | null;
  place: string | null;
  attendees: string | null;
  absent: string | null;
  adjusters: string | null;
  minutesDone: boolean;
  kind: MeetingKind;
  chair: string | null;
  secretary: string | null;
  /** How the minutes are written: point by point, or as one free text (freeNotes). */
  minutesMode: "points" | "free";
  freeNotes: string | null;
  /** Minutes before the start that the reminder pops up; null for none. */
  remindMinutes: number | null;
  /** The club's staff roles that get the reminder. */
  remindRoleIds: string[];
};

export type AgendaItem = {
  id: string;
  meetingId: string;
  position: number;
  title: string;
  notes: string | null;
  /** Help for whoever writes the minutes, from the template. Never printed. */
  guide: string | null;
  boardOnly: boolean;
};

export type Decision = {
  id: string;
  meetingId: string | null;
  agendaItemId: string | null;
  text: string;
  ownerId: string | null;
  dueOn: string | null;
  status: DecisionStatus;
  doneOn: string | null;
  linkedTo: DecisionLink | null;
  boardOnly: boolean;
  createdAt: string;
  /** The board year it belongs to now (lib/board/year.ts). */
  year: number;
  /** The year it was first taken in, when it has followed into later years. */
  carriedFrom: number | null;
  /** Dropped at a year's review; it then stays in its old year. */
  dropped: boolean;
};

/** Not done and not dropped. */
export function isOpen(d: Pick<Decision, "status"> & { dropped?: boolean }): boolean {
  return d.status !== "done" && !d.dropped;
}

/** A decision past its date and not done. */
export function isLate(d: Pick<Decision, "status" | "dueOn"> & { dropped?: boolean }, today: string): boolean {
  return isOpen(d) && d.dueOn !== null && d.dueOn < today;
}

/** What a decision's status pill says: dropped and late win over the stored status. */
export function shownStatus(d: Pick<Decision, "status" | "dueOn"> & { dropped?: boolean }, today: string): DecisionStatus | "late" | "dropped" {
  return d.dropped ? "dropped" : isLate(d, today) ? "late" : d.status;
}

export type DecisionFilter = "open" | "mine" | "late" | "done";
export const FILTERS: readonly DecisionFilter[] = ["open", "mine", "late", "done"];
export const FILTER_LABELS: Record<DecisionFilter, string> = { open: "Öppna", mine: "Mina", late: "Försenade", done: "Klara" };

export function filterDecisions(decisions: readonly Decision[], filter: DecisionFilter, userId: string, today: string): Decision[] {
  const keep = decisions.filter((d) => {
    switch (filter) {
      case "open":
        return isOpen(d);
      case "mine":
        return isOpen(d) && d.ownerId === userId;
      case "late":
        return isLate(d, today);
      case "done":
        return d.status === "done";
    }
  });
  // Open ones by date (no date last), done ones newest first.
  return filter === "done"
    ? keep.sort((a, b) => (b.doneOn ?? "").localeCompare(a.doneOn ?? ""))
    : keep.sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || a.createdAt.localeCompare(b.createdAt));
}

export type DecisionCounts = Record<DecisionFilter, number> & {
  notStarted: number;
  inProgress: number;
  /** Done this calendar year. */
  doneThisYear: number;
};

export function decisionCounts(decisions: readonly Decision[], userId: string, today: string): DecisionCounts {
  const year = today.slice(0, 4);
  const open = decisions.filter(isOpen);
  const late = open.filter((d) => isLate(d, today));
  return {
    open: open.length,
    mine: open.filter((d) => d.ownerId === userId).length,
    late: late.length,
    done: decisions.filter((d) => d.status === "done").length,
    // Late ones are counted once, as late.
    notStarted: open.filter((d) => d.status === "not_started" && !isLate(d, today)).length,
    inProgress: open.filter((d) => d.status === "in_progress" && !isLate(d, today)).length,
    doneThisYear: decisions.filter((d) => d.status === "done" && (d.doneOn ?? "").startsWith(year)).length,
  };
}

// ---------------------------------------------------------------------------
// Meetings
// ---------------------------------------------------------------------------

export function splitMeetings(meetings: readonly Meeting[], today: string) {
  const upcoming = meetings.filter((m) => m.heldOn >= today).sort((a, b) => a.heldOn.localeCompare(b.heldOn));
  const past = meetings.filter((m) => m.heldOn < today).sort((a, b) => b.heldOn.localeCompare(a.heldOn));
  return { upcoming, past };
}

/** "Anna Lind, Johan Berg" → ["Anna Lind", "Johan Berg"]. */
export function names(list: string | null): string[] {
  return (list ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
export const MONTHS_SHORT = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** "2026-12-10" → "10 dec"; with the year when it isn't this year's. */
export function shortDate(iso: string, today?: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const base = `${d} ${MONTHS_SHORT[m - 1]}`;
  return today && today.slice(0, 4) !== iso.slice(0, 4) ? `${base} ${y}` : base;
}

/** "2026-12-10" → "10 december 2026". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function monthName(month: number): string {
  return MONTHS[month - 1];
}

/** Whole days from today to a date; negative in the past. */
export function daysUntil(iso: string, today: string): number {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export function daysLabel(days: number): string {
  if (days === 0) return "idag";
  if (days === 1) return "imorgon";
  if (days > 0) return `om ${days} dagar`;
  return days === -1 ? "igår" : `för ${-days} dagar sedan`;
}

// ---------------------------------------------------------------------------
// Årshjul
// ---------------------------------------------------------------------------

export type CalendarKind = "board" | "finance" | "season";
export const CALENDAR_KIND_LABELS: Record<CalendarKind, string> = {
  board: "Styrelsen",
  finance: "Ekonomi och bidrag",
  season: "Från Säsong",
};

/** One colour per kind of year-wheel entry, the same on Årshjul and on Hem. */
export const CALENDAR_KIND_COLORS: Record<CalendarKind, string> = {
  board: "var(--primary)",
  finance: "var(--scale-mid)",
  season: "#2f8f88",
};

/** The season's dates the year wheel shows: pre-season, league start and end, and when the squad is confirmed. */
export function seasonWheelDates(calendar: SeasonCalendar | null): { key: string; title: string; date: string; exact: boolean }[] {
  if (!calendar) return [];
  const out: { key: string; title: string; date: string; exact: boolean }[] = [];
  for (const kind of ["preseason_start", "league_start", "league_end"] as DateKind[]) {
    const d = dateOf(calendar, kind);
    if (d) out.push({ key: kind, title: DATE_LABELS[kind], date: d.date, exact: d.exact });
  }
  const league = dateOf(calendar, "league_start");
  if (league) out.push({ key: "confirm", title: "Fastställ truppen", date: addDays(league.date, -calendar.confirmDays), exact: league.exact });
  return out;
}

export type CalendarItem = { id: string; title: string; month: number; day: number | null; kind: "board" | "finance"; note: string | null };

export type WheelEntry = {
  key: string;
  title: string;
  /** The next time it happens, from today. */
  date: string;
  /** False when only the month is known. */
  exact: boolean;
  kind: CalendarKind;
  note: string | null;
  /** A stored year-wheel item the board may change. */
  itemId?: string;
};

function nextOccurrence(month: number, day: number | null, today: string): string {
  const year = Number(today.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, "0");
  const last = (y: number) => new Date(Date.UTC(y, month, 0)).getUTCDate();
  const at = (y: number) => `${y}-${pad(month)}-${pad(Math.min(day ?? last(y), last(y)))}`;
  // A month-only item stays "this year" until the month is over.
  return at(year) >= today ? at(year) : at(year + 1);
}

/**
 * Everything on the year wheel for the coming twelve months: the board's own
 * recurring items, its meetings and decisions' dates, and the season's dates.
 */
export function wheelEntries(
  {
    items,
    meetings,
    seasonDates,
  }: {
    items: readonly CalendarItem[];
    meetings: readonly Pick<Meeting, "id" | "title" | "heldOn">[];
    seasonDates: readonly { key: string; title: string; date: string; exact: boolean }[];
  },
  today: string,
): WheelEntry[] {
  const yearAhead = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const inWindow = (d: string) => d >= today && d < yearAhead;
  const entries: WheelEntry[] = [
    ...items.map((i) => ({
      key: `item-${i.id}`,
      title: i.title,
      date: nextOccurrence(i.month, i.day, today),
      exact: i.day !== null,
      kind: i.kind,
      note: i.note,
      itemId: i.id,
    })),
    ...meetings
      .filter((m) => inWindow(m.heldOn))
      .map((m) => ({ key: `meeting-${m.id}`, title: m.title, date: m.heldOn, exact: true, kind: "board" as const, note: null })),
    ...seasonDates
      .filter((s) => inWindow(s.date) || (!s.exact && s.date.slice(0, 7) === today.slice(0, 7)))
      .map((s) => ({ key: `season-${s.key}`, title: s.title, date: s.date, exact: s.exact, kind: "season" as const, note: null })),
  ];
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "sv"));
}

/**
 * One whole board year as it was: the year's own wheel items on their dates
 * in that year, and its meetings. For looking back at an earlier year.
 */
export function yearEntries(
  items: readonly CalendarItem[],
  meetings: readonly Pick<Meeting, "id" | "title" | "heldOn">[],
  range: { from: string; to: string },
): WheelEntry[] {
  const startMonth = Number(range.from.slice(5, 7));
  const year = Number(range.from.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, "0");
  const entries: WheelEntry[] = [
    ...items.map((i) => {
      const y = i.month >= startMonth ? year : year + 1;
      const last = new Date(Date.UTC(y, i.month, 0)).getUTCDate();
      return {
        key: `item-${i.id}`,
        title: i.title,
        date: `${y}-${pad(i.month)}-${pad(Math.min(i.day ?? last, last))}`,
        exact: i.day !== null,
        kind: i.kind,
        note: i.note,
        itemId: i.id,
      };
    }),
    ...meetings
      .filter((m) => m.heldOn >= range.from && m.heldOn <= range.to)
      .map((m) => ({ key: `meeting-${m.id}`, title: m.title, date: m.heldOn, exact: true, kind: "board" as const, note: null })),
  ];
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "sv"));
}

/** A starting year wheel for a Swedish sports club. Every row can be changed or removed. */
export const CALENDAR_TEMPLATE: readonly Omit<CalendarItem, "id">[] = [
  { title: "Budget för året klar", month: 1, day: 31, kind: "finance", note: null },
  { title: "Bokslut och verksamhetsberättelse", month: 2, day: 15, kind: "finance", note: null },
  { title: "LOK-stöd, ansökan för hösten", month: 2, day: 15, kind: "finance", note: "Görs i Idrottsarenan" },
  { title: "Kallelse och handlingar till årsmötet", month: 2, day: null, kind: "board", note: null },
  { title: "Årsmöte", month: 3, day: null, kind: "board", note: null },
  { title: "Kommunens föreningsbidrag", month: 3, day: null, kind: "finance", note: "Datum skiljer mellan kommuner" },
  { title: "LOK-stöd, ansökan för våren", month: 8, day: 25, kind: "finance", note: "Görs i Idrottsarenan" },
  { title: "Budgetarbetet för nästa år börjar", month: 9, day: null, kind: "finance", note: null },
  { title: "Sponsoravtal inför nästa år", month: 10, day: null, kind: "board", note: null },
  { title: "Valberedningen börjar sitt arbete", month: 11, day: null, kind: "board", note: null },
];

// ---------------------------------------------------------------------------
// Ekonomi
// ---------------------------------------------------------------------------

export type BudgetKind = "income" | "expense";
export type BudgetLine = {
  id: string;
  kind: BudgetKind;
  name: string;
  budget: number;
  /** The outcome: what was typed in by hand plus the entries; null when neither exists. */
  actual: number | null;
  /** The part typed in by hand in "Fyll i budget och utfall". */
  manual: number | null;
  /** How many entries the row has during the year. */
  entryCount: number;
  position: number;
};

/** One payment in or out during the year, on a budget row (board_finance_entries). */
export type FinanceEntry = {
  id: string;
  lineId: string;
  date: string;
  amount: number;
  description: string;
  receiptType: string | null;
  createdBy: string | null;
  /** The sponsor a payment in came from, if any. */
  sponsorId?: string | null;
  /** A payment of a recurring plan, and which one (0 is the first). */
  planId?: string | null;
  planIndex?: number | null;
};

/** A row's outcome: the hand-typed figure plus its entries (null when it has neither). */
export function lineActual(manual: number | null, entries: readonly Pick<FinanceEntry, "amount">[]): number | null {
  if (manual === null && entries.length === 0) return null;
  return (manual ?? 0) + entries.reduce((s, e) => s + e.amount, 0);
}

/**
 * How far the outcome runs when nobody has said: with entries this year, up to
 * this month; a past year with entries runs to December.
 */
export function impliedThrough(year: number, today: string, hasEntries: boolean, startMonth = 1): number | null {
  if (!hasEntries) return null;
  const m = Number(today.slice(5, 7));
  const thisYear = Number(today.slice(0, 4)) - (m >= startMonth ? 0 : 1);
  if (year < thisYear) return startMonth === 1 ? 12 : startMonth - 1;
  if (year > thisYear) return null;
  return m;
}

/**
 * How far through the year the actual figures run: 11 = to the end of
 * November, which is 11/12 of a calendar year but 5/12 of one starting in July.
 */
export function expectedShare(actualThrough: number | null, startMonth = 1): number | null {
  return actualThrough ? (((actualThrough - startMonth + 12) % 12) + 1) / 12 : null;
}

export type LineTone = "good" | "behind" | "bad";

/**
 * Income is fine at or above where it should be by now, a little behind is a
 * warning, far behind is red. Costs are red only over the year's budget.
 */
export function lineTone(line: Pick<BudgetLine, "kind" | "budget" | "actual">, expected: number | null): LineTone | null {
  if (line.actual === null || line.budget <= 0) return null;
  const share = line.actual / line.budget;
  if (line.kind === "expense") return share > 1 ? "bad" : "good";
  const target = expected ?? 1;
  if (share >= target) return "good";
  return share >= target * 0.8 ? "behind" : "bad";
}

export function budgetTotals(lines: readonly BudgetLine[]) {
  const sum = (kind: BudgetKind, field: "budget" | "actual") =>
    lines.filter((l) => l.kind === kind).reduce((s, l) => s + (l[field] ?? 0), 0);
  const incomeBudget = sum("income", "budget");
  const expenseBudget = sum("expense", "budget");
  const income = sum("income", "actual");
  const expense = sum("expense", "actual");
  return {
    incomeBudget,
    expenseBudget,
    income,
    expense,
    resultBudget: incomeBudget - expenseBudget,
    result: income - expense,
    hasActual: lines.some((l) => l.actual !== null),
  };
}

/**
 * Colours for the parts of the income and cost bars on Hem (TJ, 2026-12-24):
 * shades of the club's colour, darkest first, so the parts can be told apart
 * without a rainbow. The rest ("Övrigt") is grey.
 */
export const FINANCE_PART_COLORS = ["var(--part-1)", "var(--part-2)", "var(--part-3)", "var(--part-4)", "var(--part-5)"] as const;
export const FINANCE_OTHER_COLOR = "color-mix(in srgb, var(--muted) 45%, var(--surface))";

export type FinancePart = {
  key: string;
  name: string;
  color: string;
  actual: number;
  budget: number;
  /** Share of everything that has come in (or gone out) so far, 0–1. */
  ofTotal: number;
  /** The rows behind "Övrigt". */
  rows: { name: string; actual: number; budget: number }[];
};

/**
 * One bar's parts: each row's actual amount, in the order the rows have on
 * Ekonomi. The five rows with the largest budget get a colour of their own
 * (so a colour stays with its row all year); the rest are put together as
 * "Övrigt". Rows with nothing in yet are left out.
 */
export function financeParts(lines: readonly BudgetLine[], kind: BudgetKind, otherLabel = "Övrigt"): FinancePart[] {
  const rows = lines.filter((l) => l.kind === kind).sort((a, b) => a.position - b.position);
  const total = rows.reduce((s, l) => s + (l.actual ?? 0), 0);
  const own = new Set(
    [...rows]
      .sort((a, b) => b.budget - a.budget || a.position - b.position)
      .slice(0, rows.length > FINANCE_PART_COLORS.length ? FINANCE_PART_COLORS.length : rows.length)
      .map((l) => l.id),
  );
  const parts: FinancePart[] = [];
  let colour = 0;
  for (const l of rows) {
    if (!own.has(l.id)) continue;
    const c = FINANCE_PART_COLORS[colour++];
    if (!l.actual) continue;
    parts.push({ key: l.id, name: l.name, color: c, actual: l.actual, budget: l.budget, ofTotal: total > 0 ? l.actual / total : 0, rows: [] });
  }
  const rest = rows.filter((l) => !own.has(l.id));
  const restActual = rest.reduce((s, l) => s + (l.actual ?? 0), 0);
  if (restActual > 0) {
    parts.push({
      key: "other",
      name: otherLabel,
      color: FINANCE_OTHER_COLOR,
      actual: restActual,
      budget: rest.reduce((s, l) => s + l.budget, 0),
      ofTotal: restActual / total,
      rows: rest.filter((l) => l.actual).map((l) => ({ name: l.name, actual: l.actual!, budget: l.budget })),
    });
  }
  return parts;
}

/** The rows furthest from plan, by kronor against where they should be by now. */
export function biggestDeviations(lines: readonly BudgetLine[], expected: number | null, count = 3) {
  const share = expected ?? 1;
  return lines
    .filter((l) => l.actual !== null && l.budget > 0)
    .map((l) => {
      const diff = l.actual! - Math.round(l.budget * (l.kind === "expense" ? Math.min(1, share) : share));
      // For income more is better; for costs less is.
      const good = l.kind === "income" ? diff >= 0 : l.actual! <= l.budget;
      // Costs only count once they pass the whole budget.
      const size = l.kind === "expense" ? Math.max(0, l.actual! - l.budget) : Math.abs(diff);
      return { id: l.id, name: l.name, kind: l.kind, diff: l.kind === "expense" ? l.actual! - l.budget : diff, good, size };
    })
    .filter((d) => d.size > 0)
    .sort((a, b) => b.size - a.size)
    .slice(0, count);
}

/** Starting rows for an amateur club's budget. */
export const BUDGET_TEMPLATE: readonly { kind: BudgetKind; name: string }[] = [
  { kind: "income", name: "Medlemsavgifter" },
  { kind: "income", name: "Träningsavgifter" },
  { kind: "income", name: "Sponsorer" },
  { kind: "income", name: "LOK-stöd och bidrag" },
  { kind: "income", name: "Kiosk och lotter" },
  { kind: "income", name: "Cuper och arrangemang" },
  { kind: "expense", name: "Planhyra" },
  { kind: "expense", name: "Domare och serieavgifter" },
  { kind: "expense", name: "Material och matchställ" },
  { kind: "expense", name: "Ersättningar till ledare" },
  { kind: "expense", name: "Resor" },
  { kind: "expense", name: "Utbildning" },
  { kind: "expense", name: "Administration" },
];

/** "165400" → "165 400 kr", with a sign when asked. */
export function kronor(n: number, { sign = false } = {}): string {
  const abs = Math.abs(Math.round(n)).toLocaleString("sv-SE").replace(/\u00a0/g, "\u202f");
  const prefix = n < 0 ? "−" : sign && n > 0 ? "+" : "";
  return `${prefix}${abs} kr`;
}

/** Choices for the reminder before a meeting, in minutes (null = none). */
export const REMINDER_CHOICES: readonly { minutes: number | null; label: string }[] = [
  { minutes: null, label: "Ingen påminnelse" },
  { minutes: 5, label: "5 minuter före" },
  { minutes: 15, label: "15 minuter före" },
  { minutes: 30, label: "30 minuter före" },
  { minutes: 60, label: "1 timme före" },
  { minutes: 120, label: "2 timmar före" },
  { minutes: 1440, label: "1 dag före" },
];

/**
 * When a meeting's reminder shows and stops showing, in the viewer's local
 * time: from the chosen minutes before the start until two hours after it.
 * Null when it has no start time or no reminder.
 */
export function reminderWindow(heldOn: string, startsAt: string | null, remindMinutes: number | null): { from: Date; to: Date; start: Date } | null {
  if (!startsAt || remindMinutes === null) return null;
  const [y, mo, d] = heldOn.split("-").map(Number);
  const [h, mi] = startsAt.split(":").map(Number);
  const start = new Date(y, mo - 1, d, h, mi);
  if (Number.isNaN(start.getTime())) return null;
  return { start, from: new Date(start.getTime() - remindMinutes * 60_000), to: new Date(start.getTime() + 120 * 60_000) };
}
