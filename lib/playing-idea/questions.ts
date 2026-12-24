// The playing idea's questions. Each section starts with one basic question
// and has details to go deeper. Nothing is chosen until someone answers: a
// detail's derive() is only a suggestion shown beside it (TJ, 2026-12-24).

import { findTacticalRole, isFormation, slotGroup } from "./formations";
import type { Part } from "./staff";

export type Option = { value: string; label: string };
export type Answers = Record<string, string>;

export type Question = {
  key: string;
  label: string;
  options: Option[];
  /** For details: the value the answers so far suggest. Shown as a hint, never as an answer. */
  derive?: (answers: Answers) => string | undefined;
};

export type Section = {
  key: string;
  part: Part;
  title: string;
  intro: string;
  basic: Question;
  details: Question[];
};

const o = (value: string, label: string): Option => ({ value, label });
const three = (a: string, b: string, c: string, labels: [string, string, string]): Option[] => [
  o(a, labels[0]),
  o(b, labels[1]),
  o(c, labels[2]),
];
const lowNormalHigh = (labels: [string, string, string] = ["Lite", "Normalt", "Mycket"]) =>
  three("low", "normal", "high", labels);

/** Picks an option from the basic answer: map[basic] ?? undefined. */
const from =
  (basicKey: string, map: Record<string, string>) =>
  (answers: Answers): string | undefined => {
    const basic = answers[basicKey];
    return basic === undefined ? undefined : map[basic];
  };

// ---------------------------------------------------------------------------
// Spelet (coaches)
// ---------------------------------------------------------------------------

const STYLE = "game.style";
const BLOCK = "game.block";
const TRANSITION = "game.transition_attack";
const SET_PIECES = "game.set_piece_focus";

const withBall: Section = {
  key: "with_ball",
  part: "game",
  title: "Med boll",
  intro: "Hur laget tar sig framåt och skapar lägen.",
  basic: {
    key: STYLE,
    label: "Hur tar ni er framåt?",
    options: [
      o("long", "Långt mot en target"),
      o("direct", "Mest direkt"),
      o("mixed", "Både kort och långt"),
      o("short", "Mest kort"),
      o("possession", "Kort genom mitten"),
    ],
  },
  details: [
    {
      key: "game.build_up",
      label: "Uppspel bakifrån",
      options: three("through_press", "mixed", "direct", ["Spela genom pressen", "Genom pressen eller direkt", "Direkt"]),
      derive: from(STYLE, { long: "direct", direct: "direct", mixed: "mixed", short: "through_press", possession: "through_press" }),
    },
    {
      key: "game.gk_distribution",
      label: "Målvaktens utspark",
      options: three("short", "mixed", "long", ["Kort", "Kort och långt", "Långt"]),
      derive: from(STYLE, { long: "long", direct: "long", mixed: "mixed", short: "short", possession: "short" }),
    },
    {
      key: "game.gk_target",
      label: "Målvakten spelar helst till",
      options: [o("cbs", "Mittbackar"), o("fbs", "Ytterbackar"), o("mids", "Mittfält"), o("forwards", "Anfall")],
      derive: from(STYLE, { long: "forwards", direct: "forwards", mixed: "fbs", short: "cbs", possession: "cbs" }),
    },
    {
      key: "game.passing",
      label: "Passningar",
      options: [
        o("much_shorter", "Mycket korta"),
        o("shorter", "Korta"),
        o("balanced", "Korta och direkta"),
        o("direct", "Direkta"),
        o("much_direct", "Mycket direkta"),
      ],
      derive: from(STYLE, {
        long: "much_direct",
        direct: "direct",
        mixed: "balanced",
        short: "shorter",
        possession: "much_shorter",
      }),
    },
    {
      key: "game.tempo",
      label: "Tempo",
      options: three("low", "normal", "high", ["Lågt", "Normalt", "Högt"]),
      derive: from(STYLE, { long: "high", direct: "high", mixed: "normal", short: "normal", possession: "low" }),
    },
    {
      key: "game.width",
      label: "Bredd i anfall",
      options: three("narrow", "normal", "wide", ["Smalt", "Normalt", "Brett"]),
      derive: from(STYLE, { long: "wide", direct: "wide", mixed: "normal", short: "normal", possession: "narrow" }),
    },
    {
      key: "game.channel",
      label: "Anfallen går mest",
      options: [o("left", "Vänster"), o("both", "Båda kanterna"), o("right", "Höger"), o("centre", "Genom mitten")],
      derive: from(STYLE, { long: "both", direct: "both", mixed: "both", short: "both", possession: "centre" }),
    },
    {
      key: "game.crosses",
      label: "Inlägg",
      options: three("low", "mixed", "high", ["Låga", "Låga och höga", "Höga"]),
      derive: from(STYLE, { long: "high", direct: "high", mixed: "mixed", short: "low", possession: "low" }),
    },
    {
      key: "game.dribbling",
      label: "Dribblingar",
      options: three("fewer", "balanced", "more", ["Färre än vanligt", "Som vanligt", "Fler än vanligt"]),
      derive: from(STYLE, { long: "fewer", direct: "balanced", mixed: "balanced", short: "balanced", possession: "more" }),
    },
    {
      key: "game.long_shots",
      label: "Skott utifrån",
      options: three("fewer", "balanced", "more", ["Färre än vanligt", "Som vanligt", "Fler än vanligt"]),
      derive: from(STYLE, { long: "more", direct: "balanced", mixed: "balanced", short: "fewer", possession: "fewer" }),
    },
    {
      key: "game.patience",
      label: "I sista tredjedelen",
      options: three("work_in", "balanced", "early", ["Spela in i straffområdet", "Spela in eller avsluta efter läge", "Avsluta tidigt"]),
      derive: from(STYLE, { long: "early", direct: "early", mixed: "balanced", short: "work_in", possession: "work_in" }),
    },
    {
      key: "game.freedom",
      label: "Spelarnas frihet",
      options: three("disciplined", "balanced", "free", ["Disciplinerat", "Viss frihet", "Fritt"]),
      derive: from(STYLE, { long: "disciplined", direct: "balanced", mixed: "balanced", short: "balanced", possession: "free" }),
    },
  ],
};

const withoutBall: Section = {
  key: "without_ball",
  part: "game",
  title: "Utan boll",
  intro: "Var och hur laget vinner tillbaka bollen.",
  basic: {
    key: BLOCK,
    label: "Var vinner ni bollen?",
    options: three("low", "mid", "high", ["Lågt block, egen planhalva", "Mellanblock", "Hög press, deras planhalva"]),
  },
  details: [
    {
      key: "game.line_height",
      label: "Backlinjens höjd",
      options: [o("deep", "Djup"), o("normal", "Normal"), o("high", "Hög"), o("very_high", "Mycket hög")],
      derive: from(BLOCK, { low: "deep", mid: "normal", high: "high" }),
    },
    {
      key: "game.line_behaviour",
      label: "Backlinjen",
      options: three("hold", "offside", "step_up", ["Håller linjen", "Offsidefälla", "Kliver mot bollen"]),
      derive: from(BLOCK, { low: "hold", mid: "hold", high: "step_up" }),
    },
    {
      key: "game.press_triggers",
      label: "Hur ofta pressar ni",
      options: lowNormalHigh(["Sällan", "Ibland", "Ofta"]),
      derive: from(BLOCK, { low: "low", mid: "normal", high: "high" }),
    },
    {
      key: "game.press_trap",
      label: "Pressfälla mot en kant",
      options: three("no", "sometimes", "yes", ["Nej", "Ibland", "Ja"]),
      derive: from(BLOCK, { low: "no", mid: "sometimes", high: "yes" }),
    },
    {
      key: "game.press_gk",
      label: "Pressa målvaktens uppspel",
      options: three("no", "sometimes", "yes", ["Nej", "Ibland", "Ja"]),
      derive: from(BLOCK, { low: "no", mid: "sometimes", high: "yes" }),
    },
    {
      key: "game.tackling",
      label: "Närkamper",
      options: three("calm", "normal", "hard", ["Lugnt, stå upp", "Normalt", "Hårt"]),
      derive: from(BLOCK, { low: "normal", mid: "normal", high: "hard" }),
    },
    {
      key: "game.cross_defending",
      label: "Mot inlägg",
      options: three("hold", "balanced", "contest", ["Stanna i position", "Går ut när det går att nå", "Gå ut och bryta"]),
      derive: from(BLOCK, { low: "hold", mid: "balanced", high: "contest" }),
    },
    {
      key: "game.marking",
      label: "Markering",
      options: three("zonal", "mixed", "man", ["Zon", "Zon och man", "Man"]),
      derive: from(BLOCK, { low: "zonal", mid: "zonal", high: "mixed" }),
    },
  ],
};

const transitions: Section = {
  key: "transitions",
  part: "game",
  title: "Omställningar",
  intro: "Det första som händer när bollen byter lag.",
  basic: {
    key: TRANSITION,
    label: "Vad gör ni när ni vinner bollen?",
    options: three("keep", "mixed", "counter", ["Lugnar ner, behåller bollen", "Kontrar när det finns läge", "Snabbt på djupet direkt"]),
  },
  details: [
    {
      key: "game.transition_defence",
      label: "När ni tappar bollen",
      options: three("regroup", "mixed", "counter_press", ["Faller hem", "Pressar kort, sedan hem", "Återerövrar direkt"]),
      derive: (a) =>
        a[BLOCK] === "high" ? "counter_press" : a[BLOCK] === "low" ? "regroup" : from(TRANSITION, { keep: "counter_press", mixed: "mixed", counter: "regroup" })(a),
    },
    {
      key: "game.counter_runners",
      label: "Hur många springer med i kontringen",
      options: three("few", "some", "many", ["Få", "Några", "Många"]),
      derive: from(TRANSITION, { keep: "few", mixed: "some", counter: "many" }),
    },
    {
      key: "game.first_pass",
      label: "Första passningen efter bollvinst",
      options: three("safe", "mixed", "forward", ["Säker", "Framåt om det är öppet", "Framåt direkt"]),
      derive: from(TRANSITION, { keep: "safe", mixed: "mixed", counter: "forward" }),
    },
  ],
};

const setPieces: Section = {
  key: "set_pieces",
  part: "game",
  title: "Fasta situationer",
  intro: "Hörnor, frisparkar och inkast, framåt och bakåt.",
  basic: {
    key: SET_PIECES,
    label: "Hur viktiga är fasta situationer för er?",
    options: lowNormalHigh(["Mindre viktiga", "Som för de flesta", "Ett av våra vapen"]),
  },
  details: [
    {
      key: "game.corners_attack",
      label: "Hörnor framåt",
      options: [o("near", "Främre stolpen"), o("far", "Bortre stolpen"), o("short", "Korta"), o("mixed", "Varierar stolpe och korta")],
      derive: from(SET_PIECES, { low: "short", normal: "mixed", high: "far" }),
    },
    {
      key: "game.corners_defence",
      label: "Hörnor bakåt",
      options: three("zonal", "mixed", "man", ["Zon", "Zon och man", "Man"]),
      derive: from(SET_PIECES, { low: "zonal", normal: "mixed", high: "mixed" }),
    },
    {
      key: "game.free_kicks",
      label: "Frisparkar nära mål",
      options: three("direct", "cross", "short", ["Skott", "Inlägg", "Kort"]),
      derive: from(SET_PIECES, { low: "short", normal: "cross", high: "cross" }),
    },
    {
      key: "game.long_throws",
      label: "Långa inkast",
      options: three("no", "sometimes", "yes", ["Nej", "Ibland", "Ja"]),
      derive: from(SET_PIECES, { low: "no", normal: "no", high: "yes" }),
    },
  ],
};

// ---------------------------------------------------------------------------
// Truppen (sporting director), Klubbens linje (board), Fysisk profil (fitness)
// ---------------------------------------------------------------------------

const squad: Section = {
  key: "squad",
  part: "squad",
  title: "Truppen",
  intro: "Vilken trupp ni bygger, oavsett vem som spelar just nu.",
  basic: {
    key: "squad.age_profile",
    label: "Vilken ålder vill ni ha i truppen?",
    options: three("young", "mixed", "experienced", ["Ung", "Unga och erfarna", "Erfaren"]),
  },
  details: [
    {
      key: "squad.recruitment",
      label: "Hur fyller ni truppen",
      options: three("develop", "mixed", "sign", ["Utvecklar egna", "Utvecklar och värvar", "Värvar"]),
      derive: from("squad.age_profile", { young: "develop", mixed: "mixed", experienced: "sign" }),
    },
    {
      key: "squad.homegrown",
      label: "Egna produkter i truppen",
      options: [o("few", "Få"), o("some", "Minst 4"), o("many", "Minst 8"), o("most", "De flesta")],
      derive: from("squad.age_profile", { young: "many", mixed: "some", experienced: "few" }),
    },
    {
      key: "squad.depth",
      label: "Spelare per position",
      options: three("one", "two", "three", ["En plus någon som kan", "Två", "Två och en ung"]),
      derive: () => "two",
    },
    {
      key: "squad.size",
      label: "Truppens storlek",
      options: three("small", "normal", "large", ["Liten (under 20)", "Normal (20–25)", "Stor (över 25)"]),
      derive: () => "normal",
    },
  ],
};

const clubLine: Section = {
  key: "club_line",
  part: "club_line",
  title: "Klubbens linje",
  intro: "Det klubben står för, oavsett tränare.",
  basic: {
    key: "club_line.ambition",
    label: "Vad är ambitionen den närmaste säsongen?",
    options: [o("stay", "Hålla oss kvar"), o("mid", "Mitten av tabellen"), o("top", "Toppen"), o("promotion", "Avancera")],
  },
  details: [
    {
      key: "club_line.age",
      label: "Ungt eller erfaret lag",
      options: three("young", "mixed", "experienced", ["Ungt", "Unga och erfarna", "Erfaret"]),
      derive: from("club_line.ambition", { stay: "experienced", mid: "young", top: "mixed", promotion: "mixed" }),
    },
    {
      key: "club_line.own_products",
      label: "Egna produkter",
      options: [o("few", "Få"), o("some", "Minst 4"), o("many", "Minst 8"), o("most", "De flesta")],
      derive: from("club_line.ambition", { stay: "some", mid: "many", top: "some", promotion: "some" }),
    },
    {
      key: "club_line.style",
      label: "Hur ska laget uppfattas",
      options: [o("results", "Resultat först"), o("entertaining", "Underhållande")],
    },
    {
      key: "club_line.development",
      label: "Utveckling eller resultat",
      options: three("development", "balanced", "results", ["Utveckling", "Lika viktiga", "Resultat"]),
      derive: from("club_line.ambition", { stay: "results", mid: "development", top: "balanced", promotion: "results" }),
    },
  ],
};

const physical: Section = {
  key: "physical",
  part: "physical",
  title: "Fysisk profil",
  intro: "Vad identiteten kräver av kroppen.",
  basic: {
    key: "physical.intensity",
    label: "Hur intensivt spelar ni?",
    options: lowNormalHigh(["Lugnt", "Normalt", "Högintensivt"]),
  },
  details: [
    {
      key: "physical.speed",
      label: "Snabbhet",
      options: lowNormalHigh(["Mindre viktigt", "Normalt", "Avgörande"]),
      derive: (a) => (a[BLOCK] === "high" || a[TRANSITION] === "counter" ? "high" : a["physical.intensity"] && "normal"),
    },
    {
      key: "physical.endurance",
      label: "Uthållighet",
      options: lowNormalHigh(["Mindre viktigt", "Normalt", "Avgörande"]),
      derive: from("physical.intensity", { low: "normal", normal: "normal", high: "high" }),
    },
    {
      key: "physical.strength",
      label: "Styrka och duellspel",
      options: lowNormalHigh(["Mindre viktigt", "Normalt", "Avgörande"]),
      derive: (a) => (a[STYLE] === "long" || a[STYLE] === "direct" ? "high" : a["physical.intensity"] && "normal"),
    },
    {
      key: "physical.load",
      label: "Träningsbelastning",
      options: lowNormalHigh(["Låg", "Normal", "Hög"]),
      derive: from("physical.intensity", { low: "low", normal: "normal", high: "high" }),
    },
  ],
};

export const SECTIONS: Section[] = [clubLine, squad, withBall, withoutBall, transitions, setPieces, physical];

export const GAME_SECTIONS = SECTIONS.filter((s) => s.part === "game");

export function sectionsOf(part: Part): Section[] {
  return SECTIONS.filter((s) => s.part === part);
}

/** Every question by key, basic and detail. */
export const QUESTIONS: Record<string, Question> = Object.fromEntries(
  SECTIONS.flatMap((s) => [s.basic, ...s.details]).map((q) => [q.key, q]),
);

export const FORMATION_IN = "game.formation_in";
export const FORMATION_OUT = "game.formation_out";
export const roleKey = (slot: string) => `game.role.${slot}`;

/** Parts that hold free-text lines (goals, notes) beside or instead of questions. */
export const NOTE_PARTS: Part[] = ["club_line", "goals", "squad", "game"];

export const NOTE_PROMPTS: Partial<Record<Part, string>> = {
  club_line: "Något mer klubben står för?",
  goals: "Skriv ett mål, till exempel ”Topp 3 2027”.",
  squad: "Något mer om truppen?",
  game: "Beskriv identiteten med egna ord.",
};

/** The answer someone chose, if it is still one of the question's options. Nothing is preselected. */
export function effectiveValue(question: Question, answers: Answers): string | undefined {
  const value = answers[question.key];
  return question.options.some((o) => o.value === value) ? value : undefined;
}

/** What the answers so far suggest for a detail, shown beside it until someone answers. */
export function suggestedValue(question: Question, answers: Answers): string | undefined {
  if (answers[question.key] !== undefined) return undefined;
  const value = question.derive?.(answers);
  return question.options.some((o) => o.value === value) ? value : undefined;
}

/** Shown wherever a question has no answer yet. */
export const NOT_CHOSEN = "Ej vald";

/** Whether a stored value is one of the question's options. */
export function isValidAnswer(questionKey: string, value: string): boolean {
  const question = QUESTIONS[questionKey];
  return Boolean(question?.options.some((opt) => opt.value === value));
}

export function optionLabel(questionKey: string, value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return QUESTIONS[questionKey]?.options.find((opt) => opt.value === value)?.label;
}

/** Counts for a part: how many of its questions someone has answered. */
export function partProgress(part: Part, answers: Answers): { answered: number; total: number } {
  let answered = 0;
  let total = 0;
  for (const section of sectionsOf(part)) {
    for (const q of [section.basic, ...section.details]) {
      total += 1;
      if (effectiveValue(q, answers) !== undefined) answered += 1;
    }
  }
  return { answered, total };
}

/**
 * Checks an answer before it is stored: a known question with one of its
 * options, a formation, or a role that fits the slot's position group.
 */
export function validateAnswer(questionKey: string, value: string): boolean {
  if (questionKey === FORMATION_IN || questionKey === FORMATION_OUT) return isFormation(value);
  if (questionKey.startsWith("game.role.")) {
    const slot = questionKey.slice("game.role.".length);
    const group = slotGroup(slot);
    return Boolean(group && findTacticalRole(group, value));
  }
  return isValidAnswer(questionKey, value);
}
