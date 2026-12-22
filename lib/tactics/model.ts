// A tactic: a formation with and without the ball, a role per position, who
// starts and who sits on the bench, and drawn situations on a tactics board
// (runs, passes and zones, step by step). Starts from the playing idea, so the
// coach does not answer the same questions twice.

import { findTacticalRole, DEFAULT_ROLE, TACTICAL_ROLES, type Slot, type TacticalRole } from "@/lib/playing-idea/formations";
import { fitScore } from "@/lib/playing-idea/fit";
import type { AttributeKey } from "@/lib/playing-idea/attributes";
import type { PositionCode, PositionLevel } from "@/lib/positions";
import { formatOf, isTacticFormation, matchSlots, slotsOf, type Format } from "./formations";

export const MENTALITIES = ["cautious", "balanced", "attacking"] as const;
export type Mentality = (typeof MENTALITIES)[number];
export const MENTALITY_LABELS: Record<Mentality, string> = {
  cautious: "Försiktig",
  balanced: "Balanserad",
  attacking: "Offensiv",
};

export const BENCH_SIZE: Record<Format, number> = { 11: 7, 9: 5, 7: 5, 5: 3 };
export const MAX_BENCH = 9;

// ---------------------------------------------------------------------------
// The tactics board
// ---------------------------------------------------------------------------

export const SHAPE_KINDS = ["run", "pass", "dribble", "zone"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];
export const SHAPE_LABELS: Record<ShapeKind, string> = {
  run: "Löpning",
  pass: "Passning",
  dribble: "Dribbling",
  zone: "Yta",
};

/** Board coordinates: percent of a lying pitch, x 0–100 toward the opponent's goal, y 0–100 from the top touchline. */
export type Point = { x: number; y: number };
export type Shape = { id: string; kind: ShapeKind; from: Point; to: Point };
export type BoardNote = { id: string; at: Point; text: string };
export type Step = {
  id: string;
  title: string;
  /** Token id → position. Ours are "h:<slot>", opponents "a:<n>", the ball "ball". */
  tokens: Record<string, Point>;
  shapes: Shape[];
  notes: BoardNote[];
};
export type Situation = {
  id: string;
  name: string;
  /** Where our players start: the shape with or without the ball. */
  phase: "in" | "out";
  showOpponents: boolean;
  opponentFormation: string;
  steps: Step[];
};

export const MAX_SITUATIONS = 20;
export const MAX_STEPS = 12;
export const MAX_SHAPES = 40;
export const MAX_NOTES = 10;

export type Tactic = {
  id: string;
  name: string;
  formationIn: string;
  formationOut: string;
  mentality: Mentality;
  /** Slot key of the formation with the ball → player id. */
  lineup: Record<string, string>;
  /** Slot key → tactical role key, where it differs from the playing idea. */
  roles: Record<string, string>;
  bench: string[];
  situations: Situation[];
  notes: string;
};

export function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// ---------------------------------------------------------------------------
// Pitch geometry
// ---------------------------------------------------------------------------

/** A slot on the lying board: attack to the right, the left flank at the top. */
export function boardPoint(slot: Pick<Slot, "x" | "y">): Point {
  return { x: 100 - slot.y, y: slot.x };
}

/** The opponents' slot, mirrored and pushed back a little so their forwards stand outside our box. */
export function opponentPoint(slot: Pick<Slot, "x" | "y">): Point {
  return { x: 100 - (100 - slot.y) * 0.8, y: 100 - slot.x };
}

/** Starting positions for a situation: our eleven from the chosen phase, the opponents and the ball. */
export function startTokens(tactic: Pick<Tactic, "formationIn" | "formationOut">, phase: "in" | "out", opponentFormation: string): Record<string, Point> {
  const tokens: Record<string, Point> = {};
  const inSlots = slotsOf(tactic.formationIn);
  if (phase === "in") {
    for (const slot of inSlots) tokens[`h:${slot.key}`] = boardPoint(slot);
  } else {
    const outSlots = slotsOf(tactic.formationOut);
    const pairs = matchSlots(inSlots, outSlots);
    for (const slot of inSlots) {
      const target = outSlots.find((o) => o.key === pairs.get(slot.key)) ?? slot;
      tokens[`h:${slot.key}`] = boardPoint(target);
    }
  }
  slotsOf(opponentFormation).forEach((slot, i) => {
    tokens[`a:${i}`] = opponentPoint(slot);
  });
  tokens.ball = phase === "in" ? { x: 14, y: 50 } : { x: 62, y: 50 };
  return tokens;
}

export function newSituation(tactic: Pick<Tactic, "formationIn" | "formationOut">, name: string, phase: "in" | "out" = "in"): Situation {
  const opponentFormation = formatOf(tactic.formationIn) === 11 ? "4-4-2" : tactic.formationIn;
  return {
    id: uid(),
    name,
    phase,
    showOpponents: false,
    opponentFormation,
    steps: [{ id: uid(), title: "", tokens: startTokens(tactic, phase, opponentFormation), shapes: [], notes: [] }],
  };
}

// ---------------------------------------------------------------------------
// Formation changes
// ---------------------------------------------------------------------------

/** Keeps players (and roles that still fit) when the formation with the ball changes. */
export function changeFormation(tactic: Tactic, formationIn: string): Tactic {
  if (!isTacticFormation(formationIn) || formationIn === tactic.formationIn) return tactic;
  const from = slotsOf(tactic.formationIn);
  const to = slotsOf(formationIn);
  const pairs = matchSlots(from, to);
  const lineup: Record<string, string> = {};
  const roles: Record<string, string> = {};
  const benched: string[] = [];
  for (const slot of from) {
    const player = tactic.lineup[slot.key];
    const target = pairs.get(slot.key);
    if (target) {
      if (player) lineup[target] = player;
      const role = tactic.roles[slot.key];
      const group = to.find((t) => t.key === target)!.group;
      if (role && findTacticalRole(group, role)) roles[target] = role;
    } else if (player) {
      benched.push(player);
    }
  }
  // A smaller format: players without a place go first on the bench.
  const bench = [...benched, ...tactic.bench].slice(0, MAX_BENCH);
  // Switching format also moves the shape without the ball to that format.
  const formationOut = formatOf(tactic.formationOut) === formatOf(formationIn) ? tactic.formationOut : formationIn;
  return { ...tactic, formationIn, formationOut, lineup, roles, bench };
}

/** Where each starting player stands without the ball: slot key with the ball → slot without. */
export function outOfPossession(tactic: Pick<Tactic, "formationIn" | "formationOut">): Map<string, Slot> {
  const inSlots = slotsOf(tactic.formationIn);
  const outSlots = slotsOf(tactic.formationOut);
  const pairs = matchSlots(inSlots, outSlots);
  const result = new Map<string, Slot>();
  for (const slot of inSlots) result.set(slot.key, outSlots.find((o) => o.key === pairs.get(slot.key)) ?? slot);
  return result;
}

// ---------------------------------------------------------------------------
// Roles and how well a player suits a place
// ---------------------------------------------------------------------------

/** The role of a slot: the tactic's own choice, else the playing idea's, else the default for the group. */
export function slotRole(slot: Slot, tactic: Pick<Tactic, "roles">, ideaRoles: Record<string, string>): TacticalRole {
  return (
    findTacticalRole(slot.group, tactic.roles[slot.key]) ??
    findTacticalRole(slot.group, ideaRoles[slot.key]) ??
    findTacticalRole(slot.group, DEFAULT_ROLE[slot.group]) ??
    TACTICAL_ROLES[slot.group][0]!
  );
}

/** The marked position (Spelarkortet) closest to a slot. */
export const SLOT_POSITION: Record<string, PositionCode> = {
  gk: "MV",
  lb: "VB",
  lwb: "VB",
  rb: "HB",
  rwb: "HB",
  lcb: "VMB",
  rcb: "HMB",
  ccb: "VMB",
  dm: "DM",
  lcm: "CM",
  rcm: "CM",
  cm: "CM",
  am: "OM",
  lm: "VM",
  rm: "HM",
  lw: "VY",
  rw: "HY",
  st: "A",
  lst: "A",
  rst: "A",
};

export type TacticPlayer = {
  id: string;
  shirtNumber: string | null;
  fullName: string;
  /** Average of the leaders' total scores, 1–10. */
  total: number | null;
  positions: { code: PositionCode; level: PositionLevel }[];
  /** Average attribute scores from the requirement-profile card (Spelidé), when there are any. */
  attributes: Partial<Record<AttributeKey, number>>;
  availability: "available" | "limited" | "unavailable" | null;
  matches: number | null;
  goals: number | null;
};

/** How well a player fits a position: the level marked for the slot's position (or the other centre back for "ccb"). */
export function positionLevel(player: Pick<TacticPlayer, "positions">, slot: Pick<Slot, "key">): PositionLevel | null {
  const code = SLOT_POSITION[slot.key];
  const codes: PositionCode[] = slot.key === "ccb" ? ["VMB", "HMB"] : code ? [code] : [];
  let best: PositionLevel | null = null;
  for (const p of player.positions) if (codes.includes(p.code) && (best === null || p.level > best)) best = p.level;
  return best;
}

/** "Rollförmåga": the player's attribute scores weighed by what the role needs (1–10), when the player has scores on them. */
export function roleAbility(player: Pick<TacticPlayer, "attributes">, role: TacticalRole): number | null {
  const fit = fitScore(role.attributes, player.attributes);
  // One attribute is too thin to say anything about the role.
  return fit && fit.rated >= Math.min(2, fit.total) ? fit.score : null;
}

const LEVEL_BONUS: Record<PositionLevel, number> = { 3: 2, 2: 1, 1: 0 };

/**
 * Ranks players for a place in "Snabbval". Not shown anywhere: the role
 * ability (or else the total score) plus a bonus for a marked position, minus
 * a lot for a position the player isn't marked for. Unknown players land in
 * the middle.
 */
export function placeValue(player: TacticPlayer, slot: Slot, role: TacticalRole): number {
  const base = roleAbility(player, role) ?? player.total ?? 5;
  const level = positionLevel(player, slot);
  // A keeper is not put on the field, nor a field player in goal.
  const keeper = player.positions.some((p) => p.code === "MV" && p.level === 3);
  const position = level ? LEVEL_BONUS[level] : slot.group === "GK" || keeper ? -8 : -3;
  const availability = player.availability === "limited" ? -1.5 : 0;
  return base + position + availability;
}

/**
 * "Snabbval": fills the starting eleven and the bench from the squad, the best
 * match first, without players who can't play. Keeps nobody from before.
 */
export function autoPick(
  tactic: Tactic,
  players: readonly TacticPlayer[],
  ideaRoles: Record<string, string>,
): Pick<Tactic, "lineup" | "bench"> {
  const slots = slotsOf(tactic.formationIn);
  const pool = players.filter((p) => p.availability !== "unavailable");
  const pairs: { slot: Slot; player: TacticPlayer; value: number }[] = [];
  for (const slot of slots) {
    const role = slotRole(slot, tactic, ideaRoles);
    for (const player of pool) pairs.push({ slot, player, value: placeValue(player, slot, role) });
  }
  pairs.sort((a, b) => b.value - a.value || a.player.fullName.localeCompare(b.player.fullName, "sv"));
  const lineup: Record<string, string> = {};
  const used = new Set<string>();
  for (const { slot, player } of pairs) {
    if (lineup[slot.key] || used.has(player.id)) continue;
    lineup[slot.key] = player.id;
    used.add(player.id);
  }
  // The bench: a keeper first if there is one, then the best of the rest.
  const size = BENCH_SIZE[formatOf(tactic.formationIn)];
  const rest = pool.filter((p) => !used.has(p.id));
  const best = (p: TacticPlayer) => Math.max(...slots.map((s) => placeValue(p, s, slotRole(s, tactic, ideaRoles))));
  const keeper = rest
    .filter((p) => p.positions.some((pos) => pos.code === "MV"))
    .sort((a, b) => best(b) - best(a))[0];
  const others = rest.filter((p) => p !== keeper).sort((a, b) => best(b) - best(a));
  const bench = [...(keeper ? [keeper] : []), ...others].slice(0, size).map((p) => p.id);
  return { lineup, bench };
}

/** Moves a player to a place (a slot, a bench spot or out), swapping with whoever is there. */
export type Place = { kind: "slot"; key: string } | { kind: "bench"; index: number } | { kind: "out" };

export function placeOf(tactic: Pick<Tactic, "lineup" | "bench">, playerId: string): Place {
  const slot = Object.entries(tactic.lineup).find(([, id]) => id === playerId)?.[0];
  if (slot) return { kind: "slot", key: slot };
  const index = tactic.bench.indexOf(playerId);
  return index >= 0 ? { kind: "bench", index } : { kind: "out" };
}

export function movePlayer(tactic: Tactic, playerId: string, to: Place): Tactic {
  const from = placeOf(tactic, playerId);
  const lineup = { ...tactic.lineup };
  const bench = [...tactic.bench];
  const occupant = to.kind === "slot" ? lineup[to.key] : to.kind === "bench" ? bench[to.index] : undefined;
  if (occupant === playerId) return tactic;
  // Take the player away from where they were.
  if (from.kind === "slot") delete lineup[from.key];
  if (from.kind === "bench") bench[from.index] = "";
  // Put them in place; whoever was there takes the player's old place.
  if (to.kind === "slot") lineup[to.key] = playerId;
  if (to.kind === "bench") bench[to.index] = playerId;
  if (occupant) {
    if (from.kind === "slot") lineup[from.key] = occupant;
    else if (from.kind === "bench") bench[from.index] = occupant;
  }
  return { ...tactic, lineup, bench: compactBench(bench) };
}

function compactBench(bench: string[]): string[] {
  return bench.filter(Boolean).slice(0, MAX_BENCH);
}

/** Adds a player to the bench's first free spot (or not, when it is full). */
export function toBench(tactic: Tactic, playerId: string): Tactic {
  const size = MAX_BENCH;
  const from = placeOf(tactic, playerId);
  if (from.kind === "bench") return tactic;
  if (tactic.bench.length >= size) return tactic;
  const lineup = { ...tactic.lineup };
  if (from.kind === "slot") delete lineup[from.key];
  return { ...tactic, lineup, bench: [...tactic.bench, playerId] };
}

/** Takes away players who have left the squad, and places that no longer exist. */
export function cleanTactic(tactic: Tactic, playerIds: ReadonlySet<string>): Tactic {
  const slotKeys = new Set(slotsOf(tactic.formationIn).map((s) => s.key));
  const seen = new Set<string>();
  const lineup = Object.fromEntries(
    Object.entries(tactic.lineup).filter(([key, id]) => {
      const ok = slotKeys.has(key) && playerIds.has(id) && !seen.has(id);
      if (ok) seen.add(id);
      return ok;
    }),
  );
  const bench = tactic.bench.filter((id) => playerIds.has(id) && !seen.has(id) && (seen.add(id), true)).slice(0, MAX_BENCH);
  return { ...tactic, lineup, bench };
}

/** Average role ability of the starting eleven, for the "Passar laget" meter. Null without scores. */
export function lineupAbility(
  tactic: Tactic,
  players: ReadonlyMap<string, TacticPlayer>,
  ideaRoles: Record<string, string>,
): { average: number | null; filled: number; total: number } {
  const slots = slotsOf(tactic.formationIn);
  let sum = 0;
  let n = 0;
  let filled = 0;
  for (const slot of slots) {
    const player = players.get(tactic.lineup[slot.key] ?? "");
    if (!player) continue;
    filled += 1;
    const value = roleAbility(player, slotRole(slot, tactic, ideaRoles)) ?? player.total;
    if (value !== null) {
      sum += value;
      n += 1;
    }
  }
  return { average: n ? sum / n : null, filled, total: slots.length };
}
