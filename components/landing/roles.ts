// The roles in a club, each with its part of the app, for the public start
// page.
// Each role has a real screenshot of the demo club (made-up players) in
// public/startsida/.

export type LandingRole = {
  key: string;
  name: string;
  shot: {
    name: string;
    alt: string;
    device: "macbook" | "iphone";
    width: number;
    height: number;
  };
};

export const LANDING_ROLES: LandingRole[] = [
  {
    key: "coach",
    name: "Tränare",
    shot: {
      name: "taktik",
      alt: "Taktik: uppställning på planen och spelarnas roller i en tabell.",
      device: "macbook",
      width: 1920,
      height: 1200,
    },
  },
  {
    key: "sporting",
    name: "Sportchef",
    shot: {
      name: "datahub",
      alt: "Datahub: truppen på planen, lagets profil i ett diagram och fakta om truppen.",
      device: "macbook",
      width: 1920,
      height: 1200,
    },
  },
  {
    key: "board",
    name: "Styrelse",
    shot: {
      name: "spelide",
      alt: "Spelidé: klubbens linje, truppen, spelet och den fysiska profilen, var för sig.",
      device: "macbook",
      width: 1920,
      height: 1200,
    },
  },
  {
    key: "scout",
    name: "Scout",
    shot: {
      name: "scouting",
      alt: "Scouting: spelare utanför truppen på en tavla, från upptäckt till aktuell för värvning.",
      device: "macbook",
      width: 1920,
      height: 1200,
    },
  },
  {
    key: "analyst",
    name: "Analytiker",
    shot: {
      name: "matcher",
      alt: "Match: säsongens matcher med motståndarens spelstil, alla utvärderade.",
      device: "macbook",
      width: 1920,
      height: 1200,
    },
  },
  {
    key: "fitness",
    name: "Fys & medicin",
    shot: {
      name: "fys",
      alt: "Fys och tillgänglighet: vem som är spelbar, träning, matcher och fysiska värden per spelare.",
      device: "macbook",
      width: 1920,
      height: 1200,
    },
  },
];
