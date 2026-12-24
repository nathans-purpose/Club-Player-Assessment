// Formations for Taktik. Eleven-a-side comes from the playing idea (Identitet),
// so a tactic starts from the same shape and roles. Amateur and youth teams
// often play nine, seven or five a side, so those formats are added here; their
// slots reuse the same keys and position groups, so roles and the requirement
// profile work the same way.

import { FORMATIONS as ELEVEN, isFormation, type Slot } from "@/lib/playing-idea/formations";

export type Format = 11 | 9 | 7 | 5;
export const FORMATS: Format[] = [11, 9, 7, 5];

// Coordinates are percent of the pitch, attacking upward (like lib/positions.ts).
const s = (key: string, group: Slot["group"], label: string, x: number, y: number): Slot => ({ key, group, label, x, y });
const GK = s("gk", "GK", "Målvakt", 50, 91);

const SMALL: Record<string, readonly Slot[]> = {
  "9:3-3-2": [
    GK,
    s("lcb", "CB", "Vänster mittback", 26, 74),
    s("ccb", "CB", "Mittback", 50, 77),
    s("rcb", "CB", "Höger mittback", 74, 74),
    s("lm", "W", "Vänstermittfältare", 16, 47),
    s("cm", "CM", "Central mittfältare", 50, 50),
    s("rm", "W", "Högermittfältare", 84, 47),
    s("lst", "ST", "Vänster anfallare", 38, 18),
    s("rst", "ST", "Höger anfallare", 62, 18),
  ],
  "9:3-2-3": [
    GK,
    s("lcb", "CB", "Vänster mittback", 26, 74),
    s("ccb", "CB", "Mittback", 50, 77),
    s("rcb", "CB", "Höger mittback", 74, 74),
    s("lcm", "CM", "Vänster central mittfältare", 37, 52),
    s("rcm", "CM", "Höger central mittfältare", 63, 52),
    s("lw", "W", "Vänsterytter", 17, 24),
    s("st", "ST", "Anfallare", 50, 15),
    s("rw", "W", "Högerytter", 83, 24),
  ],
  "9:4-3-1": [
    GK,
    s("lb", "FB", "Vänsterback", 14, 70),
    s("lcb", "CB", "Vänster mittback", 37, 76),
    s("rcb", "CB", "Höger mittback", 63, 76),
    s("rb", "FB", "Högerback", 86, 70),
    s("lcm", "CM", "Vänster central mittfältare", 28, 47),
    s("cm", "CM", "Central mittfältare", 50, 52),
    s("rcm", "CM", "Höger central mittfältare", 72, 47),
    s("st", "ST", "Anfallare", 50, 16),
  ],
  "7:2-3-1": [
    GK,
    s("lcb", "CB", "Vänster mittback", 32, 73),
    s("rcb", "CB", "Höger mittback", 68, 73),
    s("lm", "W", "Vänstermittfältare", 15, 46),
    s("cm", "CM", "Central mittfältare", 50, 50),
    s("rm", "W", "Högermittfältare", 85, 46),
    s("st", "ST", "Anfallare", 50, 17),
  ],
  "7:3-2-1": [
    GK,
    s("lcb", "CB", "Vänster mittback", 24, 72),
    s("ccb", "CB", "Mittback", 50, 76),
    s("rcb", "CB", "Höger mittback", 76, 72),
    s("lcm", "CM", "Vänster central mittfältare", 35, 47),
    s("rcm", "CM", "Höger central mittfältare", 65, 47),
    s("st", "ST", "Anfallare", 50, 17),
  ],
  "7:2-1-2-1": [
    GK,
    s("lcb", "CB", "Vänster mittback", 32, 74),
    s("rcb", "CB", "Höger mittback", 68, 74),
    s("dm", "CM", "Defensiv mittfältare", 50, 57),
    s("lw", "W", "Vänsterytter", 20, 37),
    s("rw", "W", "Högerytter", 80, 37),
    s("st", "ST", "Anfallare", 50, 16),
  ],
  "5:1-2-1": [
    GK,
    s("ccb", "CB", "Mittback", 50, 72),
    s("lm", "W", "Vänstermittfältare", 20, 47),
    s("rm", "W", "Högermittfältare", 80, 47),
    s("st", "ST", "Anfallare", 50, 18),
  ],
  "5:2-2": [
    GK,
    s("lcb", "CB", "Vänster mittback", 32, 70),
    s("rcb", "CB", "Höger mittback", 68, 70),
    s("lst", "ST", "Vänster anfallare", 32, 28),
    s("rst", "ST", "Höger anfallare", 68, 28),
  ],
};

export const TACTIC_FORMATIONS: Record<string, readonly Slot[]> = { ...ELEVEN, ...SMALL };
export const TACTIC_FORMATION_IDS = Object.keys(TACTIC_FORMATIONS);

export function isTacticFormation(value: unknown): value is string {
  return typeof value === "string" && Object.hasOwn(TACTIC_FORMATIONS, value);
}

/** 11 for the playing idea's formations, else the prefix ("7:2-3-1" → 7). */
export function formatOf(formation: string): Format {
  if (isFormation(formation)) return 11;
  const n = Number(formation.split(":")[0]);
  return n === 9 || n === 7 || n === 5 ? n : 11;
}

/** "7:2-3-1" → "2-3-1". */
export function formationLabel(formation: string): string {
  return formation.includes(":") ? formation.split(":")[1]! : formation;
}

export function formationsOf(format: Format): string[] {
  return TACTIC_FORMATION_IDS.filter((f) => formatOf(f) === format);
}

export function slotsOf(formation: string): readonly Slot[] {
  return TACTIC_FORMATIONS[formation] ?? ELEVEN["4-4-2"];
}

/**
 * Pairs the slots of one formation with those of another: the same key first,
 * then the nearest free slot. Used when the formation changes (players keep
 * their place as well as possible) and to show the shape without the ball.
 * Slots left over on either side stay unpaired.
 */
export function matchSlots(from: readonly Slot[], to: readonly Slot[]): Map<string, string> {
  const pairs = new Map<string, string>();
  const freeTo = new Set(to.map((t) => t.key));
  for (const f of from) {
    if (freeTo.has(f.key)) {
      pairs.set(f.key, f.key);
      freeTo.delete(f.key);
    }
  }
  const candidates: { from: string; to: string; d: number }[] = [];
  for (const f of from) {
    if (pairs.has(f.key)) continue;
    for (const t of to) {
      if (!freeTo.has(t.key)) continue;
      // Same position group is a strong preference, so a winger stays wide.
      const penalty = f.group === t.group ? 0 : 400;
      candidates.push({ from: f.key, to: t.key, d: (f.x - t.x) ** 2 + (f.y - t.y) ** 2 + penalty });
    }
  }
  candidates.sort((a, b) => a.d - b.d);
  for (const c of candidates) {
    if (pairs.has(c.from) || !freeTo.has(c.to)) continue;
    pairs.set(c.from, c.to);
    freeTo.delete(c.to);
  }
  return pairs;
}

// ---------------------------------------------------------------------------
// Positions moved by hand
// ---------------------------------------------------------------------------

/**
 * Every kind of position, once, where it usually stands. A position the coach
 * drags somewhere else takes the name of the nearest kind here, so a left
 * midfielder pushed up becomes a left winger.
 */
export const POSITION_KINDS: readonly Slot[] = (() => {
  const seen = new Map<string, Slot>();
  for (const slots of Object.values(ELEVEN)) for (const slot of slots) if (!seen.has(slot.key)) seen.set(slot.key, slot);
  return [...seen.values()];
})();

export function positionKind(key: string | undefined): Slot | undefined {
  return key ? POSITION_KINDS.find((k) => k.key === key) : undefined;
}

/** The kind of position nearest a point. The keeper stays a keeper, and nobody else becomes one. */
export function nearestKind(point: { x: number; y: number }, keeper: boolean): string {
  if (keeper) return "gk";
  let best = "cm";
  let bestD = Infinity;
  for (const k of POSITION_KINDS) {
    if (k.group === "GK") continue;
    const d = (k.x - point.x) ** 2 + (k.y - point.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = k.key;
    }
  }
  return best;
}
