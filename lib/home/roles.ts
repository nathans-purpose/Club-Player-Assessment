// Pure helpers for the roles' own Hem (TJ, 2026-12-25): the Ekonom, the
// Marknadsansvarig, the Medicinskt ansvarig and the recruitment team. The
// cards in app/klubb/[clubId]/hem/role-cards.tsx show what these return.

import type { BudgetKind } from "@/lib/board/model";
import type { Availability } from "@/lib/staff-tabs/fitness";

// ---------------------------------------------------------------------------
// Ekonom: Att bokföra
// ---------------------------------------------------------------------------

export type DuePayment = { planId: string; index: number; date: string; amount: number; kind: BudgetKind; description: string };

/**
 * The recurring payments to book: those whose day has come (overdue first),
 * then those due within the coming two weeks.
 */
export function paymentsToBook(open: readonly DuePayment[], today: string, days = 14): { due: DuePayment[]; soon: DuePayment[] } {
  const horizon = shift(today, days);
  const byDate = (a: DuePayment, b: DuePayment) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description);
  return {
    due: open.filter((p) => p.date <= today).sort(byDate),
    soon: open.filter((p) => p.date > today && p.date <= horizon).sort(byDate),
  };
}

function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Marknadsansvarig: Statistik
// ---------------------------------------------------------------------------

/** The post that reached most people, or (without reach) got most likes and then comments. */
export function bestPost<T extends { reach: number | null; likes: number | null; comments: number | null }>(posts: readonly T[]): T | null {
  const score = (p: T) => [p.reach ?? -1, p.likes ?? -1, p.comments ?? -1];
  let best: T | null = null;
  for (const p of posts) {
    if (!best) {
      best = p;
      continue;
    }
    const [a, b] = [score(p), score(best)];
    const i = a.findIndex((v, k) => v !== b[k]);
    if (i >= 0 && a[i] > b[i]) best = p;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Medicinskt ansvarig
// ---------------------------------------------------------------------------

/** The parts of the team, from the position groups: keepers, defence, midfield, attack. */
export const BLOCK_GROUPS = ["keepers", "defence", "midfield", "attack"] as const;
export type BlockGroup = (typeof BLOCK_GROUPS)[number];
export const BLOCK_LABELS: Record<BlockGroup, string> = {
  keepers: "Målvakter",
  defence: "Försvar",
  midfield: "Mittfält",
  attack: "Anfall",
};

export type MedicalPlayer = {
  id: string;
  name: string;
  /** Null while the player has no position. */
  block: BlockGroup | null;
  status: Availability;
  /** When the status was last set. */
  since: string | null;
  /** When the player is expected back, if the medical staff said. */
  expectedBack: string | null;
  /** Training sessions in the last four weeks, and how many the player came to. */
  sessions: number;
  attended: number;
  /** Matches and minutes this season, from the match evaluations. */
  matches: number;
  minutes: number;
};

export type BlockCount = { block: BlockGroup | null; available: number; limited: number; unavailable: number; total: number };

/** How many can play in each part of the team; players without a position last. */
export function blockCounts(players: readonly MedicalPlayer[]): BlockCount[] {
  const blocks: (BlockGroup | null)[] = [...BLOCK_GROUPS, null];
  return blocks
    .map((block) => {
      const own = players.filter((p) => p.block === block);
      const n = (s: Availability) => own.filter((p) => p.status === s).length;
      return { block, available: n("available"), limited: n("limited"), unavailable: n("unavailable"), total: own.length };
    })
    .filter((b) => b.block !== null || b.total > 0);
}

/**
 * Players who can't play fully: first those with a return date (nearest
 * first), then the rest, longest away first.
 */
export function returning(players: readonly MedicalPlayer[]): MedicalPlayer[] {
  return players
    .filter((p) => p.status !== "available")
    .sort((a, b) => {
      if (a.expectedBack && b.expectedBack) return a.expectedBack.localeCompare(b.expectedBack);
      if (a.expectedBack || b.expectedBack) return a.expectedBack ? -1 : 1;
      return (a.since ?? "9999").localeCompare(b.since ?? "9999") || a.name.localeCompare(b.name, "sv");
    });
}

export type LoadFlag = "high" | "low";

/**
 * Who to keep an eye on: players who play much more than the squad (the most
 * minutes, above 1.3 times the median of those who play) and players who come
 * to under half of the training. Most minutes first, then lowest attendance.
 */
export function loadWatch(players: readonly MedicalPlayer[]): (MedicalPlayer & { flag: LoadFlag; attendance: number | null })[] {
  const playing = players.map((p) => p.minutes).filter((m) => m > 0).sort((a, b) => a - b);
  const mid = Math.floor(playing.length / 2);
  const median = playing.length === 0 ? 0 : playing.length % 2 ? playing[mid] : (playing[mid - 1] + playing[mid]) / 2;
  const attendance = (p: MedicalPlayer) => (p.sessions > 0 ? p.attended / p.sessions : null);
  const high = players
    .filter((p) => median > 0 && p.minutes > median * 1.3)
    .sort((a, b) => b.minutes - a.minutes)
    .map((p) => ({ ...p, flag: "high" as const, attendance: attendance(p) }));
  const low = players
    .filter((p) => !high.some((h) => h.id === p.id) && (attendance(p) ?? 1) < 0.5)
    .sort((a, b) => (attendance(a) ?? 1) - (attendance(b) ?? 1))
    .map((p) => ({ ...p, flag: "low" as const, attendance: attendance(p) }));
  return [...high, ...low];
}

/** Mean attendance of the squad over the sessions, 0–1, or null without sessions. */
export function squadAttendance(players: readonly MedicalPlayer[]): number | null {
  const shares = players.filter((p) => p.sessions > 0).map((p) => p.attended / p.sessions);
  return shares.length ? shares.reduce((s, x) => s + x, 0) / shares.length : null;
}
