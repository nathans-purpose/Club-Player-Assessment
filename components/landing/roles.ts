// The roles in a club and what each of them does in Regia today, for the
// public start page. Only what the app can do now: no plans, no promises.
// Each role has a real screenshot of the demo club (made-up players) in
// public/startsida/.

export type LandingRole = {
  key: string;
  name: string;
  points: string[];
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
    points: [
      "Beskriver spelet och vad varje position kräver.",
      "Bedömer spelarna i telefonen.",
      "Ställer upp laget och ritar på taktiktavlan.",
    ],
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
    points: [
      "Ser truppen per position, ålder och nivå.",
      "Planerar hur många ni behöver per position kommande säsonger.",
      "Bestämmer med tränarna vilka spelare som stannar.",
    ],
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
    points: [
      "Skriver klubbens linje: ambition, mål och ekonomi.",
      "Väljer vad som bara styrelsen ser.",
      "Följer truppen, scoutingen och säsongen.",
    ],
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
    points: [
      "Följer spelare utanför truppen, från upptäckt till aktuell för värvning.",
      "Skriver rapporter mot positionens krav.",
      "Rapporterar om motståndaren live under match.",
    ],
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
    points: [
      "Utvärderar matcherna mot spelidén.",
      "Ser hur spelarna klarar olika sorters motstånd över säsongen.",
    ],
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
    name: "Fys och medicin",
    points: [
      "Registrerar närvaro och fystester.",
      "Anger vem som är spelbar, utan att ange varför.",
    ],
    shot: {
      name: "fys",
      alt: "Fys och tillgänglighet: vem som är spelbar, träning, matcher och fysiska värden per spelare.",
      device: "macbook",
      width: 1920,
      height: 1200,
    },
  },
];
