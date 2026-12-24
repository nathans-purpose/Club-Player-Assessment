// Hem: a short summary of every part of the app on one screen. Pure functions
// that turn stored rows into the few numbers each card on Hem shows; the
// full pages (Trupp, Match, Träning, Scouting, Identitet) hold the details.

import type { MenuItem } from "@/lib/navigation/menu";
import type { StaffArea } from "@/lib/playing-idea/staff";

// ---------------------------------------------------------------------------
// Which cards a member sees
// ---------------------------------------------------------------------------

export const HOME_CARDS = ["board", "squad", "pitch", "match", "training", "scouting", "club"] as const;
export type HomeCard = (typeof HOME_CARDS)[number];

/**
 * Hem follows the menu: a card for each part of the app the member's role
 * works with. Pages an admin only reaches under "Fler sidor" stay off Hem.
 */
export function homeCards(menu: readonly MenuItem[]): HomeCard[] {
  const has = (item: MenuItem) => menu.includes(item);
  return HOME_CARDS.filter((card) => {
    switch (card) {
      case "board":
        return has("board");
      case "squad":
      case "pitch":
        return has("squad") || has("datahub");
      case "match":
        return has("match");
      case "training":
        return has("training");
      case "scouting":
        return has("scouting");
      case "club":
        return has("playingIdea") || has("season");
    }
  });
}

/** The board's own cards on Hem: small versions of Styrelse's pages and Ekonomi. */
export const BOARD_CARDS = ["meetings", "decisions", "wheel", "finance", "upcoming"] as const;
export type BoardHomeCard = (typeof BOARD_CARDS)[number];

/** How big a card is on Hem: one place, two places side by side (wide) or two on top of each other (tall). */
export type HomeSize = "small" | "wide" | "tall";
export type HomeSlot = { card: HomeCard | BoardHomeCard; size: HomeSize };

/**
 * The cards on Hem and their sizes, by the member's role (TJ, 2026-12-24).
 * The computer has room for six places, three by two.
 * - The board sees its own work: Möten, Beslut, Årshjul, Ekonomi and a tall
 *   Närmaste with the coming dates on the right. Not the squad or the pitch.
 * - The sporting director sees Scouting and Datahub (the pitch) tall, and
 *   Trupp and Match small on top of each other.
 * - Everyone else: the cards that follow the menu, all the same size.
 */
export function homeLayout(menu: readonly MenuItem[], area: StaffArea | null): HomeSlot[] {
  if (area === "board" && menu.includes("board")) {
    // Möten over Ekonomi, Beslut over Årshjul, and Närmaste standing over both rows on the right (TJ, 2026-12-24).
    // In this order the grid fills row by row: the tall card takes the third column of both rows.
    const order: BoardHomeCard[] = ["meetings", "decisions", "upcoming", "finance", "wheel"];
    return order
      .filter((card) => card !== "finance" || menu.includes("finance"))
      .map((card) => ({ card, size: card === "upcoming" ? "tall" : "small" }));
  }
  const cards = homeCards(menu);
  if (area === "sporting") {
    // Scouting and Datahub both over two rows, Trupp and Match on top of each other in the third column (TJ, 2026-12-24).
    const size: Partial<Record<HomeCard, HomeSize>> = { scouting: "tall", pitch: "tall", squad: "small", match: "small" };
    // No Styrelsen card even when the club lets the sporting director read Styrelse: it would need a third
    // row, and the board's meetings and dates are in the calendar strip under the cards instead.
    const order: HomeCard[] = ["scouting", "pitch", "squad", "match"];
    return order.filter((card) => cards.includes(card)).map((card) => ({ card, size: size[card] ?? "small" }));
  }
  return cards.map((card) => ({ card, size: "small" }));
}

// ---------------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------------

export type Outcome = "win" | "draw" | "loss";

export type MatchSummary = {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Every played match in order, oldest first: the goal difference, for the chart. */
  results: {
    /** The match, so Hem can open its evaluation; null in older callers. */
    id: string | null;
    goalsFor: number;
    goalsAgainst: number;
    outcome: Outcome;
    opponent: string;
    playedOn: string | null;
    hasReport: boolean;
  }[];
  /** The latest five, oldest first. */
  form: Outcome[];
  /** The next match without a result, if any. */
  next: { opponent: string; playedOn: string | null } | null;
  /** Played matches that have no match evaluation yet. */
  withoutReport: number;
};

export function outcome(goalsFor: number, goalsAgainst: number): Outcome {
  return goalsFor > goalsAgainst ? "win" : goalsFor < goalsAgainst ? "loss" : "draw";
}

/** Matches in season order; a match counts as played once both scores are in. */
export function matchSummary(
  matches: readonly {
    id?: string;
    opponent: string;
    playedOn: string | null;
    goalsFor: number | null;
    goalsAgainst: number | null;
    hasReport: boolean;
  }[],
): MatchSummary {
  const played = matches.filter((m) => m.goalsFor !== null && m.goalsAgainst !== null);
  const results = played.map((m) => ({
    id: m.id ?? null,
    goalsFor: m.goalsFor!,
    goalsAgainst: m.goalsAgainst!,
    outcome: outcome(m.goalsFor!, m.goalsAgainst!),
    opponent: m.opponent,
    playedOn: m.playedOn,
    hasReport: m.hasReport,
  }));
  const count = (o: Outcome) => results.filter((r) => r.outcome === o).length;
  const wins = count("win");
  const draws = count("draw");
  const upcoming = matches.find((m) => m.goalsFor === null || m.goalsAgainst === null);
  return {
    played: results.length,
    wins,
    draws,
    losses: count("loss"),
    points: wins * 3 + draws,
    goalsFor: results.reduce((s, r) => s + r.goalsFor, 0),
    goalsAgainst: results.reduce((s, r) => s + r.goalsAgainst, 0),
    results,
    form: results.slice(-5).map((r) => r.outcome),
    next: upcoming ? { opponent: upcoming.opponent, playedOn: upcoming.playedOn } : null,
    withoutReport: played.filter((m) => !m.hasReport).length,
  };
}

// ---------------------------------------------------------------------------
// Träning
// ---------------------------------------------------------------------------

export type TrainingSummary = {
  /** Mean attendance over the sessions shown, 0–1; null without sessions. */
  attendance: number | null;
  /** The latest sessions, oldest first, with the share of the squad that was there. */
  sessions: {
    id: string | null;
    heldOn: string;
    share: number;
    /** Players in the squad who missed the session. */
    absent: string[];
  }[];
  available: number;
  limited: number;
  unavailable: number;
};

/** How many sessions the attendance chart on Hem shows. */
export const HOME_SESSIONS = 10;

export function trainingSummary(
  sessions: readonly { id?: string; heldOn: string; absent: readonly string[] }[],
  playerIds: readonly string[],
  availability: readonly string[],
): TrainingSummary {
  const squad = new Set(playerIds);
  const latest = [...sessions]
    .sort((a, b) => (a.heldOn < b.heldOn ? 1 : a.heldOn > b.heldOn ? -1 : 0))
    .slice(0, HOME_SESSIONS)
    .reverse();
  const shown =
    squad.size === 0
      ? []
      : latest.map((s) => {
          const absent = s.absent.filter((id) => squad.has(id));
          return { id: s.id ?? null, heldOn: s.heldOn, share: (squad.size - absent.length) / squad.size, absent };
        });
  const limited = availability.filter((s) => s === "limited").length;
  const unavailable = availability.filter((s) => s === "unavailable").length;
  return {
    attendance: shown.length ? shown.reduce((s, x) => s + x.share, 0) / shown.length : null,
    sessions: shown,
    // Players without a status count as available, like on Fys › Tillgänglighet.
    available: Math.max(0, squad.size - limited - unavailable),
    limited,
    unavailable,
  };
}

// ---------------------------------------------------------------------------
// Scouting
// ---------------------------------------------------------------------------

export type ScoutingSummary = { found: number; watching: number; target: number };

export function scoutingSummary(statuses: readonly string[]): ScoutingSummary {
  const count = (s: string) => statuses.filter((x) => x === s).length;
  return { found: count("found"), watching: count("watching"), target: count("target") };
}
