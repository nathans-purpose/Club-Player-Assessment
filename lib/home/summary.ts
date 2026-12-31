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
export const BOARD_CARDS = ["meetings", "decisions", "wheel", "finance", "upcoming"] as const;
export type BoardHomeCard = (typeof BOARD_CARDS)[number];

/**
 * The own cards of the roles that got their Hem on 2026-12-25 (TJ): the
 * Ekonom, the Marknadsansvarig, the Medicinskt ansvarig and the recruitment
 * team. Each is a small version of a page the role works with.
 */
export const ROLE_CARDS = [
  // Ekonom: "Hur ligger vi till, och vad ska betalas?"
  "cash",
  "toBook",
  "deviations",
  "sponsors",
  "entries",
  // Marknadsansvarig: "Vad ska ut, och hur går det?"
  "posts",
  "comments",
  "stats",
  "sponsorNames",
  // Medicinskt ansvarig: Tillgänglighet (per lagdel)
  "availability",
  "matchday",
  "returning",
  "load",
  // Rekryteringsteamet: "Vad ska jag göra, och vem ska vi titta på härnäst?"
  "assignments",
  "priorities",
  "followed",
  "opponent",
  // Träningsplan (TJ, 2026-12-27): the next planned session.
  "trainingPlan",
] as const;
export type RoleHomeCard = (typeof ROLE_CARDS)[number];

/**
 * The head coach's own cards (TJ, 2026-12-25): who is away and when they are
 * back, and the scouts' report on the next opponent.
 */
export const COACH_CARDS = ["away", "nextOpponent"] as const;
export type CoachHomeCard = (typeof COACH_CARDS)[number];

/** The cookie (per club: `hem-roll-<clubId>`) that keeps whose Hem a member with several roles saw last. */
export const ROLE_COOKIE = "hem-roll";

/** How big a card is on Hem: one place, two places side by side (wide) or two on top of each other (tall). */
export type HomeSize = "small" | "wide" | "tall";
export type HomeSlot = { card: HomeCard | BoardHomeCard | RoleHomeCard | CoachHomeCard | SportingHomeCard; size: HomeSize };

/** The sporting director's own card (TJ, 2026-12-26): reports the recruitment team has sent. */
export const SPORTING_CARDS = ["reports"] as const;
export type SportingHomeCard = (typeof SPORTING_CARDS)[number];

/**
 * The cards on Hem and their sizes, by the member's role (TJ, 2026-12-24).
 * The computer has room for six places, three by two; the grid fills row by
 * row, and a tall card takes its column in both rows.
 *
 * With Tabell turned on (TJ, 2026-12-24, late):
 * - Head coach and assistant coaches: since 2026-12-25 their own Hem, see
 *   the coaching branch below.
 * - Sporting director: Rapporter over Scouting, Datahub over Trupp, Tabell
 *   over Match (TJ, 2026-12-26).
 * - The board: Beslut (Möten left out: its dates are in Närmaste, TJ 2026-12-25), Årshjul over Närmaste,
 *   Tabell over Match; Ekonomi under Beslut.
 * Without Tabell there is no Tabell card at all, and each role keeps the
 * layout it had before:
 * - The board: Möten, Beslut, Årshjul, Ekonomi and a tall Närmaste.
 * - The sporting director: the same, with Match standing on the right.
 * - Everyone else: the cards that follow the menu, all the same size.
 */
export function homeLayout(menu: readonly MenuItem[], area: StaffArea | null): HomeSlot[] {
  const table = menu.includes("table");
  const small = (card: HomeSlot["card"]): HomeSlot => ({ card, size: "small" });
  const tall = (card: HomeSlot["card"]): HomeSlot => ({ card, size: "tall" });
  const wide = (card: HomeSlot["card"]): HomeSlot => ({ card, size: "wide" });
  const own = roleLayout(menu, area, { small, tall, wide });
  if (own) return own;
  if (area === "board" && menu.includes("board")) {
    const finance = menu.includes("finance");
    if (table) {
      // Row by row: Beslut, Årshjul, Tabell / Ekonomi, Närmaste, Match.
      return [small("decisions"), small("wheel"), small("table"), ...(finance ? [small("finance")] : []), small("upcoming"), small("match")];
    }
    // Möten over Ekonomi, Beslut over Årshjul, and Närmaste standing over both rows on the right.
    const order: BoardHomeCard[] = ["meetings", "decisions", "upcoming", "finance", "wheel"];
    return order.filter((card) => card !== "finance" || finance).map((card) => (card === "upcoming" ? tall(card) : small(card)));
  }
  const cards = homeCards(menu);
  const has = (card: HomeCard) => cards.includes(card);
  if (area === "sporting") {
    // TJ, 2026-12-26: Rapporter over Scouting on the left, Datahub (a lying
    // pitch, the goalkeeper on the left) over Trupp in the middle, Tabell over
    // Match on the right. Without Tabell, Match stands in the right column.
    // No Styrelsen card even when the club lets the sporting director read
    // Styrelse: the board's meetings and dates are in the calendar strip.
    const reports = has("scouting");
    return [
      ...(reports ? [small("reports")] : []),
      ...(has("pitch") ? [small("pitch")] : []),
      ...(table ? [small("table")] : has("match") ? [tall("match")] : []),
      ...(has("scouting") ? [small("scouting")] : []),
      ...(has("squad") ? [small("squad")] : []),
      ...(table && has("match") ? [small("match")] : []),
    ];
  }
  if (area === "coaching") {
    // The coach prepares the next match (TJ, 2026-12-25), read left to right:
    // Tillgänglighet over a small Tabell, Nästa motståndare standing in the middle and
    // Taktik standing on the right. Without Tabell, Tillgänglighet stands alone.
    // Without Match the middle is Träning; without Taktik the pitch stands there.
    const middle: HomeSlot["card"] | null = has("match") ? "nextOpponent" : has("training") ? "training" : null;
    const right: HomeSlot["card"] | null = menu.includes("tactics") ? "tactics" : has("pitch") ? "pitch" : null;
    return [
      table ? small("away") : tall("away"),
      ...(middle ? [tall(middle)] : []),
      ...(right ? [tall(right)] : []),
      ...(table ? [small("table")] : []),
    ];
  }
  // Six places: with Tabell on, Klubben gives way so the grid stays even.
  const plain = cards.filter((card) => card !== "table");
  if (has("table")) return [...(plain.length >= 6 ? plain.filter((c) => c !== "club") : plain).slice(0, 5), "table" as const].map(small);
  return plain.map(small);
}

/**
 * Hem for the Ekonom, the Marknadsansvarig, the Medicinskt ansvarig and the
 * recruitment team (TJ, 2026-12-25). The same three by two grid as the other
 * roles, so every place is filled and the cards line up:
 * - Ekonom: Kassan wide, Att bokföra / Budget mot utfall, Sponsorer, Senaste poster.
 * - Marknadsansvarig: the week's posts wide, Kommentarer / Match, Statistik,
 *   Sponsorer (names only). Without Match, Statistik is wide.
 * - Medicinskt ansvarig: the squad's availability standing on the left, Nästa
 *   match and Förväntas tillbaka / Belastning and Tabell. Without Tabell,
 *   Belastning is wide.
 * - Rekryteringsteamet (scout and analyst alike, TJ 2026-12-25 late): Mina
 *   uppdrag standing on the left, Prioriteringar over Nästa motståndare in the
 *   middle, Spelare vi följer over Tabell on the right. Without Tabell,
 *   Spelare vi följer stands in the right column.
 * Null when the role has no own Hem, or lacks the page it is built on (the
 * cards then follow the menu as before).
 */
function roleLayout(
  menu: readonly MenuItem[],
  area: StaffArea | null,
  { small, tall, wide }: Record<HomeSize, (card: HomeSlot["card"]) => HomeSlot>,
): HomeSlot[] | null {
  const has = (item: MenuItem) => menu.includes(item);
  const table = has("table");
  switch (area) {
    case "finance":
      if (!has("finance")) return null;
      return [wide("cash"), small("toBook"), small("deviations"), small("sponsors"), small("entries")];
    case "marketing":
      if (!has("marketing")) return null;
      return has("match")
        ? [wide("posts"), small("comments"), small("match"), small("stats"), small("sponsorNames")]
        : [wide("posts"), small("comments"), wide("stats"), small("sponsorNames")];
    case "medical":
      if (!has("training")) return null;
      return [tall("availability"), small("matchday"), small("returning"), ...(table ? [small("load"), small("table")] : [wide("load")])];
    case "scouting":
      if (!has("scouting")) return null;
      return table
        ? [tall("assignments"), small("priorities"), small("followed"), small("opponent"), small("table")]
        : [tall("assignments"), small("priorities"), tall("followed"), small("opponent")];
    default:
      return null;
  }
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

/**
 * The next match without a result: the earliest by date, since a season's
 * list is in round order and a cup counts its rounds apart from the league.
 * With today, matches dated before it are left out.
 */
export function nextUnplayed<T extends { goalsFor: number | null; goalsAgainst: number | null; playedOn: string | null }>(
  matches: readonly T[],
  today?: string,
): T | null {
  const open = matches.filter(
    (m) => (m.goalsFor === null || m.goalsAgainst === null) && (!today || !m.playedOn || m.playedOn >= today),
  );
  return [...open].sort((a, b) => (a.playedOn ?? "9999").localeCompare(b.playedOn ?? "9999"))[0] ?? null;
}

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
  const upcoming = nextUnplayed(matches);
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
