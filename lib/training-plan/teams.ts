// Places the players who came on the part's dots (TJ, 2026-12-26: the system
// should understand who goes where, so the coach doesn't have to). Goalkeepers
// go to the goalkeeper dots, a dot that asks for a line (försvar, mittfält,
// anfall) gets a player from that line, and the rest are spread so each side
// gets a fair mix of lines. "Blanda" places them again in a new order.

import { isPerson, type Item, type Line, type Part } from "./model";

export type PlanPlayer = {
  id: string;
  name: string;
  shirtNumber: string | null;
  line: Line | null;
};

/** "Kalle Andersson" → "Kalle A". Two players with the same first name stay apart by the initial. */
export function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return parts[0] ?? "";
  return `${parts[0]} ${parts.at(-1)!.charAt(0)}`;
}

/** The line a squad player's position group belongs to. */
export function lineOfGroup(group: string | null): Line | null {
  if (group === "GK") return "gk";
  if (group === "CB" || group === "FB") return "def";
  if (group === "CM") return "mid";
  if (group === "W" || group === "ST") return "att";
  return null;
}

/** The line a shirt number on a dot stands for (1 målvakt, 2–5 backar, 6/8/10 mittfält, 7/9/11 anfall). */
export function lineOfLabel(label: string | undefined): Line | undefined {
  if (!label) return undefined;
  if (label === "MV" || label === "1") return "gk";
  const n = Number(label);
  if ([2, 3, 4, 5].includes(n)) return "def";
  if ([6, 8, 10].includes(n)) return "mid";
  if ([7, 9, 11].includes(n)) return "att";
  return undefined;
}

/** A small seeded random, so "Blanda" gives a new order each press but tests are stable. */
function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export type Placing = {
  part: Part;
  /** Players who came but have no dot (e.g. 16 came, the exercise has 14 dots). */
  over: PlanPlayer[];
  /** Dots left without a player. */
  missing: number;
};

const lineOfDot = (item: Item): Line | undefined =>
  item.kind === "keeper" ? "gk" : (item.line ?? lineOfLabel(item.label));
/** The side a dot plays for: own exercise and colour. */
const sideOf = (exerciseId: string, item: Item) => `${exerciseId}:${item.kind}`;

export function placePlayers(
  part: Part,
  present: PlanPlayer[],
  seed = 1,
): Placing {
  const rnd = random(seed);
  const pool = shuffle(present, rnd);
  const take = (match: (p: PlanPlayer) => boolean): PlanPlayer | undefined => {
    const i = pool.findIndex(match);
    return i === -1 ? undefined : pool.splice(i, 1)[0];
  };
  const placed = new Map<string, PlanPlayer>();
  const dots = part.exercises.flatMap((ex) =>
    ex.items.filter(isPerson).map((item) => ({ ex: ex.id, item })),
  );

  // 1. Goalkeeper dots take goalkeepers; with none left, anyone.
  for (const d of dots) {
    if (lineOfDot(d.item) !== "gk") continue;
    const p = take((p) => p.line === "gk");
    if (p) placed.set(d.item.id, p);
  }
  // Outfield dots never take a goalkeeper while others are left.
  const outfield = (match: (p: PlanPlayer) => boolean) =>
    take((p) => p.line !== "gk" && match(p)) ?? take(match);

  // 2. Dots that ask for a line.
  for (const d of dots) {
    const line = lineOfDot(d.item);
    if (placed.has(d.item.id) || !line || line === "gk") continue;
    const p = outfield((p) => p.line === line);
    if (p) placed.set(d.item.id, p);
  }

  // 3. The rest, side by side in turn, each taking the line it has the fewest of.
  const open = dots.filter(
    (d) => !placed.has(d.item.id) && lineOfDot(d.item) !== "gk",
  );
  const sides = new Map<string, typeof open>();
  for (const d of open)
    sides.set(sideOf(d.ex, d.item), [
      ...(sides.get(sideOf(d.ex, d.item)) ?? []),
      d,
    ]);
  const counts = new Map<string, Record<string, number>>();
  for (const d of dots) {
    const p = placed.get(d.item.id);
    if (!p) continue;
    const c = counts.get(sideOf(d.ex, d.item)) ?? {};
    c[p.line ?? "-"] = (c[p.line ?? "-"] ?? 0) + 1;
    counts.set(sideOf(d.ex, d.item), c);
  }
  const queues = [...sides.entries()];
  let progress = true;
  while (progress && pool.length) {
    progress = false;
    for (const [side, queue] of queues) {
      const d = queue.shift();
      if (!d) continue;
      const c = counts.get(side) ?? {};
      const order: (Line | "-")[] = (["def", "mid", "att", "-"] as const)
        .slice()
        .sort((a, b) => (c[a] ?? 0) - (c[b] ?? 0));
      let p: PlanPlayer | undefined;
      for (const line of order) {
        p = outfield((x) => (x.line ?? "-") === line);
        if (p) break;
      }
      p ??= take(() => true);
      if (!p) break;
      placed.set(d.item.id, p);
      c[p.line ?? "-"] = (c[p.line ?? "-"] ?? 0) + 1;
      counts.set(side, c);
      progress = true;
    }
  }
  // Goalkeeper dots still empty take anyone left.
  for (const d of dots) {
    if (placed.has(d.item.id)) continue;
    const p = take(() => true);
    if (p) placed.set(d.item.id, p);
  }

  const next: Part = {
    ...part,
    exercises: part.exercises.map((ex) => ({
      ...ex,
      items: ex.items.map((item) => {
        if (!isPerson(item)) return item;
        const p = placed.get(item.id);
        const rest = { ...item };
        delete rest.playerId;
        return p ? { ...rest, playerId: p.id } : rest;
      }),
    })),
  };
  return { part: next, over: pool, missing: dots.length - placed.size };
}

/** Takes the players off the dots again. */
export function clearPlayers(part: Part): Part {
  return {
    ...part,
    exercises: part.exercises.map((ex) => ({
      ...ex,
      items: ex.items.map((item) => {
        const rest = { ...item };
        delete rest.playerId;
        return rest;
      }),
    })),
  };
}

/** The dots in a part that stand for people, counted per colour. */
export function personCount(part: Pick<Part, "exercises">): number {
  return part.exercises.reduce(
    (sum, ex) => sum + ex.items.filter(isPerson).length,
    0,
  );
}
