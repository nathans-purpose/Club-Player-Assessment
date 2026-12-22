// Match evaluations: how the opponent played, how the team followed its
// playing idea, and what that says over a season.

export const OPPONENT_SCALES = [
  { key: "oppLongShort", left: "Långa bollar", right: "Kort passningsspel" },
  { key: "oppPressBlock", left: "Hög press", right: "Lågt block" },
  { key: "oppTallShort", left: "Långa, fysiska", right: "Korta, snabba" },
  { key: "oppDirectPatient", left: "Direkt spel", right: "Tålmodigt spel" },
] as const;
export type OpponentKey = (typeof OPPONENT_SCALES)[number]["key"];
export type Opponent = Record<OpponentKey, number | null>;

export const ASPECTS = ["build_up", "in_possession", "out_of_possession", "transitions", "set_pieces"] as const;
export type Aspect = (typeof ASPECTS)[number];
export const ASPECT_LABELS: Record<Aspect, string> = {
  build_up: "Uppspel",
  in_possession: "Spel med boll",
  out_of_possession: "Press och spel utan boll",
  transitions: "Omställningar",
  set_pieces: "Fasta situationer",
};

export function isAspect(value: unknown): value is Aspect {
  return typeof value === "string" && (ASPECTS as readonly string[]).includes(value);
}

/** Kinds of opponent, read from how they played one match. */
export const OPPONENT_TYPES = ["long_ball", "short_passing", "high_press", "low_block", "tall", "short"] as const;
export type OpponentType = (typeof OPPONENT_TYPES)[number];
export const OPPONENT_TYPE_LABELS: Record<OpponentType, string> = {
  long_ball: "Långbollslag",
  short_passing: "Kortpassningslag",
  high_press: "Högt pressande",
  low_block: "Lågt block",
  tall: "Långa lag",
  short: "Korta lag",
};

export function opponentTypes(o: Opponent): OpponentType[] {
  const types: OpponentType[] = [];
  const low = (v: number | null) => v !== null && v <= 2;
  const high = (v: number | null) => v !== null && v >= 4;
  if (low(o.oppLongShort)) types.push("long_ball");
  if (high(o.oppLongShort)) types.push("short_passing");
  if (low(o.oppPressBlock)) types.push("high_press");
  if (high(o.oppPressBlock)) types.push("low_block");
  if (low(o.oppTallShort)) types.push("tall");
  if (high(o.oppTallShort)) types.push("short");
  return types;
}

export function points(goalsFor: number | null, goalsAgainst: number | null): number | null {
  if (goalsFor === null || goalsAgainst === null) return null;
  return goalsFor > goalsAgainst ? 3 : goalsFor === goalsAgainst ? 1 : 0;
}

export type ReportedMatch = {
  goalsFor: number | null;
  goalsAgainst: number | null;
  opponent: Opponent;
  players: { playerId: string; minutes: number; rating: number | null }[];
};

export type Avg = { avg: number; n: number };

/** Below this many matches an average says too little and is not shown. */
export const MIN_MATCHES = 2;

const mean = (xs: number[]): Avg | null => (xs.length ? { avg: xs.reduce((a, b) => a + b, 0) / xs.length, n: xs.length } : null);
const round1 = (x: number) => Math.round(x * 10) / 10;

export type PlayerPattern = { playerId: string; overall: Avg | null; byType: Partial<Record<OpponentType, Avg>> };
export type TeamType = { type: OpponentType; matches: number; ppm: number | null };

export type Finding =
  | { kind: "team_weak"; type: OpponentType; ppm: number; overall: number; players: { playerId: string; avg: number; overall: number }[] }
  | { kind: "team_strong"; type: OpponentType; ppm: number; overall: number; players: { playerId: string; avg: number; overall: number }[] }
  | { kind: "steady"; playerId: string; min: number; max: number };

export type Patterns = {
  matches: number;
  overallPpm: number | null;
  team: TeamType[];
  players: PlayerPattern[];
  needs: Finding[];
  haves: Finding[];
};

/**
 * Player averages per kind of opponent, the team's points per match against
 * each kind, and plain findings: kinds the team struggles against (and who
 * drops), kinds it handles well (and who rises), and players who are steady
 * against everything.
 */
export function seasonPatterns(matches: ReportedMatch[]): Patterns {
  const typed = matches.map((m) => ({ ...m, types: opponentTypes(m.opponent), pts: points(m.goalsFor, m.goalsAgainst) }));
  const played = typed.filter((m) => m.pts !== null);
  const overallPpm = played.length ? played.reduce((a, m) => a + m.pts!, 0) / played.length : null;

  const team: TeamType[] = OPPONENT_TYPES.map((type) => {
    const ms = typed.filter((m) => m.types.includes(type));
    const ps = ms.filter((m) => m.pts !== null).map((m) => m.pts!);
    return { type, matches: ms.length, ppm: ps.length ? round1(ps.reduce((a, b) => a + b, 0) / ps.length) : null };
  });

  const ids = [...new Set(typed.flatMap((m) => m.players.map((p) => p.playerId)))];
  const players: PlayerPattern[] = ids.map((playerId) => {
    const rated = typed.flatMap((m) =>
      m.players.filter((p) => p.playerId === playerId && p.rating !== null && p.minutes > 0).map((p) => ({ rating: p.rating!, types: m.types })),
    );
    const byType: Partial<Record<OpponentType, Avg>> = {};
    for (const type of OPPONENT_TYPES) {
      const a = mean(rated.filter((r) => r.types.includes(type)).map((r) => r.rating));
      if (a) byType[type] = a;
    }
    return { playerId, overall: mean(rated.map((r) => r.rating)), byType };
  });

  const needs: Finding[] = [];
  const haves: Finding[] = [];
  if (overallPpm !== null) {
    for (const t of team) {
      if (t.ppm === null || t.matches < MIN_MATCHES) continue;
      const movers = (dir: 1 | -1, min: number) =>
        players
          .flatMap((p) => {
            const a = p.byType[t.type];
            if (!a || a.n < MIN_MATCHES || !p.overall) return [];
            const diff = (a.avg - p.overall.avg) * dir;
            return diff >= min ? [{ playerId: p.playerId, avg: round1(a.avg), overall: round1(p.overall.avg) }] : [];
          })
          .sort((a, b) => dir * (b.avg - b.overall) - dir * (a.avg - a.overall));
      if (t.ppm <= overallPpm - 0.4) {
        needs.push({ kind: "team_weak", type: t.type, ppm: t.ppm, overall: round1(overallPpm), players: movers(-1, 1) });
      } else if (t.ppm >= overallPpm + 0.4) {
        haves.push({ kind: "team_strong", type: t.type, ppm: t.ppm, overall: round1(overallPpm), players: movers(1, 0.7) });
      }
    }
  }
  for (const p of players) {
    const avgs = Object.values(p.byType).filter((a) => a.n >= MIN_MATCHES).map((a) => a.avg);
    if (avgs.length >= 3 && p.overall && p.overall.avg >= 7 && Math.max(...avgs) - Math.min(...avgs) <= 1.2) {
      haves.push({ kind: "steady", playerId: p.playerId, min: round1(Math.min(...avgs)), max: round1(Math.max(...avgs)) });
    }
  }
  needs.sort((a, b) => (a.kind === "team_weak" && b.kind === "team_weak" ? a.ppm - b.ppm : 0));
  return { matches: matches.length, overallPpm: overallPpm === null ? null : round1(overallPpm), team, players, needs, haves };
}

/** Matches and minutes per player, from the evaluations. */
export function playingTime(matches: Pick<ReportedMatch, "players">[]): Map<string, { matches: number; minutes: number }> {
  const out = new Map<string, { matches: number; minutes: number }>();
  for (const m of matches) {
    for (const p of m.players) {
      if (p.minutes <= 0) continue;
      const cur = out.get(p.playerId) ?? { matches: 0, minutes: 0 };
      out.set(p.playerId, { matches: cur.matches + 1, minutes: cur.minutes + p.minutes });
    }
  }
  return out;
}
