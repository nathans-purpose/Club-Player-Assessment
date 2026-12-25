// Injury and illness types with an approximate time away, to help medical
// staff guess when a player is back. Always a suggestion: the date can be
// changed, and every injury is different.
//
// Sources (checked 2026-12-25):
// - uefa: Ekstrand J et al. "Time before return to play for the most common
//   injuries in professional football: a 16-year follow-up of the UEFA Elite
//   Club Injury Study", Br J Sports Med 2020;54:421–426. Days absent, table 1:
//   `min`–`max` is the 25th–75th percentile (half of all cases fall inside),
//   `typical` the median. Professional players with full-time medical teams;
//   amateur and youth players are often away longer.
//   https://pmc.ncbi.nlm.nih.gov/articles/PMC7146935/
// - fa: The FA concussion guidelines (2023): without a medical team, earliest
//   return to match play is day 21, for adults and under-19s alike.
//   https://www.thefa.com/-/media/cfa/global/files/2023/the-fa-concussion-guidelines.ashx
// - fyss: FYSS, "Infektioner och idrott": cold without fever careful for 1–3
//   days; mononucleosis 4–6 weeks before contact sport.
//   https://www.fyss.se/wp-content/uploads/2018/02/9.-Infektioner-och-idrott.pdf
// - 1177: influenza 1–2 weeks, fever about a week; stomach flu 1–3 days plus at
//   least a day at home after the last symptom.
//   https://www.1177.se/Fakta-och-rad/Sjukdomar/Influensa  https://www.1177.se/magsjuka

export type InjuryKind = "injury" | "illness";
export type InjurySource = "uefa" | "fa" | "fyss" | "1177";

export type InjuryType = {
  key: string;
  label: string;
  kind: InjuryKind;
  group: string;
  /** Whether left/right makes sense. */
  sided: boolean;
  /** Approximate days away: a usual range and a typical value. */
  min: number;
  max: number;
  typical: number;
  source: InjurySource;
  /** Short extra advice shown with the time. */
  advice?: string;
};

export const INJURY_SOURCES: Record<InjurySource, { name: string; url: string }> = {
  uefa: {
    name: "UEFA:s skadestudie av elitklubbar (Ekstrand m.fl. 2020)",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7146935/",
  },
  fa: {
    name: "Engelska fotbollsförbundets riktlinjer för hjärnskakning (2023)",
    url: "https://www.thefa.com/-/media/cfa/global/files/2023/the-fa-concussion-guidelines.ashx",
  },
  fyss: {
    name: "FYSS, Infektioner och idrott",
    url: "https://www.fyss.se/wp-content/uploads/2018/02/9.-Infektioner-och-idrott.pdf",
  },
  "1177": { name: "1177", url: "https://www.1177.se/Fakta-och-rad/Sjukdomar/Influensa" },
};

const T = (
  key: string,
  label: string,
  group: string,
  min: number,
  max: number,
  typical: number,
  more: Partial<Pick<InjuryType, "kind" | "sided" | "source" | "advice">> = {},
): InjuryType => ({ key, label, group, min, max, typical, kind: "injury", sided: true, source: "uefa", ...more });

export const INJURY_TYPES: InjuryType[] = [
  T("hamstring_functional", "Baksida lår, sträckning (lätt)", "Muskel", 3, 7, 5),
  T("hamstring_structural", "Baksida lår, bristning", "Muskel", 7, 22, 13),
  T("quadriceps_functional", "Framsida lår, sträckning (lätt)", "Muskel", 2, 6, 4),
  T("quadriceps_structural", "Framsida lår, bristning", "Muskel", 7, 23, 13),
  T("calf_functional", "Vad, sträckning (lätt)", "Muskel", 2, 7, 4),
  T("calf_structural", "Vad, bristning", "Muskel", 8, 22, 13),
  T("groin_adductor", "Ljumske", "Muskel", 4, 15, 8),
  T("hip_flexor", "Höftböjare", "Muskel", 4, 18, 8),
  T("contusion", "Smäll eller lårkaka", "Muskel", 2, 7, 4),
  T("ankle_sprain", "Stukad fotled (utsida)", "Fot och fotled", 4, 18, 8),
  T("ankle_medial", "Fotled, insida", "Fot och fotled", 4, 15, 7),
  T("achilles", "Hälsena, ont", "Fot och fotled", 3, 15, 6),
  T("knee_mcl", "Knä, inre ledband", "Knä", 7, 36, 16),
  T("knee_lcl", "Knä, yttre ledband", "Knä", 6, 30, 13),
  T("knee_meniscus", "Menisk", "Knä", 19, 66, 36),
  T("knee_cartilage", "Knä, brosk", "Knä", 8, 62, 22),
  T("knee_acl", "Främre korsband", "Knä", 173, 238, 205, {
    advice: "Efter operation. Utanför elitfotbollen tar det ofta 9–12 månader.",
  }),
  T("patellar_tendon", "Knäskål, senan (hopparknä)", "Knä", 3, 16, 7),
  T("low_back", "Ländrygg", "Övrigt", 2, 8, 4, { sided: false }),
  T("concussion", "Hjärnskakning", "Huvud", 21, 28, 21, {
    sided: false,
    source: "fa",
    advice: "Inte match före dag 21 utan läkarteam. Stegvis tillbaka och bara utan symtom.",
  }),
  T("cold", "Förkylning utan feber", "Sjukdom", 1, 3, 2, {
    kind: "illness",
    sided: false,
    source: "fyss",
    advice: "Försiktigt de första dagarna. Vid feber gäller vila.",
  }),
  T("influenza", "Influensa eller feber", "Sjukdom", 7, 14, 7, {
    kind: "illness",
    sided: false,
    source: "1177",
    advice: "Vila så länge febern finns kvar, sedan stegvis.",
  }),
  T("stomach_flu", "Magsjuka", "Sjukdom", 2, 4, 3, {
    kind: "illness",
    sided: false,
    source: "1177",
    advice: "Hemma minst ett dygn efter sista symtomet.",
  }),
  T("mononucleosis", "Körtelfeber", "Sjukdom", 28, 42, 35, {
    kind: "illness",
    sided: false,
    source: "fyss",
    advice: "Ingen kontaktidrott förrän mjälten är normal, ofta 4–6 veckor.",
  }),
];

export const OTHER_TYPE = "other";

const byKey = new Map(INJURY_TYPES.map((t) => [t.key, t]));

export function injuryType(key: string): InjuryType | null {
  return byKey.get(key) ?? null;
}

export function isInjuryTypeKey(key: string): boolean {
  return key === OTHER_TYPE || byKey.has(key);
}

/** The type's name, or the own name the medical staff wrote. */
export function injuryLabel(typeKey: string, label: string | null): string {
  return injuryType(typeKey)?.label ?? label ?? "Annat";
}

/** "2–3 dagar", "1–3 veckor", "6–8 månader": rounded to what a coach plans with. */
export function formatDays(min: number, max: number): string {
  if (max <= 13) return min === max ? `${min} ${min === 1 ? "dag" : "dagar"}` : `${min}–${max} dagar`;
  if (max <= 70) {
    const a = Math.max(1, Math.round(min / 7));
    const b = Math.max(a, Math.round(max / 7));
    return a === b ? `${a} ${a === 1 ? "vecka" : "veckor"}` : `${a}–${b} veckor`;
  }
  const a = Math.max(1, Math.round(min / 30));
  const b = Math.max(a, Math.round(max / 30));
  return a === b ? `${a} månader` : `${a}–${b} månader`;
}

/** ISO date `days` after `from` (both YYYY-MM-DD). */
export function addDays(from: string, days: number): string {
  const d = new Date(`${from}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Players under 16 need a guardian's yes (IMY: from 16, as a rule, the player can consent). */
export function needsGuardian(birthYear: number | null, year: number): boolean | null {
  return birthYear === null ? null : year - birthYear < 16;
}

export const SIDE_LABELS = { left: "Vänster", right: "Höger" } as const;
export type Side = keyof typeof SIDE_LABELS;
