// Träningsplan (TJ, 2026-12-26): a training session as a row of parts, each
// with its minutes and one or two exercises, and each exercise with its own
// area of the pitch. Everything is measured in metres on a 105 × 68 pitch
// lying down: x runs from our goal (0) to theirs (105), y from the left
// touchline (0) to the right (68). The phone shows the same pitch standing up.

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;

export const MAX_PARTS = 20;
export const MAX_EXERCISES = 2;
export const MAX_ITEMS = 60;
export const MAX_POINTS = 6;

export type Focus = "technique" | "tactics" | "physical";
export const FOCUSES: Focus[] = ["technique", "tactics", "physical"];
export const FOCUS_LABELS: Record<Focus, string> = {
  technique: "Teknik",
  tactics: "Taktik",
  physical: "Fys",
};
export const FOCUS_COLORS: Record<Focus, string> = {
  technique: "#5fae46",
  tactics: "#3f7fcf",
  physical: "#e46f4c",
};

export type Rect = { x0: number; y0: number; x1: number; y1: number };

/** The ready areas a coach picks from; "custom" is one drawn by hand. */
export type ZoneKey =
  "full" | "half" | "quarter" | "centre" | "wing" | "box" | "custom";
export const ZONE_KEYS: Exclude<ZoneKey, "custom">[] = [
  "full",
  "half",
  "quarter",
  "centre",
  "wing",
  "box",
];
export const ZONE_LABELS: Record<ZoneKey, string> = {
  full: "Hela",
  half: "Halva",
  quarter: "Fjärdedel",
  centre: "Mitten",
  wing: "Kant",
  box: "Straffområde",
  custom: "Egen yta",
};
export const ZONES: Record<Exclude<ZoneKey, "custom">, Rect> = {
  full: { x0: 0, y0: 0, x1: 105, y1: 68 },
  half: { x0: 52.5, y0: 0, x1: 105, y1: 68 },
  quarter: { x0: 52.5, y0: 0, x1: 105, y1: 34 },
  centre: { x0: 37.5, y0: 16, x1: 67.5, y1: 52 },
  wing: { x0: 52.5, y0: 0, x1: 105, y1: 20 },
  box: { x0: 88.5, y0: 13.85, x1: 105, y1: 54.15 },
};

/** Team (white), opponents (blue), neutral/jokers (yellow), goalkeeper (black). */
export type ItemKind =
  | "player"
  | "opponent"
  | "neutral"
  | "keeper"
  | "cone"
  | "goal"
  | "ball"
  | "run"
  | "pass";
export const ARROW_KINDS: ItemKind[] = ["run", "pass"];

/** A line of the team (lagdel). */
export type Line = "gk" | "def" | "mid" | "att";
export const LINES: Line[] = ["gk", "def", "mid", "att"];
export const LINE_LABELS: Record<Line, string> = {
  gk: "Målvakt",
  def: "Försvar",
  mid: "Mittfält",
  att: "Anfall",
};

/** Dots that stand for people. */
export const PERSON_KINDS: ItemKind[] = [
  "player",
  "opponent",
  "neutral",
  "keeper",
];
export const isPerson = (item: Pick<Item, "kind">) =>
  PERSON_KINDS.includes(item.kind);

export type Item = {
  id: string;
  kind: ItemKind;
  x: number;
  y: number;
  /** Arrows: where they end. */
  x2?: number;
  y2?: number;
  /** A number, a name or a short tag on a player, e.g. "9", "Kalle" or "MV". */
  label?: string;
  /** The squad player placed on this dot (TJ: names on the dots, placed for the coach). */
  playerId?: string;
  /** Which line of the team should stand here, for the automatic placing. */
  line?: Line;
  /** A portable goal: which way the goal mouth faces. */
  facing?: "left" | "right" | "up" | "down";
};

export type Exercise = {
  id: string;
  name: string;
  /** The library exercise it came from, if any. */
  libraryKey?: string;
  zone: ZoneKey;
  area: Rect;
  /** How many players it needs; null when not set. */
  players: number | null;
  material: string;
  /** Short points to think about, shown on the phone and in the PDF. */
  points: string[];
  items: Item[];
};

export type Part = {
  id: string;
  minutes: number;
  focus: Focus;
  exercises: Exercise[];
};

export type TrainingPlan = {
  id: string;
  heldOn: string;
  startsAt: string | null;
  title: string;
  expectedPlayers: number | null;
  /** Squad players who are not at this session; everyone else is there. */
  absent: string[];
  parts: Part[];
};

export function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 10) / 10;

export function normalize(r: Rect): Rect {
  return {
    x0: round(clamp(Math.min(r.x0, r.x1), 0, PITCH_LENGTH)),
    x1: round(clamp(Math.max(r.x0, r.x1), 0, PITCH_LENGTH)),
    y0: round(clamp(Math.min(r.y0, r.y1), 0, PITCH_WIDTH)),
    y1: round(clamp(Math.max(r.y0, r.y1), 0, PITCH_WIDTH)),
  };
}

export const width = (r: Rect) => r.x1 - r.x0;
export const height = (r: Rect) => r.y1 - r.y0;

export function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x0 < b.x1 - 0.01 &&
    b.x0 < a.x1 - 0.01 &&
    a.y0 < b.y1 - 0.01 &&
    b.y0 < a.y1 - 0.01
  );
}

export function union(rects: Rect[]): Rect {
  return rects.reduce(
    (u, r) => ({
      x0: Math.min(u.x0, r.x0),
      y0: Math.min(u.y0, r.y0),
      x1: Math.max(u.x1, r.x1),
      y1: Math.max(u.y1, r.y1),
    }),
    { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
  );
}

/** The same area on the other half (left ↔ right along the length). */
export function mirror(r: Rect): Rect {
  return {
    x0: PITCH_LENGTH - r.x1,
    x1: PITCH_LENGTH - r.x0,
    y0: r.y0,
    y1: r.y1,
  };
}

/** Moves a rect by dx, dy but keeps it on the pitch. */
export function shift(r: Rect, dx: number, dy: number): Rect {
  const ddx = clamp(dx, -r.x0, PITCH_LENGTH - r.x1);
  const ddy = clamp(dy, -r.y0, PITCH_WIDTH - r.y1);
  return { x0: r.x0 + ddx, x1: r.x1 + ddx, y0: r.y0 + ddy, y1: r.y1 + ddy };
}

/** "28 × 32 m", or the zone's name when it is half or the whole pitch. */
export function areaLabel(ex: Pick<Exercise, "zone" | "area">): string {
  if (ex.zone === "full") return "Hela planen";
  if (ex.zone === "half") return "Halva planen";
  return `${Math.round(width(ex.area))} × ${Math.round(height(ex.area))} m`;
}

/**
 * What the pitch shows for a part: zoomed in on the area in use, or the whole
 * pitch when the part uses most of it or two areas (TJ: zoom in where it is
 * used, zoom out when the area is bigger).
 */
export function viewOf(part: Pick<Part, "exercises">): Rect {
  const areas = part.exercises.map((e) => e.area);
  if (areas.length === 0) return ZONES.full;
  const u = union(areas);
  if (areas.length > 1 || width(u) > 70 || height(u) > 60) return ZONES.full;
  return u;
}

/** Whether the whole pitch is in view, so no small map is needed. */
export function isWholePitch(view: Rect): boolean {
  return width(view) >= PITCH_LENGTH - 0.5 && height(view) >= PITCH_WIDTH - 0.5;
}

/** Areas of the same part that run into each other. */
export function clashes(part: Pick<Part, "exercises">): boolean {
  const [a, b] = part.exercises;
  return Boolean(a && b && overlaps(a.area, b.area));
}

export type Timed<T> = T & { from: number; to: number };

/** Each part with its start and end minute in the session. */
export function timeline<T extends Pick<Part, "minutes">>(
  parts: T[],
): Timed<T>[] {
  let at = 0;
  return parts.map((p) => {
    const from = at;
    at += p.minutes;
    return { ...p, from, to: at };
  });
}

export function totalMinutes(parts: Pick<Part, "minutes">[]): number {
  return parts.reduce((sum, p) => sum + p.minutes, 0);
}

export function minutesByFocus(
  parts: Pick<Part, "minutes" | "focus">[],
): Record<Focus, number> {
  const out: Record<Focus, number> = { technique: 0, tactics: 0, physical: 0 };
  for (const p of parts) out[p.focus] += p.minutes;
  return out;
}

/** The part's heading: its exercises' names, or a placeholder. */
export function partName(part: Pick<Part, "exercises">): string {
  const names = part.exercises.map((e) => e.name.trim()).filter(Boolean);
  return names.length ? names.join(" + ") : "Ny del";
}

/** Players the part needs, when every exercise says. */
export function playersNeeded(part: Pick<Part, "exercises">): number | null {
  if (!part.exercises.length || part.exercises.some((e) => e.players === null))
    return null;
  return part.exercises.reduce((sum, e) => sum + (e.players ?? 0), 0);
}

export const pad = (n: number) => String(n).padStart(2, "0");

export function emptyExercise(
  zone: Exclude<ZoneKey, "custom"> = "half",
): Exercise {
  return {
    id: uid(),
    name: "",
    zone,
    area: { ...ZONES[zone] },
    players: null,
    material: "",
    points: [],
    items: [],
  };
}

export function emptyPart(): Part {
  return {
    id: uid(),
    minutes: 15,
    focus: "technique",
    exercises: [emptyExercise()],
  };
}

/** Moves the items inside an area along with it. */
export function moveExercise(ex: Exercise, to: Rect): Exercise {
  const dx = to.x0 - ex.area.x0;
  const dy = to.y0 - ex.area.y0;
  const sx = width(ex.area) ? width(to) / width(ex.area) : 1;
  const sy = height(ex.area) ? height(to) / height(ex.area) : 1;
  const same = Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001;
  const mapX = (x: number) => (same ? x + dx : to.x0 + (x - ex.area.x0) * sx);
  const mapY = (y: number) => (same ? y + dy : to.y0 + (y - ex.area.y0) * sy);
  return {
    ...ex,
    area: to,
    items: ex.items.map((it) => ({
      ...it,
      x: round(mapX(it.x)),
      y: round(mapY(it.y)),
      ...(it.x2 !== undefined && it.y2 !== undefined
        ? { x2: round(mapX(it.x2)), y2: round(mapY(it.y2)) }
        : {}),
    })),
  };
}

/**
 * Places a ready area for an exercise. When the part's other exercise is
 * already there, the area goes to the other half so the two don't clash.
 */
export function placeZone(
  part: Part,
  exerciseId: string,
  zone: Exclude<ZoneKey, "custom">,
): Part {
  let area: Rect = { ...ZONES[zone] };
  const other = part.exercises.find((e) => e.id !== exerciseId);
  if (other && overlaps(area, other.area)) {
    const flipped = mirror(area);
    if (!overlaps(flipped, other.area)) area = flipped;
  }
  return {
    ...part,
    exercises: part.exercises.map((e) =>
      e.id === exerciseId ? { ...moveExercise(e, area), zone } : e,
    ),
  };
}

/** A copy with new ids, e.g. to reuse last week's session. */
export function copyParts(parts: Part[]): Part[] {
  return parts.map((p) => ({
    ...p,
    id: uid(),
    exercises: p.exercises.map((e) => ({
      ...e,
      id: uid(),
      items: e.items.map((i) => ({ ...i, id: uid() })),
    })),
  }));
}

const dayFormat = new Intl.DateTimeFormat("sv-SE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "2027-01-12" → "Tis 12 jan". */
export function dayLabel(iso: string): string {
  const text = dayFormat
    .format(new Date(`${iso}T00:00:00Z`))
    .replace(/\./g, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Today in Swedish time, "2027-01-12". */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
  }).format(now);
}

/** The same weekday a week later. */
export function nextWeek(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

/** "Tis 12 jan · 18:30" */
export function whenLabel(
  plan: Pick<TrainingPlan, "heldOn" | "startsAt">,
): string {
  return plan.startsAt
    ? `${dayLabel(plan.heldOn)} · ${plan.startsAt}`
    : dayLabel(plan.heldOn);
}
