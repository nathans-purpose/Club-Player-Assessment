// The optional parts of the app a club can choose. Trupp, Hem, Notiser and
// Identitet are the core and always there; the parts below can be turned off
// when the club has nobody doing that work, and on again later. Turning a part
// off only hides it: saved data stays (clubs.features).

import type { MenuItem } from "@/lib/navigation/menu";

export const CLUB_FEATURES = ["tactics", "scouting", "training", "match", "table", "season", "marketing"] as const;
export type ClubFeature = (typeof CLUB_FEATURES)[number];

/**
 * The parts existing clubs have, and new clubs until they choose: all but
 * Tabell, which needs a key from Svenska Fotbollförbundet and is off until an
 * admin turns it on (TJ, 2026-12-24).
 */
export const ALL_FEATURES: readonly ClubFeature[] = CLUB_FEATURES.filter((f) => f !== "table");

/** The menu item each part adds. */
export const FEATURE_MENU_ITEM: Record<ClubFeature, MenuItem> = {
  tactics: "tactics",
  scouting: "scouting",
  training: "training",
  match: "match",
  table: "table",
  season: "season",
  marketing: "marketing",
};

export function isClubFeature(value: unknown): value is ClubFeature {
  return typeof value === "string" && (CLUB_FEATURES as readonly string[]).includes(value);
}

/** Known parts only, in the standard order, each once. Unknown values from the database or a form are dropped. */
export function parseFeatures(values: readonly unknown[] | null | undefined): ClubFeature[] {
  const chosen = new Set((values ?? []).filter(isClubFeature));
  return CLUB_FEATURES.filter((f) => chosen.has(f));
}

/** Is this menu item turned off by the club's choice of parts? Core items never are. */
export function isMenuItemOff(item: MenuItem, features: readonly ClubFeature[]): boolean {
  const feature = CLUB_FEATURES.find((f) => FEATURE_MENU_ITEM[f] === item);
  return feature !== undefined && !features.includes(feature);
}

/** How each part is presented when the club chooses: who it suits and what it gives. */
export const FEATURE_COPY: Record<ClubFeature, { title: string; who: string; body: string; menuLabel: string }> = {
  tactics: {
    title: "Taktik",
    who: "För tränare som vill ta ut laget och visa hur ni spelar",
    body: "Laguppställning med roller och avbytare utifrån identiteten, och en taktiktavla där ni ritar löpningar, passningar och ytor steg för steg.",
    menuLabel: "Taktik",
  },
  scouting: {
    title: "Scouting",
    who: "För klubbar med någon som letar spelare",
    body: "En tavla med spelare utanför truppen, scoutrapporter mot er kravprofil och planering av kommande säsonger.",
    menuLabel: "Scouting",
  },
  training: {
    title: "Träning och fys",
    who: "För klubbar som följer upp träning och fys, med eller utan medicinskt ansvarig",
    body: "Träningsnärvaro, fystester, vilka spelare som är spelbara och ålder i truppen.",
    menuLabel: "Träning",
  },
  match: {
    title: "Matcher",
    who: "För klubbar med rekryteringsteam eller en tränare som följer upp matcher",
    body: "Utvärdera varje match mot identiteten, betyg per spelare och mönster mot olika typer av motståndare.",
    menuLabel: "Match",
  },
  table: {
    title: "Tabell",
    who: "För lag som spelar i en serie eller cup hos Svenska Fotbollförbundet",
    body: "Serie- och cuptabellen hämtas automatiskt med en nyckel som föreningen får gratis från förbundet. Syns för alla i klubben, även styrelsen.",
    menuLabel: "Tabell",
  },
  season: {
    title: "Säsong",
    who: "För ledare och styrelse som utvärderar och planerar",
    body: "Ledarnas utvärdering av säsongen, resultat, önskad trupp och värvningsmål inför nästa år.",
    menuLabel: "Säsong",
  },
  marketing: {
    title: "Marknadsföring",
    who: "För klubbar som lägger ut på Instagram",
    body: "Gör inlägg, karuseller, reels och stories på datorn och se dem i en telefon innan de publiceras. Svara på kommentarer och planera veckans inlägg.",
    menuLabel: "Marknadsföring",
  },
};
