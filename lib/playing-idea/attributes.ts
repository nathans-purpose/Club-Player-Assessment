// The attributes a position can be assessed on. The requirement profile
// (position_profiles) picks a handful of these for each position group.

export const ATTRIBUTE_GROUPS = ["technique", "game", "physical", "goalkeeping"] as const;
export type AttributeGroup = (typeof ATTRIBUTE_GROUPS)[number];

export const ATTRIBUTE_GROUP_LABELS: Record<AttributeGroup, string> = {
  technique: "Teknik",
  game: "Spelförståelse och mentalt",
  physical: "Fysik",
  goalkeeping: "Målvakt",
};

type AttributeDef = { name: string; group: AttributeGroup; question: string };

export const ATTRIBUTES = {
  first_touch: { name: "Första touch", group: "technique", question: "Hur säkert tar spelaren emot bollen?" },
  passing_short: { name: "Korta passningar", group: "technique", question: "Hur säkra är de korta passningarna?" },
  passing_long: { name: "Långa passningar", group: "technique", question: "Hur bra slår spelaren långa bollar?" },
  crossing: { name: "Inlägg", group: "technique", question: "Hur bra är inläggen?" },
  dribbling: { name: "Dribbling", group: "technique", question: "Hur bra tar sig spelaren förbi med boll?" },
  finishing: { name: "Avslut", group: "technique", question: "Hur bra avslutar spelaren?" },
  heading: { name: "Huvudspel", group: "technique", question: "Hur bra är spelaren i luften?" },
  ball_retention: { name: "Hålla i bollen", group: "technique", question: "Hur bra håller spelaren bollen under press?" },
  tackling: { name: "Brytningar och tacklingar", group: "technique", question: "Hur bra vinner spelaren bollen?" },
  positioning: { name: "Placering", group: "game", question: "Står spelaren rätt, med och utan boll?" },
  vision: { name: "Spelförståelse", group: "game", question: "Hur väl läser spelaren spelet?" },
  off_ball_runs: { name: "Djupledslöpningar", group: "game", question: "Hur bra löper spelaren i djupled?" },
  pressing: { name: "Pressvilja", group: "game", question: "Pressar spelaren när laget ska pressa?" },
  second_balls: { name: "Andrabollar", group: "game", question: "Hur ofta vinner spelaren andrabollar?" },
  composure: { name: "Lugn under press", group: "game", question: "Hur lugn är spelaren med boll under press?" },
  bravery: { name: "Mod", group: "game", question: "Går spelaren in i närkamper och täcker skott?" },
  communication: { name: "Kommunikation", group: "game", question: "Pratar och styr spelaren?" },
  work_rate: { name: "Arbetsvilja", group: "game", question: "Hur mycket jobbar spelaren för laget?" },
  one_v_one_defending: { name: "1 mot 1 försvar", group: "game", question: "Hur bra försvarar spelaren ensam?" },
  speed: { name: "Snabbhet", group: "physical", question: "Hur snabb är spelaren?" },
  endurance: { name: "Uthållighet", group: "physical", question: "Orkar spelaren hela matchen?" },
  strength: { name: "Styrka i duell", group: "physical", question: "Hur stark är spelaren i närkamper?" },
  jumping: { name: "Spänst", group: "physical", question: "Hur högt når spelaren?" },
  agility: { name: "Rörlighet", group: "physical", question: "Hur snabbt vänder och byter spelaren riktning?" },
  shot_stopping: { name: "Räddningar", group: "goalkeeping", question: "Hur bra räddar målvakten skott?" },
  handling_crosses: { name: "Ta inlägg", group: "goalkeeping", question: "Hur säker är målvakten på inlägg?" },
  gk_long_kicks: { name: "Långa utsparkar", group: "goalkeeping", question: "Hur långt och rätt sparkar målvakten?" },
  gk_feet: { name: "Spelbar med fötterna", group: "goalkeeping", question: "Hur säker är målvakten i uppspelet?" },
  sweeping: { name: "Täcka bakom backlinjen", group: "goalkeeping", question: "Hur bra rensar målvakten bakom backlinjen?" },
  gk_command: { name: "Styra försvaret", group: "goalkeeping", question: "Hur bra organiserar målvakten?" },
} as const satisfies Record<string, AttributeDef>;

export type AttributeKey = keyof typeof ATTRIBUTES;
export const ATTRIBUTE_KEYS = Object.keys(ATTRIBUTES) as AttributeKey[];

export function isAttributeKey(value: unknown): value is AttributeKey {
  return typeof value === "string" && Object.hasOwn(ATTRIBUTES, value);
}

// Position groups the requirement profile is set for.
export const POSITION_GROUPS = ["GK", "CB", "FB", "CM", "W", "ST"] as const;
export type PositionGroup = (typeof POSITION_GROUPS)[number];

export function isPositionGroup(value: unknown): value is PositionGroup {
  return typeof value === "string" && (POSITION_GROUPS as readonly string[]).includes(value);
}

export const POSITION_GROUP_LABELS: Record<PositionGroup, string> = {
  GK: "Målvakt",
  CB: "Mittback",
  FB: "Ytterback",
  CM: "Central mittfältare",
  W: "Ytter",
  ST: "Anfallare",
};

/** 3 = Viktigt, 2 = Bra att ha. Missing = not assessed on the position. */
export type Importance = 2 | 3;
export const IMPORTANCE_LABELS: Record<Importance, string> = { 3: "Viktigt", 2: "Bra" };

/** Most attributes the suggestion from Identitet puts on one position, so it starts short. */
export const MAX_ATTRIBUTES_PER_GROUP = 6;

/** Most attributes a team picks for one position (TJ 2026-12-27: 12, e.g. four each of technique, game and physical). */
export const MAX_PICKED_PER_GROUP = 12;

/**
 * Outfield attributes a goalkeeper is not rated on, because a goalkeeping
 * attribute already covers them (TJ 2026-12-27): "Spelbar med fötterna" covers
 * first touch, short passes and keeping the ball, "Långa utsparkar" the long
 * passes, and "Styra försvaret" the communication.
 */
export const GOALKEEPER_OVERLAPS: ReadonlySet<AttributeKey> = new Set<AttributeKey>([
  "first_touch",
  "passing_short",
  "ball_retention",
  "passing_long",
  "communication",
]);

/** Whether a position group is rated on an attribute at all (goalkeeping only for goalkeepers). */
export function appliesTo(key: AttributeKey, group: PositionGroup): boolean {
  if (group === "GK") return !GOALKEEPER_OVERLAPS.has(key);
  return ATTRIBUTES[key].group !== "goalkeeping";
}
