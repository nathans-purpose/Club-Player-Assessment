// The club's side menu: which pages a member sees first, by staff role.
// Pages a role doesn't work with are not hidden from admins, they move to
// "Fler sidor". Reading rights are still decided by the pages and the
// database; this only decides what the menu shows.

import type { StaffArea } from "@/lib/playing-idea/staff";
import { ALL_FEATURES, isMenuItemOff, type ClubFeature } from "@/lib/settings/features";

export const MENU_ITEMS = [
  "home",
  "notices",
  // The board's own part: meetings, decisions, year wheel, finances. Right
  // after Notiser, as it is the board's daily work.
  "board",
  "squad",
  "datahub",
  "tactics",
  "scouting",
  "training",
  "match",
  "playingIdea",
  "season",
] as const;
export type MenuItem = (typeof MENU_ITEMS)[number];

/** Where each item leads, under /klubb/[clubId]/. */
export const MENU_PATHS: Record<MenuItem, string> = {
  home: "hem",
  notices: "notiser",
  // The squad list is Trupp's first page.
  squad: "trupp",
  datahub: "datahub",
  tactics: "taktik",
  scouting: "scouting",
  training: "fys",
  match: "matcher",
  board: "styrelse",
  playingIdea: "spelide",
  season: "sasong",
};

/** Other pages that belong to an item, so the item stays marked there: Bedöm spelare, Fastställ truppen and Ålder och kontrakt are part of Trupp. */
export const MENU_ALSO: Partial<Record<MenuItem, readonly string[]>> = {
  squad: ["spelare", "faststall", "alder"],
};

export const MENU_LABELS: Record<MenuItem, string> = {
  home: "Hem",
  notices: "Notiser",
  squad: "Trupp",
  datahub: "Datahub",
  tactics: "Taktik",
  scouting: "Scouting",
  training: "Träning",
  match: "Match",
  board: "Styrelse",
  playingIdea: "Spelidé",
  season: "Säsong",
};

/** Items that belong to the club as a whole rather than the daily work; shown under "Klubben". */
export const CLUB_ITEMS: readonly MenuItem[] = ["playingIdea", "season"];

// What each role works with. Coaches (and roles without an area) see everything.
const BY_AREA: Record<StaffArea, readonly MenuItem[]> = {
  // The board's menu is its own work (TJ, 2026-12-23): the squad in numbers stays, the daily sporting pages go.
  board: ["home", "notices", "board", "datahub", "playingIdea", "season"],
  sporting: ["home", "notices", "squad", "datahub", "tactics", "scouting", "match", "playingIdea", "season"],
  coaching: MENU_ITEMS,
  goalkeeping: ["home", "notices", "squad", "datahub", "tactics", "training", "match", "playingIdea"],
  fitness: ["home", "notices", "squad", "datahub", "training", "match", "playingIdea"],
  analysis: ["home", "notices", "squad", "datahub", "tactics", "match", "playingIdea"],
  // Scouts also watch coming opponents, which lives under Match.
  scouting: ["home", "notices", "squad", "datahub", "scouting", "match", "playingIdea"],
  medical: ["home", "notices", "training"],
  other: MENU_ITEMS,
};

export type Menu = { main: MenuItem[]; more: MenuItem[] };

export function clubMenu({
  area,
  isAdmin,
  hasTeam,
  canScout,
  canReadBoard = false,
  features = ALL_FEATURES,
}: {
  area: StaffArea | null;
  isAdmin: boolean;
  hasTeam: boolean;
  /** staffAccess().scouting: scouted players are closed to everyone else in the database. */
  canScout: boolean;
  /**
   * Styrelse is the board's, plus roles the club lets read it. It never moves
   * to "Fler sidor": being admin gives no access to it.
   */
  canReadBoard?: boolean;
  /** The parts the club has chosen to use (Inställningar › Funktioner). A part that is off is gone for everyone. */
  features?: readonly ClubFeature[];
}): Menu {
  // Datahub, Taktik, Scouting, Träning and Match need a team; Scouting also needs the right to scout.
  const exists = (item: MenuItem) =>
    !isMenuItemOff(item, features) &&
    (item === "board" ? canReadBoard : true) &&
    (item === "scouting" ? hasTeam && canScout : item === "training" || item === "match" || item === "tactics" || item === "datahub" ? hasTeam : true);
  const mine = new Set<MenuItem>(area ? BY_AREA[area] : MENU_ITEMS);
  // A reader of Styrelse (e.g. the sporting director) has it in the menu too.
  if (canReadBoard) mine.add("board");
  const main = MENU_ITEMS.filter((item) => exists(item) && mine.has(item));
  const more = isAdmin ? MENU_ITEMS.filter((item) => exists(item) && !mine.has(item)) : [];
  return { main, more };
}
