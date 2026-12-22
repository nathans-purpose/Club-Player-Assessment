// Scouting: how well a scouted player fits the requirement profile, and the
// squad plan for coming seasons.

import type { AttributeKey, Importance, PositionGroup } from "@/lib/playing-idea/attributes";
import type { SquadGroup } from "@/lib/players/squad-groups";
import type { PositionCode } from "@/lib/positions";

export const SCOUT_STATUSES = ["found", "watching", "target", "closed"] as const;
export type ScoutStatus = (typeof SCOUT_STATUSES)[number];
export const SCOUT_STATUS_LABELS: Record<ScoutStatus, string> = {
  found: "Upptäckt",
  watching: "Bevakas",
  target: "Aktuell för värvning",
  closed: "Avslutad",
};
export function isScoutStatus(value: unknown): value is ScoutStatus {
  return typeof value === "string" && (SCOUT_STATUSES as readonly string[]).includes(value);
}

/**
 * How long a closed scouted player is kept. It stays on the board for
 * ARCHIVE_AFTER months, then moves to the archive (trialists and others the
 * club may want to look up again), and is deleted KEEP months after it was
 * closed. The keep time is per club in the database (clubs.scout_keep_months),
 * so longer history can be offered later; this is the default.
 */
export const SCOUT_ARCHIVE_AFTER_MONTHS = 12;
export const SCOUT_KEEP_MONTHS = 24;

/** True when a closed player belongs in the archive rather than on the board. */
export function isArchived(player: { status: ScoutStatus; closedAt: string | null }, now: Date): boolean {
  if (player.status !== "closed" || !player.closedAt) return false;
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() - SCOUT_ARCHIVE_AFTER_MONTHS);
  return new Date(player.closedAt) < limit;
}

/**
 * Open players nobody has touched for a year: offered for a look when the
 * next season starts (keep or remove).
 */
export function isStale(
  player: { status: ScoutStatus; updatedAt: string; reports: { createdAt: string }[] },
  now: Date,
): boolean {
  if (player.status === "closed") return false;
  const latest = [player.updatedAt, ...player.reports.map((r) => r.createdAt)].sort().at(-1) ?? "";
  const limit = new Date(now);
  limit.setFullYear(limit.getFullYear() - 1);
  return latest !== "" && new Date(latest) < limit;
}

export const FEET = ["left", "right", "both"] as const;
export type Foot = (typeof FEET)[number];
export const FOOT_LABELS: Record<Foot, string> = { left: "Vänsterfot", right: "Högerfot", both: "Båda fötterna" };
export function isFoot(value: unknown): value is Foot {
  return typeof value === "string" && (FEET as readonly string[]).includes(value);
}

/** Pitch positions to the requirement profile's position groups. */
export const CODE_GROUP: Record<PositionCode, PositionGroup> = {
  MV: "GK",
  VMB: "CB",
  HMB: "CB",
  VB: "FB",
  HB: "FB",
  DM: "CM",
  CM: "CM",
  OM: "CM",
  VM: "W",
  HM: "W",
  VY: "W",
  HY: "W",
  A: "ST",
};

const SQUAD_GROUP_FALLBACK: Record<SquadGroup, PositionGroup> = { MV: "GK", "FÖ": "CB", MF: "CM", AN: "ST" };

/** An own player's position group: the most common natural position, else the squad group. */
export function playerGroup(naturalCodes: PositionCode[], squadGroup: SquadGroup | null): PositionGroup | null {
  if (naturalCodes.length) {
    const counts = new Map<PositionGroup, number>();
    for (const c of naturalCodes) counts.set(CODE_GROUP[c], (counts.get(CODE_GROUP[c]) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  return squadGroup ? SQUAD_GROUP_FALLBACK[squadGroup] : null;
}

export type Ratings = Partial<Record<AttributeKey, number>>;

/** Each attribute's average over the reports that rated it. */
export function averageRatings(reports: Ratings[]): Ratings {
  const sums = new Map<AttributeKey, { s: number; n: number }>();
  for (const r of reports) {
    for (const [k, v] of Object.entries(r) as [AttributeKey, number][]) {
      const cur = sums.get(k) ?? { s: 0, n: 0 };
      sums.set(k, { s: cur.s + v, n: cur.n + 1 });
    }
  }
  return Object.fromEntries([...sums].map(([k, { s, n }]) => [k, Math.round((s / n) * 10) / 10]));
}

/**
 * How well a player fits the position's requirement profile, 0–100: the
 * average rating of the profile's attributes, Viktigt counting double. Null
 * when none of them is rated.
 */
export function fitPercent(averages: Ratings, profile: Partial<Record<AttributeKey, Importance>>): number | null {
  let sum = 0;
  let weight = 0;
  for (const [key, importance] of Object.entries(profile) as [AttributeKey, Importance][]) {
    const v = averages[key];
    if (v === undefined) continue;
    const w = importance === 3 ? 2 : 1;
    sum += v * w;
    weight += w;
  }
  return weight ? Math.round((sum / weight) * 10) : null;
}

/** The profile's attributes, Viktigt first. */
export function profileAttributes(profile: Partial<Record<AttributeKey, Importance>>): { key: AttributeKey; importance: Importance }[] {
  return (Object.entries(profile) as [AttributeKey, Importance][])
    .map(([key, importance]) => ({ key, importance }))
    .sort((a, b) => b.importance - a.importance);
}

/** A sensible squad per position group for 11-a-side, scaled down for smaller games. */
const DEFAULT_WANTED_11: Record<PositionGroup, number> = { GK: 2, CB: 4, FB: 4, CM: 5, W: 4, ST: 3 };

export function defaultWanted(group: PositionGroup, gameFormat: number): number {
  const scale = Math.min(1, Math.max(5, gameFormat) / 11);
  return Math.max(1, Math.round(DEFAULT_WANTED_11[group] * scale));
}

/** From this age a player in an amateur squad may well stop, so the plan flags it. */
export const OLDER_AGE = 33;

export type SquadMember = { group: PositionGroup | null; birthYear: number | null; contractUntil: number | null };
export type PlanCell = { left: number; older: number; wanted: number; status: "ok" | "thin" | "short" };

/**
 * Who is left in each position group in a coming year, against how many the
 * club wants. With contracts, a player is left while the contract runs that
 * year (no year = open-ended). "thin" = enough only if the older players stay.
 */
export function planCell(
  squad: SquadMember[],
  group: PositionGroup,
  year: number,
  wanted: number,
  trackContracts: boolean,
): PlanCell {
  const left = squad.filter(
    (p) => p.group === group && (!trackContracts || p.contractUntil === null || p.contractUntil >= year),
  );
  const older = left.filter((p) => p.birthYear !== null && year - p.birthYear >= OLDER_AGE).length;
  const status = left.length < wanted ? "short" : left.length - older < wanted ? "thin" : "ok";
  return { left: left.length, older, wanted, status };
}

/** The next three seasons after the active one, by its year, or after this year. */
export function comingYears(activeLabel: string | null, now = new Date()): number[] {
  const match = activeLabel?.match(/(19|20)\d{2}/);
  const base = match ? Number(match[0]) : now.getFullYear();
  return [base + 1, base + 2, base + 3];
}
