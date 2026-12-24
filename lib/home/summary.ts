// Hem: a short summary of every part of the app on one screen. Pure functions
// that turn stored rows into the few numbers each card on Hem shows; the
// full pages (Trupp, Match, Träning, Scouting, Identitet) hold the details.

import type { MenuItem } from "@/lib/navigation/menu";
import type { StaffArea } from "@/lib/playing-idea/staff";

// ---------------------------------------------------------------------------
// Which cards a member sees
// ---------------------------------------------------------------------------

export const HOME_CARDS = ["board", "squad", "pitch", "tactics", "match", "training", "scouting", "table", "club"] as const;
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
      // Taktik and Tabell are placed by the role layouts below, not in the plain list.
      case "tactics":
        return false;
      case "table":
        return has("table");
      case "club":
        return has("playingIdea") || has("season");
    }
  });
}

/** The board's own cards on Hem: small versions of Styrelse's pages and Ekonomi. */
export const BOARD_CARDS = ["meetings", "decisions", "wheel", "finance", "upcoming", "meetingsDecisions"] as const;
export type BoardHomeCard = (typeof BOARD_CARDS)[number];

/** How big a card is on Hem: one place, two places side by side (wide) or two on top of each other (tall). */
export type HomeSize = "small" | "wide" | "tall";
export type HomeSlot = { card: HomeCard | BoardHomeCard; size: HomeSize };

/**
 * The cards on Hem and their sizes, by the member's role (TJ, 2026-12-24).
 * The computer has room for six places, three by two; the grid fills row by
 * row, and a tall card takes its column in both rows.
 *
 * With Tabell turned on (TJ, 2026-12-24, late):
 * - Head coach and assistant coaches: Taktik standing on the left, Match over
 *   Träning och tillgänglighet in the middle, Tabell standing on the right.
 * - Sporting director and the recruitment team: Scouting over Trupp, Datahub
 *   standing in the middle, Tabell over Match on the right.
 * - The board: Möten and Beslut sharing one place, Årshjul over Närmaste,
 *   Tabell over Match; Ekonomi under Möten and Beslut.
 * Without Tabell there is no Tabell card at all, and each role keeps the
 * layout it had before:
 * - The board: Möten, Beslut, Årshjul, Ekonomi and a tall Närmaste.
 * - The sporting director: Scouting and Datahub tall, Trupp and Match small.
 * - Everyone else: the cards that follow the menu, all the same size.
 */
export function homeLayout(menu: readonly MenuItem[], area: StaffArea | null): HomeSlot[] {
  const table = menu.includes("table");
  const small = (card: HomeCard | BoardHomeCard): HomeSlot => ({ card, size: "small" });
  const tall = (card: HomeCard | BoardHomeCard): HomeSlot => ({ card, size: "tall" });
  if (area === "board" && menu.includes("board")) {
    const finance = menu.includes("finance");
    if (table) {
      // Row by row: Möten+Beslut, Årshjul, Tabell / Ekonomi, Närmaste, Match.
      return [small("meetingsDecisions"), small("wheel"), small("table"), ...(finance ? [small("finance")] : []), small("upcoming"), small("match")];
    }
    // Möten over Ekonomi, Beslut over Årshjul, and Närmaste standing over both rows on the right.
    const order: BoardHomeCard[] = ["meetings", "decisions", "upcoming", "finance", "wheel"];
    return order.filter((card) => card !== "finance" || finance).map((card) => (card === "upcoming" ? tall(card) : small(card)));
  }
  const cards = homeCards(menu);
  const has = (card: HomeCard) => cards.includes(card);
  if (area === "sporting" || (area === "scouting" && table)) {
    if (table) {
      // Row by row: Scouting, Datahub (tall), Tabell / Trupp, Match.
      return [
        ...(has("scouting") ? [small("scouting")] : []),
        ...(has("pitch") ? [tall("pitch")] : []),
        small("table"),
        ...(has("squad") ? [small("squad")] : []),
        ...(has("match") ? [small("match")] : []),
      ];
    }
    // Scouting and Datahub both over two rows, Trupp and Match on top of each other in the third column.
    // No Styrelsen card even when the club lets the sporting director read Styrelse: the board's
    // meetings and dates are in the calendar strip under the cards instead.
    const size: Partial<Record<HomeCard, HomeSize>> = { scouting: "tall", pitch: "tall", squad: "small", match: "small" };
    const order: HomeCard[] = ["scouting", "pitch", "squad", "match"];
    return order.filter(has).map((card) => ({ card, size: size[card] ?? "small" }));
  }
  if (area === "coaching" && table) {
    // Row by row: Taktik (tall), Match, Tabell (tall) / Träning. Without Taktik the
    // pitch (Planen) stands there; without Match or Träning, Trupp takes the place.
    const left: HomeCard = menu.includes("tactics") ? "tactics" : "pitch";
    const middle = (["match", "training", "squad"] as const).filter(has).slice(0, 2);
    return [tall(left), ...(middle[0] ? [small(middle[0])] : []), tall("table"), ...middle.slice(1).map(small)];
  }
  // Six places: with Tabell on, Klubben gives way so the grid stays even.
  const plain = cards.filter((card) => card !== "table");
  if (has("table")) return [...(plain.length >= 6 ? plain.filter((c) => c !== "club") : plain).slice(0, 5), "table" as const].map(small);
  return plain.map(small);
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
