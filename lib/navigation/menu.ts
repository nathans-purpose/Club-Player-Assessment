// The club's side menu: which pages a member sees first, by staff role.
// Pages a role doesn't work with are not hidden from admins, they move to
// "Fler sidor". Reading rights are still decided by the pages and the
// database; this only decides what the menu shows.

import type { StaffArea } from "@/lib/playing-idea/staff";

export const MENU_ITEMS = [
  "home",
  "notices",
  "squad",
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
  squad: "spelare",
  scouting: "scouting",
  training: "fys",
  match: "matcher",
  playingIdea: "spelide",
  season: "sasong",
};

/** Other pages that belong to an item, so the item stays marked there: Lagbild is part of Trupp. */
export const MENU_ALSO: Partial<Record<MenuItem, readonly string[]>> = {
  squad: ["oversikt"],
};

export const MENU_LABELS: Record<MenuItem, string> = {
  home: "Hem",
  notices: "Notiser",
  squad: "Trupp",
  scouting: "Scouting",
  training: "Träning",
  match: "Match",
  playingIdea: "Spelidé",
  season: "Säsong",
};

/** Items that belong to the club as a whole rather than the daily work; shown under "Klubben". */
export const CLUB_ITEMS: readonly MenuItem[] = ["playingIdea", "season"];

// What each role works with. Coaches (and roles without an area) see everything.
const BY_AREA: Record<StaffArea, readonly MenuItem[]> = {
  board: ["home", "notices", "squad", "scouting", "playingIdea", "season"],
  sporting: ["home", "notices", "squad", "scouting", "match", "playingIdea", "season"],
  coaching: MENU_ITEMS,
  goalkeeping: ["home", "notices", "squad", "training", "match", "playingIdea"],
  fitness: ["home", "notices", "squad", "training", "match", "playingIdea"],
  analysis: ["home", "notices", "squad", "match", "playingIdea"],
  scouting: ["home", "notices", "squad", "scouting", "playingIdea"],
  medical: ["home", "notices", "training"],
  other: MENU_ITEMS,
};

export type Menu = { main: MenuItem[]; more: MenuItem[] };

export function clubMenu({
  area,
  isAdmin,
  hasTeam,
  canScout,
}: {
  area: StaffArea | null;
  isAdmin: boolean;
  hasTeam: boolean;
  /** staffAccess().scouting: scouted players are closed to everyone else in the database. */
  canScout: boolean;
}): Menu {
  // Scouting, Träning and Match need a team; Scouting also needs the right to scout.
  const exists = (item: MenuItem) =>
    item === "scouting" ? hasTeam && canScout : item === "training" || item === "match" ? hasTeam : true;
  const mine = new Set(area ? BY_AREA[area] : MENU_ITEMS);
  const main = MENU_ITEMS.filter((item) => exists(item) && mine.has(item));
  const more = isAdmin ? MENU_ITEMS.filter((item) => exists(item) && !mine.has(item)) : [];
  return { main, more };
}
