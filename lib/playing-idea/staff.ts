// Staff roles and the parts of the playing idea. Mirrors the database:
// staff_roles.area / level and part_writer_areas() in
// supabase/migrations/20261221000000_playing_idea.sql.

export const STAFF_AREAS = [
  "board",
  "sporting",
  "coaching",
  "goalkeeping",
  "fitness",
  "analysis",
  "scouting",
  "medical",
  "other",
] as const;
export type StaffArea = (typeof STAFF_AREAS)[number];

export function isStaffArea(value: unknown): value is StaffArea {
  return typeof value === "string" && (STAFF_AREAS as readonly string[]).includes(value);
}

export const STAFF_AREA_LABELS: Record<StaffArea, string> = {
  board: "Klubbens linje (styrelse)",
  sporting: "Truppen (sportchef)",
  coaching: "Spelet (tränare)",
  goalkeeping: "Målvakter",
  fitness: "Fysik",
  analysis: "Analys",
  scouting: "Scouting",
  medical: "Tillgänglighet (medicin)",
  other: "Övrigt",
};

export const STAFF_LEVELS = [1, 2, 3] as const;
export type StaffLevel = (typeof STAFF_LEVELS)[number];

export function isStaffLevel(value: unknown): value is StaffLevel {
  return value === 1 || value === 2 || value === 3;
}

export const STAFF_LEVEL_LABELS: Record<StaffLevel, string> = {
  1: "Nivå 1 · styrelse",
  2: "Nivå 2 · sportchef",
  3: "Nivå 3 · tränare och stab",
};

export type StaffRole = {
  id: string;
  key: string | null;
  name: string;
  level: StaffLevel;
  area: StaffArea;
};

/** What a built-in role does, shown when inviting and in settings. */
export const STAFF_ROLE_DESCRIPTIONS: Record<string, string> = {
  board: "Klubbens linje: ambition, ungt eller erfaret, egna produkter, mål och ekonomi.",
  sporting_director: "Truppen: ålder, bredd per position, egna eller värvade.",
  scout: "Ser truppen och spelet, för att leta spelare som passar.",
  head_coach: "Spelet: med och utan boll, omställningar, fasta situationer, formation och roller.",
  assistant_coach: "Spelet, tillsammans med huvudtränaren.",
  goalkeeper_coach: "Målvaktens roll och uppspel.",
  fitness_coach: "Den fysiska profilen: tempo, snabbhet, uthållighet, styrka.",
  analyst: "Läser spelet och den fysiska profilen.",
  medical: "Ser inget av identiteten som standard.",
};

export const PARTS = ["club_line", "goals", "finance", "squad", "game", "physical"] as const;
export type Part = (typeof PARTS)[number];

export function isPart(value: unknown): value is Part {
  return typeof value === "string" && (PARTS as readonly string[]).includes(value);
}

export const PART_LABELS: Record<Part, string> = {
  club_line: "Klubbens linje",
  goals: "Mål och ambition",
  finance: "Ekonomi",
  squad: "Truppen",
  game: "Spelet",
  physical: "Fysisk profil",
};

/** Which staff areas write each part. */
export const PART_WRITERS: Record<Part, readonly StaffArea[]> = {
  club_line: ["board"],
  goals: ["board"],
  finance: ["board"],
  squad: ["sporting"],
  game: ["coaching", "goalkeeping"],
  physical: ["fitness", "coaching"],
};

export function canWritePart(area: StaffArea | null | undefined, part: Part): boolean {
  return Boolean(area && PART_WRITERS[part].includes(area));
}

/** Like the database's can_write_answer(): the goalkeeper coach only writes the goalkeeper's questions. */
export function canWriteAnswer(area: StaffArea | null | undefined, questionKey: string): boolean {
  const part = questionKey.split(".")[0];
  if (!isPart(part) || !canWritePart(area, part)) return false;
  if (area !== "goalkeeping") return true;
  return questionKey.startsWith("game.gk_") || questionKey === "game.role.gk";
}

/**
 * Who may see an answer the author keeps to higher levels: null follows the
 * matrix; 1 = level 1 only; 2 = levels 1 and 2. An author can only pick levels
 * at or above their own, so they always read their own answers.
 */
export type MaxLevel = 1 | 2 | null;

export function maxLevelChoices(authorLevel: StaffLevel): MaxLevel[] {
  if (authorLevel === 1) return [null, 2, 1];
  if (authorLevel === 2) return [null, 2];
  return [null];
}

export const MAX_LEVEL_LABELS: Record<"null" | "1" | "2", string> = {
  null: "Som klubben har bestämt",
  2: "Bara nivå 1 och 2",
  1: "Bara nivå 1",
};

/** URL segments for the parts, in the order they are shown. */
export const PART_SLUGS: Record<Part, string> = {
  club_line: "klubbens-linje",
  goals: "mal",
  finance: "ekonomi",
  squad: "truppen",
  game: "spelet",
  physical: "fysik",
};

export function partFromSlug(slug: string): Part | undefined {
  return (Object.entries(PART_SLUGS) as [Part, string][]).find(([, s]) => s === slug)?.[0];
}

/** Whether a role may read a part: its writers always may, others need a rule in the matrix. */
export function canReadPart(role: StaffRole | null, part: Part, rules: Record<Part, string[]>): boolean {
  if (!role) return false;
  return canWritePart(role.area, part) || rules[part].includes(role.id);
}
