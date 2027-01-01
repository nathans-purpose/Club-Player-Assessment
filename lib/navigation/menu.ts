// The club's side menu: which pages a member sees first, by staff role.
// Pages a role doesn't work with are not hidden from admins, they move to
// "Fler sidor". Reading rights are still decided by the pages and the
// database; this only decides what the menu shows.

import type { StaffArea } from "@/lib/playing-idea/staff";
import { ALL_FEATURES, isMenuItemOff, type ClubFeature } from "@/lib/settings/features";

export const MENU_ITEMS = [
  "home",
  "notices",
  // Meddelanden (TJ, 2026-12-28): messages between the club's staff, for every role.
  "messages",
  // Kalender (TJ, 2026-12-26): the month for every role, with what the role may see.
  "calendar",
  // The board's own part: meetings, decisions, year wheel. Right after
  // Notiser, as it is the board's daily work. Ekonomi is an item of its own
  // (TJ, 2026-12-24), for the board only.
  "board",
  "finance",
  // Personal: the club's staff in one list (TJ, 2026-12-24), read like Styrelse.
  "staff",
  "squad",
  "datahub",
  "tactics",
  "scouting",
  "training",
  "match",
  // The league and cup tables (TJ, 2026-12-24): an optional part, for every role.
  "table",
  "playingIdea",
  "season",
  // Marknadsföring (TJ, 2026-12-25): the club's Instagram, for admins, the board and the Marknadsansvarig.
  "marketing",
] as const;
export type MenuItem = (typeof MENU_ITEMS)[number];

/** Shown as icons in the top bar, opening over the page, not as pages in the menu (TJ, 2026-12-28). */
export const TOP_BAR_ITEMS: readonly MenuItem[] = ["notices", "messages"];

/** Where each item leads, under /klubb/[clubId]/. */
export const MENU_PATHS: Record<MenuItem, string> = {
  home: "hem",
  notices: "notiser",
  messages: "meddelanden",
  calendar: "kalender",
  // The squad list is Trupp's first page.
  squad: "trupp",
  datahub: "datahub",
  tactics: "taktik",
  scouting: "scouting",
  training: "fys",
  match: "matcher",
  table: "tabell",
  board: "styrelse",
  finance: "ekonomi",
  staff: "personal",
  playingIdea: "spelide",
  season: "sasong",
  marketing: "marknadsforing",
};

/** Other pages that belong to an item, so the item stays marked there: Bedöm spelare, Fastställ truppen and Ålder och kontrakt are part of Trupp. */
export const MENU_ALSO: Partial<Record<MenuItem, readonly string[]>> = {
  squad: ["spelare", "faststall", "alder"],
};

export const MENU_LABELS: Record<MenuItem, string> = {
  home: "Hem",
  notices: "Notiser",
  messages: "Meddelanden",
  calendar: "Kalender",
  squad: "Trupp",
  datahub: "Datahub",
  tactics: "Taktik",
  scouting: "Scouting",
  training: "Träning",
  match: "Match",
  table: "Tabell",
  board: "Styrelse",
  finance: "Ekonomi",
  staff: "Personal",
  playingIdea: "Identitet",
  season: "Säsong",
  marketing: "Marknadsföring",
};

/** A page under a menu item: the same pages as the tabs on the item's own pages. */
export type MenuSubPage = {
  /** Under /klubb/[clubId]/; may end in a query, e.g. "datahub?flik=data". */
  path: string;
  /** The text key the page's own tab uses, so an edited text changes in both places. */
  key: string;
  label: string;
};

/**
 * The pages under each item, shown in the menu below the item (TJ, 2026-12-24):
 * a page can be chosen straight from the menu as well as from the tabs on the
 * page. Same order and names as the tabs.
 */
export const MENU_SUBPAGES: Partial<Record<MenuItem, readonly MenuSubPage[]>> = {
  board: [
    { path: "styrelse", key: "board.tab.meetings", label: "Möten" },
    { path: "styrelse/beslut", key: "board.tab.decisions", label: "Beslut" },
    { path: "styrelse/arshjul", key: "board.tab.year", label: "Årshjul" },
    { path: "styrelse/aret", key: "board.tab.summary", label: "Året i korthet" },
  ],
  finance: [
    { path: "ekonomi", key: "board.finance.viewOverview", label: "Översikt" },
    { path: "ekonomi?vy=budget", key: "board.finance.viewBudget", label: "Budget" },
    { path: "ekonomi?vy=poster", key: "board.finance.viewEntries", label: "Poster" },
    { path: "ekonomi/kassa", key: "board.finance.viewCash", label: "Kassan" },
    { path: "ekonomi/sponsorer", key: "board.finance.viewSponsors", label: "Sponsorer" },
    { path: "ekonomi/prognos", key: "board.finance.viewForecast", label: "Prognos" },
  ],
  squad: [
    { path: "trupp", key: "squad.tab.list", label: "Truppen" },
    { path: "spelare", key: "squad.tab.assess", label: "Bedöm spelare" },
    { path: "faststall", key: "squad.tab.confirm", label: "Fastställ truppen" },
    { path: "trupp/tillganglighet", key: "squad.tab.availability", label: "Tillgänglighet" },
    { path: "trupp/franvarohistorik", key: "squad.tab.absenceHistory", label: "Frånvarohistorik" },
    { path: "alder", key: "squad.tab.details", label: "Ålder och kontrakt" },
  ],
  datahub: [
    { path: "datahub", key: "overview.tab.overview", label: "Planen och laget" },
    { path: "datahub?flik=data", key: "overview.tab.data", label: "Data" },
  ],
  tactics: [
    { path: "taktik", key: "tactics.tabLineup", label: "Laguppställning" },
    { path: "taktik?flik=tavla", key: "tactics.tabBoard", label: "Taktiktavla" },
  ],
  scouting: [
    { path: "scouting", key: "scouting.tab.board", label: "Spelare" },
    { path: "scouting/uppdrag", key: "scouting.tab.assignments", label: "Uppdrag" },
    { path: "scouting/rapporter", key: "scouting.tab.reports", label: "Rapporter" },
    { path: "scouting/onskelista", key: "scouting.tab.wishlist", label: "Önskelista" },
    { path: "scouting/planering", key: "scouting.tab.plan", label: "Kommande säsonger" },
  ],
  training: [
    { path: "fys", key: "fitness.tab.overview", label: "Översikt" },
    { path: "fys/plan", key: "fitness.tab.plan", label: "Träningsplan" },
    { path: "fys/narvaro", key: "fitness.tab.attendance", label: "Närvaro" },
    { path: "fys/fystest", key: "fitness.tab.tests", label: "Fystest" },
    { path: "fys/tillganglighet", key: "fitness.tab.availability", label: "Tillgänglighet" },
    { path: "fys/franvarohistorik", key: "fitness.tab.absenceHistory", label: "Frånvarohistorik" },
  ],
  match: [
    { path: "matcher", key: "matches.tab.list", label: "Matcher" },
    { path: "matcher/monster", key: "matches.tab.patterns", label: "Mönster över säsongen" },
    { path: "matcher/motstandare", key: "matches.tab.opponents", label: "Motståndare" },
  ],
  marketing: [
    { path: "marknadsforing", key: "marketing.tab.new", label: "Nytt inlägg" },
    { path: "marknadsforing/kommentarer", key: "marketing.tab.comments", label: "Kommentarer" },
    { path: "marknadsforing/planerat", key: "marketing.tab.planned", label: "Planerat" },
    { path: "marknadsforing/statistik", key: "marketing.tab.stats", label: "Statistik" },
  ],
};

/**
 * Which of an item's pages is open: the one whose path matches the address
 * most closely (Beslut on /styrelse/beslut, Möten on /styrelse/moten/…), with
 * its query too (Data on /datahub?flik=data). Null when none matches.
 */
export function currentSubPage(
  subs: readonly { path: string }[],
  base: string,
  pathname: string,
  search: URLSearchParams,
): number | null {
  let best: number | null = null;
  let bestScore = -1;
  subs.forEach((sub, i) => {
    const [path, query = ""] = sub.path.split("?");
    const href = `${base}/${path}`;
    if (pathname !== href && !pathname.startsWith(`${href}/`)) return;
    const wanted = [...new URLSearchParams(query)];
    if (!wanted.every(([k, v]) => search.get(k) === v)) return;
    const score = path.length * 10 + wanted.length;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/** Items that belong to the club as a whole rather than the daily work; shown under "Klubben". */
export const CLUB_ITEMS: readonly MenuItem[] = ["playingIdea", "season", "marketing"];

// What each role works with. Coaches (and roles without an area) see everything.
const BY_AREA: Record<StaffArea, readonly MenuItem[]> = {
  // The board's menu is its own work (TJ, 2026-12-23): the squad in numbers stays, the daily sporting pages go.
  // Tabell is for everyone in the club, the board too (TJ, 2026-12-24).
  board: ["home", "notices", "messages", "calendar", "board", "finance", "staff", "datahub", "table", "playingIdea", "season", "marketing"],
  sporting: ["home", "notices", "messages", "calendar", "squad", "datahub", "tactics", "scouting", "match", "table", "playingIdea", "season"],
  coaching: MENU_ITEMS,
  // Rekryteringsteam (scouts and analysts, TJ 2026-12-24): coming opponents and match evaluations live under Match.
  scouting: ["home", "notices", "messages", "calendar", "squad", "datahub", "tactics", "scouting", "match", "table", "playingIdea"],
  medical: ["home", "notices", "messages", "calendar", "training", "table"],
  // Ekonom: the budget under Ekonomi (canSeeFinance) and the club's line.
  finance: ["home", "notices", "messages", "calendar", "finance", "table", "playingIdea"],
  // Marknadsansvarig: the club's Instagram, the matches and the club's line.
  marketing: ["home", "notices", "messages", "calendar", "marketing", "match", "table", "playingIdea"],
  other: MENU_ITEMS,
};

export type Menu = { main: MenuItem[]; more: MenuItem[] };

export function clubMenu({
  area,
  areas,
  isAdmin,
  hasTeam,
  canScout,
  canReadBoard = false,
  canSeeFinance = false,
  canMarket = false,
  features = ALL_FEATURES,
}: {
  /** One role's area. */
  area?: StaffArea | null;
  /** Every area of a person with several roles (TJ, 2026-12-25): the menu holds what each role works with. Wins over area. */
  areas?: readonly StaffArea[];
  isAdmin: boolean;
  hasTeam: boolean;
  /** staffAccess().scouting: scouted players are closed to everyone else in the database. */
  canScout: boolean;
  /**
   * Styrelse and Personal are the board's, plus roles the club lets read them. They never move
   * to "Fler sidor": being admin gives no access to it.
   */
  canReadBoard?: boolean;
  /** Ekonomi: the board's own members and the Ekonom, never a reader of Styrelse or an admin. */
  canSeeFinance?: boolean;
  /** Marknadsföring: admins, the board and the Marknadsansvarig (can_manage_marketing()). */
  canMarket?: boolean;
  /** The parts the club has chosen to use (Inställningar › Funktioner). A part that is off is gone for everyone. */
  features?: readonly ClubFeature[];
}): Menu {
  // Datahub, Taktik, Scouting, Träning and Match need a team; Scouting also needs the right to scout.
  const exists = (item: MenuItem) =>
    !isMenuItemOff(item, features) &&
    (item === "board" || item === "staff" ? canReadBoard : item === "finance" ? canSeeFinance : item === "marketing" ? canMarket : true) &&
    (item === "scouting" ? hasTeam && canScout : item === "training" || item === "match" || item === "tactics" || item === "datahub" || item === "table" ? hasTeam : true);
  const held = areas?.length ? areas : area ? [area] : [];
  const mine = new Set<MenuItem>(held.length ? held.flatMap((a) => BY_AREA[a]) : MENU_ITEMS);
  // A reader of Styrelse (e.g. the sporting director) has it in the menu too.
  if (canReadBoard) {
    mine.add("board");
    mine.add("staff");
  }
  if (canSeeFinance) mine.add("finance");
  const main = MENU_ITEMS.filter((item) => exists(item) && mine.has(item));
  const more = isAdmin ? MENU_ITEMS.filter((item) => exists(item) && !mine.has(item)) : [];
  return { main, more };
}
