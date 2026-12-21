// Formations with and without the ball, and the tactical role of each slot.
// A role decides which attributes matter most on that position; the answer is
// stored as 'game.role.<slot>'.

import type { AttributeKey, Importance, PositionGroup } from "./attributes";

export type Slot = { key: string; group: PositionGroup; label: string; x: number; y: number };

// Coordinates are percent of the pitch, attacking upward (like lib/positions.ts).
const S = {
  gk: { key: "gk", group: "GK", label: "Målvakt", x: 50, y: 91 },
  lb: { key: "lb", group: "FB", label: "Vänsterback", x: 14, y: 72 },
  rb: { key: "rb", group: "FB", label: "Högerback", x: 86, y: 72 },
  lwb: { key: "lwb", group: "FB", label: "Vänster vingback", x: 10, y: 58 },
  rwb: { key: "rwb", group: "FB", label: "Höger vingback", x: 90, y: 58 },
  lcb: { key: "lcb", group: "CB", label: "Vänster mittback", x: 36, y: 77 },
  rcb: { key: "rcb", group: "CB", label: "Höger mittback", x: 64, y: 77 },
  ccb: { key: "ccb", group: "CB", label: "Mittback", x: 50, y: 79 },
  lcb3: { key: "lcb", group: "CB", label: "Vänster mittback", x: 28, y: 76 },
  rcb3: { key: "rcb", group: "CB", label: "Höger mittback", x: 72, y: 76 },
  dm: { key: "dm", group: "CM", label: "Defensiv mittfältare", x: 50, y: 61 },
  lcm: { key: "lcm", group: "CM", label: "Vänster central mittfältare", x: 36, y: 50 },
  rcm: { key: "rcm", group: "CM", label: "Höger central mittfältare", x: 64, y: 50 },
  cm: { key: "cm", group: "CM", label: "Central mittfältare", x: 50, y: 48 },
  ldm: { key: "lcm", group: "CM", label: "Vänster central mittfältare", x: 38, y: 58 },
  rdm: { key: "rcm", group: "CM", label: "Höger central mittfältare", x: 62, y: 58 },
  am: { key: "am", group: "CM", label: "Offensiv mittfältare", x: 50, y: 33 },
  lm: { key: "lm", group: "W", label: "Vänstermittfältare", x: 13, y: 46 },
  rm: { key: "rm", group: "W", label: "Högermittfältare", x: 87, y: 46 },
  lw: { key: "lw", group: "W", label: "Vänsterytter", x: 17, y: 22 },
  rw: { key: "rw", group: "W", label: "Högerytter", x: 83, y: 22 },
  st: { key: "st", group: "ST", label: "Anfallare", x: 50, y: 12 },
  lst: { key: "lst", group: "ST", label: "Vänster anfallare", x: 39, y: 13 },
  rst: { key: "rst", group: "ST", label: "Höger anfallare", x: 61, y: 13 },
} as const satisfies Record<string, Slot>;

export const FORMATIONS = {
  "4-4-2": [S.gk, S.lb, S.lcb, S.rcb, S.rb, S.lm, S.lcm, S.rcm, S.rm, S.lst, S.rst],
  "4-3-3": [S.gk, S.lb, S.lcb, S.rcb, S.rb, S.dm, S.lcm, S.rcm, S.lw, S.rw, S.st],
  "4-2-3-1": [S.gk, S.lb, S.lcb, S.rcb, S.rb, S.ldm, S.rdm, S.am, S.lw, S.rw, S.st],
  "4-1-4-1": [S.gk, S.lb, S.lcb, S.rcb, S.rb, S.dm, S.lm, S.lcm, S.rcm, S.rm, S.st],
  "4-5-1": [S.gk, S.lb, S.lcb, S.rcb, S.rb, S.lm, S.lcm, S.cm, S.rcm, S.rm, S.st],
  "3-5-2": [S.gk, S.lcb3, S.ccb, S.rcb3, S.lwb, S.rwb, S.dm, S.lcm, S.rcm, S.lst, S.rst],
  "3-4-3": [S.gk, S.lcb3, S.ccb, S.rcb3, S.lwb, S.rwb, S.lcm, S.rcm, S.lw, S.rw, S.st],
  "5-3-2": [S.gk, S.lwb, S.lcb3, S.ccb, S.rcb3, S.rwb, S.lcm, S.cm, S.rcm, S.lst, S.rst],
} as const satisfies Record<string, readonly Slot[]>;

export type Formation = keyof typeof FORMATIONS;
export const FORMATION_NAMES = Object.keys(FORMATIONS) as Formation[];

export function isFormation(value: unknown): value is Formation {
  return typeof value === "string" && Object.hasOwn(FORMATIONS, value);
}

export const DEFAULT_FORMATION: Formation = "4-4-2";

/** Short Swedish labels for the pitch. */
export const SLOT_SHORT: Record<string, string> = {
  gk: "MV",
  lb: "VB",
  rb: "HB",
  lwb: "VVB",
  rwb: "HVB",
  lcb: "VMB",
  rcb: "HMB",
  ccb: "MB",
  dm: "DM",
  lcm: "VCM",
  rcm: "HCM",
  cm: "CM",
  am: "OM",
  lm: "VM",
  rm: "HM",
  lw: "VY",
  rw: "HY",
  st: "A",
  lst: "VA",
  rst: "HA",
};

/** Every slot key any formation uses, for checking stored answers. */
export const SLOT_KEYS = [...new Set(Object.values(FORMATIONS).flatMap((f) => f.map((s) => s.key)))];

export type TacticalRole = {
  key: string;
  name: string;
  description: string;
  attributes: Partial<Record<AttributeKey, Importance>>;
};

export const TACTICAL_ROLES: Record<PositionGroup, TacticalRole[]> = {
  GK: [
    {
      key: "classic_gk",
      name: "Klassisk målvakt",
      description: "Räddar, tar inlägg och sparkar långt.",
      attributes: { shot_stopping: 3, handling_crosses: 3, gk_long_kicks: 2, gk_command: 2 },
    },
    {
      key: "ball_playing_gk",
      name: "Spelande målvakt",
      description: "En extra spelare i uppspelet.",
      attributes: { shot_stopping: 3, gk_feet: 3, composure: 3, vision: 2 },
    },
    {
      key: "sweeper_gk",
      name: "Svepande målvakt",
      description: "Står högt och täcker ytan bakom backlinjen.",
      attributes: { shot_stopping: 3, sweeping: 3, speed: 2, gk_feet: 2 },
    },
  ],
  CB: [
    {
      key: "stopper",
      name: "Rensande mittback",
      description: "Vinner luftdueller, rensar enkelt, tar inga risker.",
      attributes: { heading: 3, strength: 3, positioning: 3, bravery: 2, jumping: 2 },
    },
    {
      key: "ball_playing_cb",
      name: "Bollskicklig mittback",
      description: "Startar anfallen och slår passningar förbi första pressen.",
      attributes: { passing_long: 3, composure: 3, passing_short: 2, positioning: 2, vision: 2 },
    },
    {
      key: "wide_cb",
      name: "Breddande mittback",
      description: "Går ut brett i uppspelet och kliver upp med boll.",
      attributes: { passing_short: 3, dribbling: 2, speed: 2, composure: 2, endurance: 2 },
    },
    {
      key: "covering_cb",
      name: "Täckande mittback",
      description: "Ligger kvar bakom, snabb, städar djupledsbollar.",
      attributes: { speed: 3, positioning: 3, one_v_one_defending: 2, tackling: 2 },
    },
  ],
  FB: [
    {
      key: "attacking_fb",
      name: "Offensiv ytterback",
      description: "Överlappar och slår inlägg.",
      attributes: { endurance: 3, crossing: 3, speed: 2, dribbling: 2 },
    },
    {
      key: "inverted_fb",
      name: "Inverterad ytterback",
      description: "Går in centralt i uppspelet, som en extra mittfältare.",
      attributes: { passing_short: 3, composure: 3, vision: 2, positioning: 2 },
    },
    {
      key: "defensive_fb",
      name: "Defensiv ytterback",
      description: "Stannar hemma och vinner sina dueller.",
      attributes: { one_v_one_defending: 3, positioning: 3, tackling: 2, strength: 2 },
    },
    {
      key: "wing_back",
      name: "Vingback",
      description: "Hela kanten själv, upp och ner hela matchen.",
      attributes: { endurance: 3, crossing: 3, speed: 3, work_rate: 2 },
    },
  ],
  CM: [
    {
      key: "anchor",
      name: "Ankare",
      description: "Skyddar backlinjen och spelar enkelt.",
      attributes: { positioning: 3, tackling: 3, passing_short: 2, composure: 2 },
    },
    {
      key: "pressing_mid",
      name: "Pressande mittfältare",
      description: "Jagar boll, vinner andrabollar.",
      attributes: { pressing: 3, endurance: 3, tackling: 2, second_balls: 2, work_rate: 2 },
    },
    {
      key: "box_to_box",
      name: "Box-to-box",
      description: "Försvarar och dyker upp i straffområdet.",
      attributes: { endurance: 3, work_rate: 3, second_balls: 2, passing_short: 2, finishing: 2 },
    },
    {
      key: "playmaker",
      name: "Spelfördelare",
      description: "Styr tempot och hittar passningarna.",
      attributes: { vision: 3, passing_short: 3, composure: 3, passing_long: 2, first_touch: 2 },
    },
    {
      key: "attacking_mid",
      name: "Offensiv mittfältare",
      description: "Spelar mellan linjerna och skapar lägen.",
      attributes: { vision: 3, first_touch: 3, dribbling: 2, finishing: 2, off_ball_runs: 2 },
    },
  ],
  W: [
    {
      key: "wide_winger",
      name: "Breddande ytter",
      description: "Håller bredden och slår inlägg.",
      attributes: { speed: 3, crossing: 3, dribbling: 2, endurance: 2 },
    },
    {
      key: "inside_forward",
      name: "Inåtgående ytter",
      description: "Skär in och avslutar.",
      attributes: { dribbling: 3, finishing: 3, speed: 2, off_ball_runs: 2 },
    },
    {
      key: "working_winger",
      name: "Arbetande ytter",
      description: "Hjälper ytterbacken och jobbar hem.",
      attributes: { work_rate: 3, endurance: 3, tackling: 2, crossing: 2 },
    },
    {
      key: "wide_mid",
      name: "Yttermittfältare",
      description: "Balanserar kanten, både bredd och hemjobb.",
      attributes: { endurance: 3, crossing: 2, passing_short: 2, work_rate: 2 },
    },
  ],
  ST: [
    {
      key: "target",
      name: "Target",
      description: "Tar emot långa bollar, vinner nickar och håller i bollen.",
      attributes: { heading: 3, strength: 3, ball_retention: 3, jumping: 2, finishing: 2 },
    },
    {
      key: "runner",
      name: "Djupledsanfallare",
      description: "Springer bakom backlinjen.",
      attributes: { speed: 3, off_ball_runs: 3, finishing: 3, composure: 2 },
    },
    {
      key: "false_nine",
      name: "Falsk nia",
      description: "Kliver ner och spelar ihop mittfältet.",
      attributes: { first_touch: 3, vision: 3, passing_short: 2, dribbling: 2 },
    },
    {
      key: "pressing_forward",
      name: "Pressande anfallare",
      description: "Första försvararen, stör uppspelet.",
      attributes: { pressing: 3, work_rate: 3, endurance: 2, finishing: 2 },
    },
    {
      key: "poacher",
      name: "Avslutare",
      description: "Lever i straffområdet och gör målen.",
      attributes: { finishing: 3, off_ball_runs: 3, composure: 2, heading: 2 },
    },
  ],
};

/** The position group of a slot key, from any formation. */
export function slotGroup(slotKey: string): PositionGroup | undefined {
  for (const slots of Object.values(FORMATIONS)) {
    const slot = slots.find((s) => s.key === slotKey);
    if (slot) return slot.group;
  }
  return undefined;
}

export function findTacticalRole(group: PositionGroup, key: string | undefined): TacticalRole | undefined {
  return TACTICAL_ROLES[group].find((r) => r.key === key);
}

/** The role a slot gets until the coach picks one. */
export const DEFAULT_ROLE: Record<PositionGroup, string> = {
  GK: "classic_gk",
  CB: "stopper",
  FB: "attacking_fb",
  CM: "box_to_box",
  W: "wide_winger",
  ST: "runner",
};
