// Staff roles and the parts of the playing idea. Mirrors the database (writers: 20270110000000_identity_writers.sql):
// staff_roles.area / level and part_writer_areas() in
// supabase/migrations/20261221000000_playing_idea.sql.

export const STAFF_AREAS = [
  "board",
  "sporting",
  "coaching",
  "scouting",
  "medical",
  "finance",
  "marketing",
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
  scouting: "Rekrytering och analys",
  medical: "Tillgänglighet (medicin)",
  finance: "Ekonomi",
  marketing: "Marknadsföring",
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
  board: "Klubbens linje och mål: ambition, ungt eller erfaret, egna produkter. Ekonomin under Ekonomi.",
  sporting_director: "Truppen: ålder, bredd per position, egna eller värvade. Spelet och fysen tillsammans med tränarna.",
  recruitment: "Scouting och analys: letar spelare som passar, läser motståndare och utvärderar matcher.",
  head_coach: "Spelet: med och utan boll, omställningar, fasta situationer, formation och roller. Truppen med sportchefen.",
  assistant_coach: "Spelet och fysen tillsammans med huvudtränaren. Läser truppen.",
  medical: "Vem som är tillgänglig, aldrig varför. Ser inget av identiteten som standard.",
  finance: "Klubbens budget och utfall under Ekonomi, tillsammans med styrelsen.",
  marketing: "Marknadsföring: läser klubbens linje och ser matcherna.",
};

export const PARTS = ["club_line", "goals", "finance", "squad", "game", "physical"] as const;
export type Part = (typeof PARTS)[number];

/**
 * The parts Identitet shows and fills in. Finance was a free-text part; the
 * club's budget now lives on the Ekonomi page, so Identitet shows its figures
 * from there instead (TJ 2026-12-24). The part stays in the database's lists.
 */
export const IDEA_PARTS: readonly Part[] = PARTS.filter((p) => p !== "finance");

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
  squad: ["sporting", "coaching"],
  game: ["coaching", "sporting"],
  physical: ["coaching", "sporting"],
};

/** Whether an area's roles take part in a part: they read it always, and most of them write it (roleWritesPart). */
export function canWritePart(area: StaffArea | null | undefined, part: Part): boolean {
  return Boolean(area && PART_WRITERS[part].includes(area));
}

/**
 * Parts only one role of an area writes: of the coaches, only the head coach
 * fills in Truppen (TJ, 2026-12-24). The others read it.
 */
const ONLY_ROLE: Partial<Record<Part, Partial<Record<StaffArea, string>>>> = {
  squad: { coaching: "head_coach" },
};

/**
 * One role, or every role of a person who holds several (TJ, 2026-12-25). A
 * person may do what any of their roles may, like the database's
 * my_staff_role(), which returns one row per role.
 */
export type Roles<R> = R | readonly R[] | null | undefined;

function list<R>(roles: Roles<R>): R[] {
  if (!roles) return [];
  return Array.isArray(roles) ? [...(roles as readonly R[])] : [roles as R];
}

/** Whether a role (any of several) writes a part. Mirrors the database's role_writes_part(). */
export function roleWritesPart(roles: Roles<Pick<StaffRole, "area" | "key">>, part: Part): boolean {
  return list(roles).some((role) => oneRoleWritesPart(role, part));
}

function oneRoleWritesPart(role: Pick<StaffRole, "area" | "key">, part: Part): boolean {
  if (!canWritePart(role.area, part)) return false;
  const only = ONLY_ROLE[part]?.[role.area];
  return only === undefined || role.key === only;
}

/** Who fills in each part, in plain words. */
export const PART_OWNERS: Record<Part, string> = {
  club_line: "Styrelsen",
  goals: "Styrelsen",
  finance: "Styrelsen",
  squad: "Sportchef och huvudtränare",
  game: "Tränare och sportchef",
  physical: "Tränare och sportchef",
};

/**
 * The parts a member fills in: their role's own parts and nothing else (TJ,
 * 2026-12-26: a head coach fills in the head coach's part, the board the
 * board's, so it is clear who decides what). An admin with no role of their
 * own stands in for every part nobody in the club holds a role for
 * (is_part_stand_in), so a club that has just started can still fill it in.
 * An admin who has a role gives the other roles to someone (or to themselves)
 * under Roller.
 */
export function writableParts(input: {
  myRole: Roles<Pick<StaffRole, "area" | "key">>;
  isAdmin: boolean;
  heldRoles: readonly Pick<StaffRole, "area" | "key">[];
}): Part[] {
  const standIn = input.isAdmin && list(input.myRole).length === 0;
  return IDEA_PARTS.filter(
    (part) =>
      roleWritesPart(input.myRole, part) ||
      (standIn && !input.heldRoles.some((role) => roleWritesPart(role, part))),
  );
}

/**
 * The roles a person fills in Identitet as: with roles in several areas (say
 * head coach and board), only the roles of one area at a time, the one chosen
 * with "Byt roll" (kept like Hem's choice), else the main role's (TJ,
 * 2026-12-26). Two roles in one area (head and assistant coach) act together.
 */
export function actingRoles<R extends Pick<StaffRole, "area">>(mine: readonly R[], chosenArea: string | null | undefined): R[] {
  if (mine.length === 0) return [];
  const area = mine.some((r) => r.area === chosenArea) ? chosenArea : mine[0].area;
  return mine.filter((r) => r.area === area);
}

/** One entry per area a person holds a role in, named after its first role: what "Byt roll" offers. */
export function roleChoices<R extends Pick<StaffRole, "area" | "name">>(mine: readonly R[]): { area: StaffArea; name: string }[] {
  const seen = new Set<string>();
  return mine.flatMap((r) => (seen.has(r.area) ? [] : (seen.add(r.area), [{ area: r.area as StaffArea, name: r.name }])));
}

/** The parts a role fills in itself, in order: the thread "Spara och fortsätt" follows, never further. */
export function ownParts(role: Roles<Pick<StaffRole, "area" | "key">>): Part[] {
  return IDEA_PARTS.filter((part) => roleWritesPart(role, part));
}

/** Like the database's can_write_answer(): a role writes every question of the parts it writes. */
export function canWriteAnswer(role: Roles<Pick<StaffRole, "area" | "key">>, questionKey: string): boolean {
  const part = questionKey.split(".")[0];
  return isPart(part) && roleWritesPart(role, part);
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

/** Whether a role (any of several) may read a part: its writers always may, others need a rule in the matrix. */
export function canReadPart(roles: Roles<StaffRole>, part: Part, rules: Record<Part, string[]>): boolean {
  return list(roles).some((role) => canWritePart(role.area, part) || rules[part].includes(role.id));
}

/** The highest level (1 is the highest) of a person's roles: how far up they may keep an answer. */
export function topLevel(roles: Roles<Pick<StaffRole, "level">>): StaffLevel | null {
  const levels = list(roles).map((r) => r.level);
  return levels.length ? (Math.min(...levels) as StaffLevel) : null;
}
