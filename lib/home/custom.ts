// Anpassa Hem (TJ, 2026-12-26): everyone may arrange their own Hem, like the
// widgets on a phone. Every card comes in two sizes: one place, or two places
// (standing or lying, whichever suits what the card shows). The list of cards
// follows the member's menu, so nobody can add a card from a page they don't
// see; each card's data is still read under the database's own rules.

import type { MenuItem } from "@/lib/navigation/menu";
import type { HomeSize, HomeSlot } from "./summary";

export type HomeCardId = HomeSlot["card"];

export type CatalogEntry = {
  card: HomeCardId;
  /** The card's name in the list. */
  label: string;
  /** One line on what the card shows. */
  body: string;
  /** The menu item the card belongs to: the list is grouped by it, and the card is offered only with it. */
  group: MenuItem;
  /** The two-place version: standing (pitch, lists) or lying (numbers, charts). */
  two: Exclude<HomeSize, "small">;
  /** Other menu items that also give the card. */
  also?: readonly MenuItem[];
};

/** Every card Hem has, in the order the list shows them. */
export const CARD_CATALOG: readonly CatalogEntry[] = [
  // Trupp and Datahub
  { card: "squad", label: "Truppen", body: "Antal spelare, bedömda och lagets nivå.", group: "squad", two: "wide", also: ["datahub"] },
  { card: "pitch", label: "Planen", body: "Laget per position, med bästa spelaren på varje.", group: "datahub", two: "tall", also: ["squad"] },
  // Taktik
  { card: "tactics", label: "Startelvan", body: "Senaste laguppställningen, borta spelare i rött.", group: "tactics", two: "tall" },
  // Scouting
  { card: "scouting", label: "Scouting", body: "Hittade, bevakade och mål, med de senaste namnen.", group: "scouting", two: "tall" },
  { card: "reports", label: "Rapporter", body: "Rapporter som rekryteringsteamet har skickat.", group: "scouting", two: "wide" },
  { card: "assignments", label: "Mina uppdrag", body: "Uppdragen du har fått från sportchefen.", group: "scouting", two: "tall" },
  { card: "priorities", label: "Prioriteringar", body: "Vilka positioner klubben letar efter först.", group: "scouting", two: "wide" },
  { card: "followed", label: "Spelare vi följer", body: "Spelarna ni bevakar, senast ändrade först.", group: "scouting", two: "tall" },
  { card: "opponent", label: "Motståndarrapporter", body: "Nästa motståndare och om rapporten är klar.", group: "scouting", two: "wide" },
  // Träning
  { card: "trainingPlan", label: "Träningsplan", body: "Nästa planerade pass med planen, minuter och fokus.", group: "training", two: "wide" },
  { card: "training", label: "Träning och tillgänglighet", body: "Närvaron på de senaste träningarna och vilka som kan spela.", group: "training", two: "wide" },
  { card: "away", label: "Tillgänglighet", body: "Alla spelare i grönt, gult eller rött, med skäl och återkomst.", group: "training", two: "tall" },
  { card: "availability", label: "Tillgänglighet", body: "Hela truppen per lagdel, där medicinskt ansvarig ändrar status direkt.", group: "training", two: "tall" },
  { card: "matchday", label: "Matchdag", body: "Hur många som kan spela nästa match.", group: "training", two: "wide" },
  { card: "returning", label: "Förväntas tillbaka", body: "Spelare som snart är tillbaka, med datum.", group: "training", two: "wide" },
  { card: "load", label: "Belastning", body: "Hur mycket spelarna har tränat och spelat.", group: "training", two: "wide" },
  // Match
  { card: "match", label: "Matcher", body: "Senaste resultaten och nästa match.", group: "match", two: "wide" },
  { card: "nextOpponent", label: "Nästa motståndare", body: "Datum, spelstil, spelare att se upp med och scoutens bedömning.", group: "match", two: "tall" },
  // Tabell
  { card: "table", label: "Tabell", body: "Var laget ligger, med lagen närmast över och under.", group: "table", two: "tall" },
  // Identitet och Säsong
  { card: "club", label: "Klubben", body: "Hur långt identiteten och kravprofilen har kommit.", group: "playingIdea", two: "wide", also: ["season"] },
  // Styrelse
  { card: "board", label: "Styrelsen", body: "Nästa möte, beslut och det som är på gång.", group: "board", two: "wide" },
  { card: "meetings", label: "Möten", body: "Kommande möten och det senaste protokollet.", group: "board", two: "wide" },
  { card: "decisions", label: "Beslut", body: "Öppna och sena beslut.", group: "board", two: "wide" },
  { card: "wheel", label: "Årshjul", body: "Årets viktiga datum runt hjulet.", group: "board", two: "wide" },
  { card: "upcoming", label: "Närmaste", body: "Det som händer de närmaste månaderna.", group: "board", two: "tall" },
  // Ekonomi
  { card: "finance", label: "Budget", body: "Intäkter och kostnader mot budget.", group: "finance", two: "wide" },
  { card: "cash", label: "Kassan", body: "Hur mycket pengar klubben har, månad för månad.", group: "finance", two: "wide" },
  { card: "toBook", label: "Att bokföra", body: "Poster som väntar på kvitto eller bokföring.", group: "finance", two: "wide" },
  { card: "deviations", label: "Budget mot utfall", body: "De rader som avviker mest från budgeten.", group: "finance", two: "wide" },
  { card: "sponsors", label: "Sponsorer", body: "Sponsoravtal och belopp.", group: "finance", two: "wide" },
  { card: "entries", label: "Senaste poster", body: "De senaste intäkterna och kostnaderna.", group: "finance", two: "wide" },
  // Marknadsföring
  { card: "posts", label: "Veckans inlägg", body: "Vad som ska ut och vad som har publicerats.", group: "marketing", two: "wide" },
  { card: "comments", label: "Kommentarer", body: "Kommentarer som väntar på svar.", group: "marketing", two: "wide" },
  { card: "stats", label: "Statistik", body: "Räckvidd och gillningar på inläggen.", group: "marketing", two: "wide" },
  { card: "sponsorNames", label: "Sponsornamn", body: "Klubbens sponsorer, bara namnen.", group: "marketing", two: "wide" },
];

const BY_CARD = new Map(CARD_CATALOG.map((entry) => [entry.card, entry]));

export function catalogEntry(card: HomeCardId): CatalogEntry | undefined {
  return BY_CARD.get(card);
}

/** The cards a member may put on Hem: those of the pages in their menu. */
export function catalogFor(menu: readonly MenuItem[]): CatalogEntry[] {
  return CARD_CATALOG.filter((entry) => menu.includes(entry.group) || (entry.also ?? []).some((item) => menu.includes(item)));
}

/** The size a card has with two places. */
export function twoSize(card: HomeCardId): Exclude<HomeSize, "small"> {
  return BY_CARD.get(card)?.two ?? "wide";
}

/** The computer's Hem: three columns, two rows. */
export const GRID_COLUMNS = 3;
export const GRID_ROWS = 2;
export const GRID_PLACES = GRID_COLUMNS * GRID_ROWS;

export type Placement = { slot: HomeSlot; column: number; row: number };

/**
 * Where each card lands, the way the browser's grid places them (row by row,
 * filling holes): null when the cards don't fit in three columns and two rows.
 */
export function placeSlots(slots: readonly HomeSlot[]): Placement[] | null {
  const taken: boolean[][] = Array.from({ length: GRID_ROWS }, () => Array(GRID_COLUMNS).fill(false));
  const placed: Placement[] = [];
  for (const slot of slots) {
    const w = slot.size === "wide" ? 2 : 1;
    const h = slot.size === "tall" ? 2 : 1;
    let spot: { row: number; column: number } | null = null;
    search: for (let row = 0; row + h <= GRID_ROWS; row++) {
      for (let column = 0; column + w <= GRID_COLUMNS; column++) {
        let free = true;
        for (let r = row; r < row + h && free; r++) for (let c = column; c < column + w && free; c++) free = !taken[r][c];
        if (free) {
          spot = { row, column };
          break search;
        }
      }
    }
    if (!spot) return null;
    for (let r = spot.row; r < spot.row + h; r++) for (let c = spot.column; c < spot.column + w; c++) taken[r][c] = true;
    placed.push({ slot, ...spot });
  }
  return placed;
}

export function fitsGrid(slots: readonly HomeSlot[]): boolean {
  return placeSlots(slots) !== null;
}

/** How many of the six places the cards take. */
export function placesUsed(slots: readonly HomeSlot[]): number {
  return slots.reduce((sum, s) => sum + (s.size === "small" ? 1 : 2), 0);
}

/**
 * A saved Hem as it may be shown now: cards the member no longer sees are left
 * out (a role or a club feature can change), and anything that isn't a card
 * of the list, or a card twice, is dropped. Null when nothing is left, or the
 * cards don't fit: Hem then shows the role's own cards.
 */
export function cleanLayout(raw: unknown, menu: readonly MenuItem[]): HomeSlot[] | null {
  if (!Array.isArray(raw)) return null;
  const allowed = new Set(catalogFor(menu).map((entry) => entry.card));
  const seen = new Set<HomeCardId>();
  const slots: HomeSlot[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { card, size } = item as { card?: unknown; size?: unknown };
    if (typeof card !== "string" || !allowed.has(card as HomeCardId) || seen.has(card as HomeCardId)) continue;
    if (size !== "small" && size !== "wide" && size !== "tall") continue;
    const id = card as HomeCardId;
    slots.push({ card: id, size });
    seen.add(id);
  }
  return slots.length > 0 && fitsGrid(slots) ? slots : null;
}

/** The saved row's key for a role's Hem; 'default' for a member without a staff role. */
export function layoutArea(area: string | null | undefined): string {
  return area && /^[a-z]{1,20}$/.test(area) ? area : "default";
}

/**
 * The cards made to fit Hem's six places, for a phone where sizes can't be
 * seen (every card is one tile there): when they don't fit, cards with two
 * places become one, from the last one up, until they do. Null with more
 * than six cards. `shrunk` names the cards that changed size.
 */
export function fitByShrinking(slots: readonly HomeSlot[]): { slots: HomeSlot[]; shrunk: HomeCardId[] } | null {
  const next = [...slots];
  const shrunk: HomeCardId[] = [];
  for (let i = next.length - 1; !fitsGrid(next); i--) {
    if (i < 0) return null;
    if (next[i].size !== "small") {
      next[i] = { card: next[i].card, size: "small" };
      shrunk.push(next[i].card);
    }
  }
  return { slots: next, shrunk };
}

/**
 * On a phone the tiles go two by two. Närmaste (the board's) fills the last
 * row on its own; otherwise, with an odd number, the last tile fills its row,
 * so no gap is left (TJ: tiles side by side look even).
 */
export function phoneFillsRow(shown: readonly { card: string }[], i: number): boolean {
  if (shown[i]?.card === "upcoming") return true;
  return i === shown.length - 1 && shown.length % 2 === 1 && !shown.some((s) => s.card === "upcoming");
}
