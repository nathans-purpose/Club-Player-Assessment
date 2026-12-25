import type { PostKind } from "./model";

// Statistik's sums (TJ, 2026-12-25): what the club's posts got, together and
// one by one. Shared by the page and the tests.

/** A post's numbers on the service. Null where the service gives none (a story has no likes or saves). */
export type PostStats = {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  views: number | null;
};

/** A number from 0 to 1 that is always the same for the same text, so test numbers don't jump between visits. */
function steady(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Made-up numbers for test mode: they grow over the first two days after
 * publishing, like a real post, and differ from post to post.
 */
export function testStats(externalId: string, kind: PostKind, publishedAt: Date, now = new Date()): PostStats {
  const hours = Math.max(0, (now.getTime() - publishedAt.getTime()) / 3600000);
  const grown = Math.min(1, 0.15 + hours / 48);
  const size = 0.5 + steady(externalId);
  const n = (base: number, salt: string) => Math.round(base * size * grown * (0.7 + 0.6 * steady(externalId + salt)));
  const reach = n(kind === "reel" ? 2400 : kind === "story" ? 600 : 1300, "r");
  return {
    likes: kind === "story" ? null : n(kind === "reel" ? 210 : 140, "l"),
    comments: kind === "story" ? null : n(14, "c"),
    shares: n(kind === "reel" ? 40 : 12, "s"),
    saves: kind === "story" ? null : n(kind === "carousel" ? 30 : 15, "v"),
    reach,
    views: Math.round(reach * (1.3 + steady(externalId + "w"))),
  };
}

export type StatKey = keyof PostStats;

export const STAT_LABELS: Record<StatKey, string> = {
  likes: "Likes",
  comments: "Kommentarer",
  shares: "Delningar",
  saves: "Sparade",
  reach: "Nådde",
  views: "Visningar",
};

export const STAT_HINTS: Record<StatKey, string> = {
  likes: "Gilla-markeringar",
  comments: "Kommentarer på inläggen",
  shares: "Gånger inläggen skickats vidare",
  saves: "Gånger någon sparat ett inlägg",
  reach: "Konton som såg något inlägg, räknat per inlägg",
  views: "Gånger inläggen visats",
};

export const STAT_KEYS = Object.keys(STAT_LABELS) as StatKey[];

/** Likes, comments, shares and saves together: what people did with a post. */
export function interactions(s: PostStats | null): number {
  if (!s) return 0;
  return (s.likes ?? 0) + (s.comments ?? 0) + (s.shares ?? 0) + (s.saves ?? 0);
}

/** Each number summed over the posts; null where no post has it. */
export function totals(all: readonly (PostStats | null)[]): Record<StatKey, number | null> {
  const out = Object.fromEntries(STAT_KEYS.map((k) => [k, null])) as Record<StatKey, number | null>;
  for (const s of all) {
    if (!s) continue;
    for (const k of STAT_KEYS) if (s[k] !== null) out[k] = (out[k] ?? 0) + s[k]!;
  }
  return out;
}

/** Interactions per account reached, in per cent with one decimal, or null. */
export function engagementRate(s: PostStats | null): number | null {
  if (!s?.reach) return null;
  return Math.round((interactions(s) / s.reach) * 1000) / 10;
}

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export function periodOf(value: unknown): Period {
  const n = Number(value);
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : 30;
}

/** The moment a period of days back from now starts. */
export function periodStart(days: Period, now = new Date()): Date {
  return new Date(now.getTime() - days * 86400000);
}
