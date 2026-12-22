// Opponent scouting: the live report a scout keeps from the stand, and the
// ready-made buttons. Shared by the phone (live page) and the server (report
// page, actions). Mirrors supabase/migrations/20261224000000_opponent_scouting.sql.

export const EVENT_KINDS = ["team", "player", "sub", "goal_for", "goal_against", "note", "phase"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export type ButtonKind = "team" | "player";

export type ScoutButton = {
  /** Built-in buttons have a fixed key; the club's own are "own:<id>". */
  tag: string;
  label: string;
  kind: ButtonKind;
  group: ButtonGroup;
};

export type ButtonGroup = "attack" | "defence" | "player" | "own";

export const GROUP_LABELS: Record<ButtonGroup, string> = {
  attack: "Med boll",
  defence: "Utan boll",
  player: "Spelare",
  own: "Egna",
};

/** Ready-made buttons about the whole team. Short, so they fit a thumb. */
export const TEAM_BUTTONS: ScoutButton[] = [
  { tag: "long_balls", label: "Långbollar", kind: "team", group: "attack" },
  { tag: "short_passing", label: "Kort passningsspel", kind: "team", group: "attack" },
  { tag: "build_from_keeper", label: "Bygger från målvakten", kind: "team", group: "attack" },
  { tag: "wide_play", label: "Spel via kanterna", kind: "team", group: "attack" },
  { tag: "central_play", label: "Spel centralt", kind: "team", group: "attack" },
  { tag: "fast_counter", label: "Snabba omställningar", kind: "team", group: "attack" },
  { tag: "crosses", label: "Många inlägg", kind: "team", group: "attack" },
  { tag: "dangerous_set_pieces", label: "Farliga på fasta", kind: "team", group: "attack" },
  { tag: "high_press", label: "Hög press", kind: "team", group: "defence" },
  { tag: "low_block", label: "Lågt block", kind: "team", group: "defence" },
  { tag: "high_line", label: "Hög backlinje", kind: "team", group: "defence" },
  { tag: "slow_back", label: "Långsamma hem", kind: "team", group: "defence" },
  { tag: "weak_in_air", label: "Svaga i luften", kind: "team", group: "defence" },
  { tag: "weak_set_pieces", label: "Svaga på fasta", kind: "team", group: "defence" },
];

/** Ready-made buttons about one shirt number. */
export const PLAYER_BUTTONS: ScoutButton[] = [
  { tag: "key_player", label: "Nyckelspelare", kind: "player", group: "player" },
  { tag: "fast", label: "Snabb", kind: "player", group: "player" },
  { tag: "runs_wide", label: "Springer på kanten", kind: "player", group: "player" },
  { tag: "runs_behind", label: "Djupledslöpningar", kind: "player", group: "player" },
  { tag: "technical", label: "Teknisk", kind: "player", group: "player" },
  { tag: "dribbles", label: "Dribblar gärna", kind: "player", group: "player" },
  { tag: "strong_in_air", label: "Stark i luften", kind: "player", group: "player" },
  { tag: "physical", label: "Fysiskt stark", kind: "player", group: "player" },
  { tag: "good_shot", label: "Bra skott", kind: "player", group: "player" },
  { tag: "set_piece_taker", label: "Slår fasta", kind: "player", group: "player" },
  { tag: "playmaker", label: "Styr spelet", kind: "player", group: "player" },
  { tag: "weak_defending", label: "Svag defensivt", kind: "player", group: "player" },
  { tag: "easy_to_press", label: "Lätt att pressa", kind: "player", group: "player" },
  { tag: "one_footed", label: "Enfotad", kind: "player", group: "player" },
];

export const KEY_PLAYER_TAG = "key_player";

// ---------------------------------------------------------------------------
// Phases: how they play for a stretch of the match. One tap sets the state
// from this minute until the scout taps something else in the same row.
// ---------------------------------------------------------------------------

export const PHASE_CATEGORIES = ["tempo", "buildup", "defending", "formation"] as const;
export type PhaseCategory = (typeof PHASE_CATEGORIES)[number];

export const PHASE_LABELS: Record<PhaseCategory, string> = {
  tempo: "Tempo",
  buildup: "Uppspel",
  defending: "Försvar",
  formation: "Formation",
};

/** Choices per row. Formation also takes any other shape typed by the scout. */
export const PHASE_OPTIONS: Record<PhaseCategory, { value: string; label: string }[]> = {
  tempo: [
    { value: "low", label: "Lågt" },
    { value: "medium", label: "Medel" },
    { value: "high", label: "Högt" },
  ],
  buildup: [
    { value: "from_back", label: "Från backlinjen" },
    { value: "mixed", label: "Blandat" },
    { value: "direct", label: "Långt direkt" },
  ],
  defending: [
    { value: "high_press", label: "Hög press" },
    { value: "mid_block", label: "Mittblock" },
    { value: "low_block", label: "Lågt block" },
  ],
  formation: ["4-4-2", "4-3-3", "4-2-3-1", "4-5-1", "3-5-2", "5-3-2", "3-4-3"].map((f) => ({ value: f, label: f })),
};

export function phaseTag(category: PhaseCategory, value: string): string {
  return `${category}:${value}`;
}

export function phaseCategory(tag: string | null): PhaseCategory | null {
  const category = tag?.split(":")[0];
  return (PHASE_CATEGORIES as readonly string[]).includes(category ?? "") ? (category as PhaseCategory) : null;
}

/** "4-3-3" or "1-2-3-4-1": a formation the scout types in. */
export function isFormation(value: string): boolean {
  return /^\d(-\d){1,4}$/.test(value.trim());
}

/** The club's own buttons as button rows. */
export function ownButtons(rows: { id: string; kind: ButtonKind; label: string }[]): ScoutButton[] {
  return rows.map((r) => ({ tag: `own:${r.id}`, label: r.label, kind: r.kind, group: "own" as const }));
}

export function isEventKind(value: unknown): value is EventKind {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

/** One tap in the stand. */
export type ScoutEvent = {
  id: string;
  half: number;
  /** Seconds since the half started. */
  second: number;
  kind: EventKind;
  tag: string | null;
  label: string | null;
  shirt: number | null;
  shirtIn: number | null;
  note: string | null;
};

export type ReportHead = {
  id: string;
  opponent: string;
  against: string | null;
  playedOn: string;
  matchId: string | null;
  halfMinutes: number;
  status: "live" | "done";
  formation: string | null;
  summary: string | null;
};

// ---------------------------------------------------------------------------
// The match clock
// ---------------------------------------------------------------------------

/**
 * The clock lives on the phone. It counts from wall-clock time, so it keeps
 * going while the screen is locked or the page reloads.
 * half 0 = not started; running = the half's clock is ticking.
 */
export type Clock = {
  half: number;
  running: boolean;
  /** Epoch ms when the clock last started; null when stopped. */
  startedAt: number | null;
  /** Seconds already counted in this half before startedAt. */
  offset: number;
};

export const NEW_CLOCK: Clock = { half: 0, running: false, startedAt: null, offset: 0 };

/** Seconds into the current half. */
export function clockSeconds(clock: Clock, now: number): number {
  if (clock.half === 0) return 0;
  const running = clock.running && clock.startedAt !== null ? Math.max(0, Math.floor((now - clock.startedAt) / 1000)) : 0;
  return clock.offset + running;
}

/** Start the next half (or the first). */
export function startNextHalf(clock: Clock, now: number): Clock {
  return { half: Math.min(clock.half + 1, 4), running: true, startedAt: now, offset: 0 };
}

/**
 * Start late, from a match minute typed in: 15 starts the first half at 15:00,
 * 60 starts the second half at 60:00 (with 45-minute halves).
 */
export function startFromMinute(now: number, minute: number, halfMinutes: number): Clock {
  const m = Math.max(0, Math.floor(minute));
  if (m < halfMinutes) return { half: 1, running: true, startedAt: now, offset: m * 60 };
  if (m < 2 * halfMinutes) return { half: 2, running: true, startedAt: now, offset: (m - halfMinutes) * 60 };
  const extra = m - 2 * halfMinutes;
  return extra < 15
    ? { half: 3, running: true, startedAt: now, offset: extra * 60 }
    : { half: 4, running: true, startedAt: now, offset: Math.min(extra - 15, 15) * 60 };
}

export function pauseClock(clock: Clock, now: number): Clock {
  if (!clock.running) return clock;
  return { ...clock, running: false, startedAt: null, offset: clockSeconds(clock, now) };
}

/** Continue the same half after a pause by mistake. */
export function resumeClock(clock: Clock, now: number): Clock {
  if (clock.running || clock.half === 0) return clock;
  return { ...clock, running: true, startedAt: now };
}

/** Change the running time, e.g. when the scout started the clock late. */
export function adjustClock(clock: Clock, now: number, deltaSeconds: number): Clock {
  const current = clockSeconds(clock, now);
  const next = Math.max(0, current + deltaSeconds);
  return clock.running ? { ...clock, startedAt: now, offset: next } : { ...clock, offset: next };
}

/** Length of one half in seconds: extra time halves are 15 minutes. */
export function halfLength(half: number, halfMinutes: number): number {
  return (half >= 3 ? 15 : halfMinutes) * 60;
}

/** Match seconds at the start of a half (45:00 for the second half). */
export function halfStart(half: number, halfMinutes: number): number {
  if (half <= 1) return 0;
  if (half === 2) return halfMinutes * 60;
  return 2 * halfMinutes * 60 + (half - 3) * 15 * 60;
}

/** The clock as shown on the phone: "23:14", or "45:00 +2:10" in added time. */
export function clockLabel(half: number, second: number, halfMinutes: number): string {
  const length = halfLength(half, halfMinutes);
  const start = halfStart(half, halfMinutes);
  const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  if (half > 0 && second >= length) return `${mmss(start + length)} +${mmss(second - length)}`;
  return mmss(start + second);
}

/** The match minute as football writes it: 23', 45+2', 90+1'. */
export function minuteLabel(half: number, second: number, halfMinutes: number): string {
  const length = halfLength(half, halfMinutes);
  const start = halfStart(half, halfMinutes) / 60;
  if (second >= length) return `${start + length / 60}+${Math.floor((second - length) / 60) + 1}'`;
  return `${start + Math.floor(second / 60) + 1}'`;
}

/** For sorting and for "when in the match": minutes since kick-off, added time counted to the half's end. */
export function matchMinute(half: number, second: number, halfMinutes: number): number {
  const length = halfLength(half, halfMinutes);
  return halfStart(half, halfMinutes) / 60 + Math.min(second, length - 1) / 60;
}

export const HALF_LABELS: Record<number, string> = {
  0: "Inte startad",
  1: "1:a halvlek",
  2: "2:a halvlek",
  3: "Förlängning 1",
  4: "Förlängning 2",
};

export function sortEvents<T extends Pick<ScoutEvent, "half" | "second">>(events: T[]): T[] {
  return [...events].sort((a, b) => a.half - b.half || a.second - b.second);
}

/** Shirt numbers already used in the report, most noted first. */
export function seenShirts(events: Pick<ScoutEvent, "shirt" | "shirtIn">[]): number[] {
  const count = new Map<number, number>();
  for (const e of events) {
    for (const n of [e.shirt, e.shirtIn]) if (n !== null) count.set(n, (count.get(n) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([n]) => n);
}

/** One line about a tap, e.g. "#7 Springer på kanten" or "Byte: 7 ut, 17 in". */
export function eventText(e: ScoutEvent, head: Pick<ReportHead, "opponent" | "against">): string {
  const n = (s: number | null) => (s === null ? "?" : String(s));
  switch (e.kind) {
    case "team":
      return e.label ?? "";
    case "player":
      return `#${n(e.shirt)} ${e.tag === KEY_PLAYER_TAG ? "★ " : ""}${e.label ?? ""}`;
    case "sub":
      return `Byte: ${n(e.shirt)} ut, ${n(e.shirtIn)} in`;
    case "goal_for":
      return `Mål ${head.opponent}${e.shirt !== null ? ` (#${e.shirt})` : ""}`;
    case "goal_against":
      return `Mål ${head.against ?? "motståndaren"}`;
    case "note":
      return `${e.shirt !== null ? `#${e.shirt}: ` : ""}${e.note ?? ""}`;
    case "phase": {
      const category = phaseCategory(e.tag);
      return `${category ? PHASE_LABELS[category] : ""}: ${e.label ?? ""}`;
    }
  }
}
