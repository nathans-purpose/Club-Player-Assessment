// A small first library of exercises (TJ, 2026-12-26: start simple, extend if
// it is used). Each one says what it trains, which area it wants, how many
// players it needs and which answers in the club's identity it fits. The
// drawing is stored relative to the area (u along the length, v across, both
// 0–1), so it fits whatever area the coach picks.

import { QUESTIONS, type Answers } from "@/lib/playing-idea/questions";
import {
  height,
  uid,
  width,
  ZONES,
  type Exercise,
  type Focus,
  type Item,
  type ItemKind,
  type Rect,
  type ZoneKey,
} from "./model";

export type TrainTag =
  | "warmup"
  | "passing"
  | "smallsided"
  | "attack"
  | "defending"
  | "shooting"
  | "transition"
  | "condition"
  | "running"
  | "setpieces"
  | "goalkeeper";

export const TRAIN_TAGS: TrainTag[] = [
  "passing",
  "attack",
  "smallsided",
  "shooting",
  "defending",
  "transition",
  "condition",
  "running",
  "setpieces",
  "goalkeeper",
  "warmup",
];

export const TRAIN_LABELS: Record<TrainTag, string> = {
  warmup: "Uppvärmning",
  passing: "Passningar",
  smallsided: "Småspel",
  attack: "Anfallsspel",
  defending: "Försvarsspel",
  shooting: "Skott",
  transition: "Omställning",
  condition: "Kondition",
  running: "Löpning",
  setpieces: "Fasta situationer",
  goalkeeper: "Målvakt",
};

type Drawn = {
  k: ItemKind;
  u: number;
  v: number;
  u2?: number;
  v2?: number;
  label?: string;
  facing?: Item["facing"];
};

export type LibraryExercise = {
  key: string;
  name: string;
  /** One line: the set-up, e.g. "4+4 mot 2". */
  setup: string;
  trains: TrainTag[];
  focus: Focus;
  zone: Exclude<ZoneKey, "custom">;
  players: number;
  minutes: number;
  material: string;
  points: string[];
  /** Identity answers it fits: question key → values. */
  fits: Record<string, string[]>;
  drawing: Drawn[];
};

const corners: Drawn[] = [
  { k: "cone", u: 0, v: 0 },
  { k: "cone", u: 1, v: 0 },
  { k: "cone", u: 0, v: 1 },
  { k: "cone", u: 1, v: 1 },
];
const p = (u: number, v: number, label?: string): Drawn => ({
  k: "player",
  u,
  v,
  label,
});
const o = (u: number, v: number, label?: string): Drawn => ({
  k: "opponent",
  u,
  v,
  label,
});
const n = (u: number, v: number): Drawn => ({ k: "neutral", u, v });
const gk = (u: number, v: number): Drawn => ({
  k: "keeper",
  u,
  v,
  label: "MV",
});
const pass = (u: number, v: number, u2: number, v2: number): Drawn => ({
  k: "pass",
  u,
  v,
  u2,
  v2,
});
const run = (u: number, v: number, u2: number, v2: number): Drawn => ({
  k: "run",
  u,
  v,
  u2,
  v2,
});
const goal = (u: number, v: number, facing: Item["facing"]): Drawn => ({
  k: "goal",
  u,
  v,
  facing,
});
const ball = (u: number, v: number): Drawn => ({ k: "ball", u, v });
const ends: Drawn[] = [goal(0, 0.5, "right"), goal(1, 0.5, "left")];

export const LIBRARY: LibraryExercise[] = [
  {
    key: "rondo-4-4-2",
    name: "Passningar i ruta",
    setup: "4+4 mot 2",
    trains: ["passing", "warmup"],
    focus: "technique",
    zone: "centre",
    players: 10,
    minutes: 15,
    material: "4 koner, 2 västfärger",
    points: [
      "Max två tillslag",
      "Kroppen öppen mot nästa passning",
      "Byt jagare efter 90 sekunder",
    ],
    fits: {
      "game.style": ["short", "possession", "mixed"],
      "game.passing": ["much_shorter", "shorter", "balanced"],
    },
    drawing: [
      ...corners,
      p(0.15, 0.12),
      p(0.85, 0.12),
      p(0.15, 0.88),
      p(0.85, 0.88),
      o(0.5, 0.06),
      o(0.5, 0.94),
      o(0.06, 0.5),
      o(0.94, 0.5),
      n(0.4, 0.45),
      n(0.6, 0.58),
      pass(0.15, 0.12, 0.85, 0.12),
      pass(0.85, 0.12, 0.94, 0.5),
      ball(0.2, 0.12),
    ],
  },
  {
    key: "passing-square",
    name: "Passningsfyrkant",
    setup: "Fyra stationer, följ passningen",
    trains: ["passing", "warmup"],
    focus: "technique",
    zone: "centre",
    players: 12,
    minutes: 12,
    material: "4 koner, bollar",
    points: [
      "Passa på rätt fot",
      "Följ efter din passning",
      "Byt håll efter halva tiden",
    ],
    fits: { "game.passing": ["much_shorter", "shorter", "balanced"] },
    drawing: [
      ...corners,
      p(0.05, 0.05),
      p(0.95, 0.05),
      p(0.95, 0.95),
      p(0.05, 0.95),
      p(0.1, 0.12),
      p(0.9, 0.12),
      pass(0.05, 0.05, 0.95, 0.05),
      pass(0.95, 0.05, 0.95, 0.95),
      run(0.05, 0.12, 0.85, 0.12),
      ball(0.08, 0.05),
    ],
  },
  {
    key: "positional-play-6v6",
    name: "Positionsspel 6 mot 6 + 3",
    setup: "Behåll bollen, joker i varje linje",
    trains: ["passing", "attack"],
    focus: "tactics",
    zone: "half",
    players: 15,
    minutes: 15,
    material: "Västar i tre färger, koner",
    points: [
      "Spelbar mellan linjerna",
      "Bredd från kanterna",
      "Tio passningar = poäng",
    ],
    fits: {
      "game.style": ["short", "possession"],
      "game.build_up": ["through_press", "mixed"],
      "game.patience": ["high", "normal"],
    },
    drawing: [
      ...corners,
      p(0.15, 0.2),
      p(0.15, 0.8),
      p(0.45, 0.1),
      p(0.45, 0.9),
      p(0.7, 0.35),
      p(0.85, 0.65),
      o(0.3, 0.4),
      o(0.3, 0.65),
      o(0.55, 0.3),
      o(0.55, 0.7),
      o(0.8, 0.45),
      o(0.6, 0.5),
      n(0.05, 0.5),
      n(0.5, 0.5),
      n(0.95, 0.5),
      pass(0.15, 0.2, 0.45, 0.1),
    ],
  },
  {
    key: "build-up-through-press",
    name: "Uppspel genom press",
    setup: "MV + 4 backar + 2 mot 5",
    trains: ["attack", "passing"],
    focus: "tactics",
    zone: "half",
    players: 12,
    minutes: 15,
    material: "2 småmål, västar",
    points: [
      "Målvakten är en spelare",
      "Mittbackarna går isär",
      "Ett kort pass lockar, nästa går förbi",
    ],
    fits: {
      "game.build_up": ["through_press", "mixed"],
      "game.gk_distribution": ["short", "mixed"],
      "game.style": ["short", "possession"],
    },
    drawing: [
      gk(0.96, 0.5),
      p(0.82, 0.3),
      p(0.82, 0.7),
      p(0.7, 0.08),
      p(0.7, 0.92),
      p(0.6, 0.42),
      p(0.6, 0.62),
      o(0.72, 0.45),
      o(0.62, 0.2),
      o(0.62, 0.8),
      o(0.5, 0.5),
      o(0.45, 0.3),
      goal(0.02, 0.3, "right"),
      goal(0.02, 0.7, "right"),
      pass(0.96, 0.5, 0.82, 0.3),
      pass(0.82, 0.3, 0.7, 0.08),
    ],
  },
  {
    key: "attack-7v5",
    name: "Anfallsspel mot mål",
    setup: "7 mot 5 + MV, från mittlinjen",
    trains: ["attack", "shooting"],
    focus: "tactics",
    zone: "half",
    players: 13,
    minutes: 15,
    material: "Västar, bollar",
    points: [
      "Vänd upp snabbt efter uppspel",
      "Ytterkant håller bredd",
      "Nian löper i djupet när åttan vänder",
    ],
    fits: {
      "game.width": ["wide", "normal"],
      "game.style": ["mixed", "short", "direct"],
      "game.counter_runners": ["some", "many"],
    },
    drawing: [
      p(0.07, 0.5, "6"),
      p(0.26, 0.2, "7"),
      p(0.26, 0.8, "11"),
      p(0.37, 0.5, "8"),
      p(0.52, 0.35, "10"),
      p(0.64, 0.59, "9"),
      p(0.14, 0.38, "4"),
      o(0.71, 0.32),
      o(0.71, 0.68),
      o(0.75, 0.5),
      o(0.56, 0.5),
      o(0.48, 0.74),
      gk(0.97, 0.5),
      pass(0.07, 0.5, 0.26, 0.2),
      run(0.26, 0.2, 0.6, 0.12),
      run(0.64, 0.59, 0.82, 0.47),
      ball(0.09, 0.48),
    ],
  },
  {
    key: "overlap-cross",
    name: "Överlapp och inlägg",
    setup: "Kant + ytterback, två löper in",
    trains: ["attack", "shooting"],
    focus: "tactics",
    zone: "half",
    players: 10,
    minutes: 15,
    material: "Bollar, koner",
    points: [
      "Ytterbacken överlappar på rätt signal",
      "Inlägg mellan målvakt och backlinje",
      "Första och bortre stolpen fylls",
    ],
    fits: {
      "game.width": ["wide"],
      "game.crosses": ["high", "normal"],
      "game.channel": ["left", "right", "both"],
    },
    drawing: [
      p(0.3, 0.12, "7"),
      p(0.15, 0.25, "2"),
      p(0.5, 0.4, "9"),
      p(0.45, 0.6, "10"),
      o(0.75, 0.4),
      o(0.75, 0.6),
      gk(0.97, 0.5),
      pass(0.15, 0.25, 0.3, 0.12),
      run(0.15, 0.25, 0.72, 0.06),
      pass(0.72, 0.06, 0.9, 0.42),
      run(0.5, 0.4, 0.9, 0.42),
      run(0.45, 0.6, 0.88, 0.62),
    ],
  },
  {
    key: "counter-4v3",
    name: "Kontring 4 mot 3",
    setup: "Spela snabbt på djupet efter bollvinst",
    trains: ["transition", "attack", "running"],
    focus: "physical",
    zone: "half",
    players: 8,
    minutes: 12,
    material: "Bollar, västar",
    points: [
      "Första passningen framåt",
      "Spring i olika ytor",
      "Avslut inom åtta sekunder",
    ],
    fits: {
      "game.transition_attack": ["counter", "mixed"],
      "game.first_pass": ["forward", "mixed"],
      "game.tempo": ["high"],
    },
    drawing: [
      p(0.1, 0.3),
      p(0.1, 0.5),
      p(0.1, 0.7),
      p(0.2, 0.5),
      o(0.55, 0.35),
      o(0.55, 0.65),
      o(0.65, 0.5),
      gk(0.97, 0.5),
      pass(0.2, 0.5, 0.45, 0.2),
      run(0.1, 0.3, 0.45, 0.2),
      run(0.1, 0.7, 0.75, 0.75),
      ball(0.22, 0.5),
    ],
  },
  {
    key: "ssg-5v5",
    name: "Småspel 5 mot 5",
    setup: "Två flyttbara mål",
    trains: ["smallsided", "condition"],
    focus: "technique",
    zone: "half",
    players: 10,
    minutes: 20,
    material: "2 flyttbara mål, västar",
    points: [
      "Högt tempo",
      "Vinn bollen tillbaka inom fem sekunder",
      "Fyra perioder om fyra minuter",
    ],
    fits: {
      "game.transition_defence": ["counter_press", "mixed"],
      "game.tempo": ["high", "normal"],
    },
    drawing: [
      ...corners,
      ...ends,
      p(0.2, 0.25),
      p(0.25, 0.75),
      p(0.45, 0.45),
      p(0.62, 0.2),
      p(0.68, 0.8),
      o(0.35, 0.3),
      o(0.38, 0.68),
      o(0.58, 0.5),
      o(0.8, 0.35),
      o(0.78, 0.65),
      ball(0.47, 0.47),
    ],
  },
  {
    key: "ssg-3v3",
    name: "Småspel 3 mot 3",
    setup: "Små mål, korta perioder",
    trains: ["smallsided", "condition", "defending"],
    focus: "physical",
    zone: "quarter",
    players: 6,
    minutes: 15,
    material: "2 småmål, västar",
    points: [
      "Två minuters perioder",
      "Vila lika länge",
      "Ett mot ett vinner matchen",
    ],
    fits: {
      "game.tackling": ["hard", "normal"],
      "game.press_triggers": ["high", "normal"],
    },
    drawing: [
      ...corners,
      ...ends,
      p(0.25, 0.3),
      p(0.3, 0.7),
      p(0.5, 0.5),
      o(0.55, 0.3),
      o(0.7, 0.65),
      o(0.4, 0.55),
      ball(0.5, 0.45),
    ],
  },
  {
    key: "game-8v8",
    name: "Spel 8 mot 8",
    setup: "Mellan straffområdena",
    trains: ["smallsided", "attack", "defending"],
    focus: "tactics",
    zone: "full",
    players: 16,
    minutes: 20,
    material: "2 flyttbara mål, västar",
    points: [
      "Spela som på lördag",
      "Coacha laget i pauserna",
      "Fri spelform sista fem minuterna",
    ],
    fits: {},
    drawing: [
      goal(0.16, 0.5, "right"),
      goal(0.84, 0.5, "left"),
      p(0.22, 0.5),
      p(0.32, 0.25),
      p(0.32, 0.75),
      p(0.42, 0.45),
      p(0.48, 0.65),
      p(0.57, 0.3),
      p(0.61, 0.68),
      p(0.68, 0.5),
      o(0.78, 0.5),
      o(0.67, 0.27),
      o(0.67, 0.73),
      o(0.55, 0.45),
      o(0.51, 0.59),
      o(0.42, 0.3),
      o(0.38, 0.68),
      o(0.29, 0.5),
    ],
  },
  {
    key: "high-press-6v4",
    name: "Hög press",
    setup: "6 pressar mot 4 + MV i uppspel",
    trains: ["defending", "transition"],
    focus: "tactics",
    zone: "half",
    players: 11,
    minutes: 15,
    material: "Västar, 2 småmål vid mittlinjen",
    points: [
      "Pressa på signal: dålig touch eller bakåtpass",
      "Stäng inåt, styr mot kanten",
      "Nästa man täcker",
    ],
    fits: {
      "game.block": ["high"],
      "game.press_triggers": ["high", "normal"],
      "game.press_gk": ["yes", "sometimes"],
      "game.press_trap": ["yes", "sometimes"],
    },
    drawing: [
      gk(0.97, 0.5),
      o(0.82, 0.3),
      o(0.82, 0.7),
      o(0.68, 0.12),
      o(0.68, 0.88),
      p(0.72, 0.38),
      p(0.72, 0.62),
      p(0.58, 0.2),
      p(0.58, 0.8),
      p(0.5, 0.45),
      p(0.5, 0.58),
      goal(0.02, 0.25, "right"),
      goal(0.02, 0.75, "right"),
      run(0.72, 0.38, 0.8, 0.32),
      run(0.58, 0.2, 0.67, 0.15),
    ],
  },
  {
    key: "low-block-defending",
    name: "Försvara i lågt block",
    setup: "6 försvarar mot 8 runt straffområdet",
    trains: ["defending"],
    focus: "tactics",
    zone: "half",
    players: 15,
    minutes: 15,
    material: "Västar, bollar",
    points: [
      "Kompakt mellan linjerna",
      "Flytta som en enhet",
      "Gå ut mot inlägg när det går att nå",
    ],
    fits: {
      "game.block": ["low", "mid"],
      "game.line_height": ["deep", "normal"],
      "game.cross_defending": ["hold", "balanced"],
    },
    drawing: [
      gk(0.97, 0.5),
      p(0.84, 0.35),
      p(0.84, 0.65),
      p(0.82, 0.15),
      p(0.82, 0.85),
      p(0.7, 0.42),
      p(0.7, 0.58),
      o(0.55, 0.15),
      o(0.55, 0.85),
      o(0.5, 0.5),
      o(0.62, 0.32),
      o(0.62, 0.68),
      o(0.72, 0.25),
      o(0.75, 0.5),
      o(0.4, 0.5),
    ],
  },
  {
    key: "finishing-wall",
    name: "Avslut efter väggspel",
    setup: "Två köer, väggspel och skott",
    trains: ["shooting"],
    focus: "technique",
    zone: "box",
    players: 6,
    minutes: 12,
    material: "Bollar, stora målet",
    points: [
      "Första touchen förbereder skottet",
      "Skjut lågt mot bortre stolpen",
      "Returer ska tas",
    ],
    fits: { "game.long_shots": ["low", "normal"] },
    drawing: [
      gk(0.95, 0.5),
      p(0.08, 0.3),
      p(0.08, 0.7),
      p(0.45, 0.5),
      pass(0.08, 0.3, 0.45, 0.5),
      pass(0.45, 0.5, 0.6, 0.38),
      run(0.08, 0.3, 0.6, 0.38),
      pass(0.6, 0.38, 0.97, 0.55),
      ball(0.11, 0.3),
    ],
  },
  {
    key: "long-shots",
    name: "Skott från distans",
    setup: "Skott utanför straffområdet",
    trains: ["shooting"],
    focus: "technique",
    zone: "quarter",
    players: 6,
    minutes: 10,
    material: "Bollar, stora målet",
    points: ["Låg och hård", "Titta upp innan skottet", "Följ upp returen"],
    fits: { "game.long_shots": ["high", "normal"] },
    drawing: [
      gk(0.97, 0.75),
      p(0.3, 0.6),
      p(0.3, 0.8),
      p(0.55, 0.7),
      pass(0.3, 0.6, 0.55, 0.7),
      pass(0.55, 0.7, 0.98, 0.78),
    ],
  },
  {
    key: "crossing-finishing",
    name: "Inlägg och avslut",
    setup: "Kant slår in, två anfallare mot en back",
    trains: ["shooting", "attack"],
    focus: "technique",
    zone: "half",
    players: 8,
    minutes: 15,
    material: "Bollar, koner",
    points: [
      "Attackera första stolpen",
      "Tajma löpningen",
      "Inlägg på marken eller i luften",
    ],
    fits: { "game.crosses": ["high", "normal"], "game.width": ["wide"] },
    drawing: [
      gk(0.97, 0.5),
      p(0.75, 0.05),
      p(0.55, 0.42),
      p(0.55, 0.6),
      o(0.82, 0.48),
      pass(0.75, 0.05, 0.9, 0.42),
      run(0.55, 0.42, 0.9, 0.42),
      run(0.55, 0.6, 0.88, 0.64),
    ],
  },
  {
    key: "wing-1v1",
    name: "Ett mot ett på kanten",
    setup: "Anfallare mot back, avslut eller inlägg",
    trains: ["attack", "defending"],
    focus: "technique",
    zone: "wing",
    players: 6,
    minutes: 12,
    material: "Koner, bollar",
    points: ["Våga utmana", "Backen styr utåt", "Fart in i duellen"],
    fits: {
      "game.dribbling": ["high", "normal"],
      "game.channel": ["left", "right", "both"],
    },
    drawing: [
      ...corners,
      p(0.15, 0.5),
      o(0.55, 0.5),
      p(0.05, 0.3),
      o(0.6, 0.85),
      run(0.15, 0.5, 0.85, 0.3),
    ],
  },
  {
    key: "intervals",
    name: "Intervaller",
    setup: "15 s löpning, 15 s vila",
    trains: ["condition", "running"],
    focus: "physical",
    zone: "full",
    players: 0,
    minutes: 12,
    material: "Koner",
    points: [
      "Tre serier om sex minuter",
      "Två minuter vila mellan serierna",
      "Samma fart hela serien",
    ],
    fits: { "game.tempo": ["high"], "game.press_triggers": ["high"] },
    drawing: [
      { k: "cone", u: 0.1, v: 0.1 },
      { k: "cone", u: 0.9, v: 0.1 },
      { k: "cone", u: 0.1, v: 0.9 },
      { k: "cone", u: 0.9, v: 0.9 },
      run(0.1, 0.1, 0.9, 0.1),
      run(0.9, 0.9, 0.1, 0.9),
      p(0.15, 0.1),
      p(0.2, 0.1),
      p(0.85, 0.9),
    ],
  },
  {
    key: "sprints",
    name: "Snabbhet",
    setup: "Starter och sprinter 10–30 m",
    trains: ["running"],
    focus: "physical",
    zone: "wing",
    players: 0,
    minutes: 10,
    material: "Koner",
    points: [
      "Full fart, full vila",
      "Olika startlägen",
      "Max sex sprinter per serie",
    ],
    fits: {},
    drawing: [
      { k: "cone", u: 0.1, v: 0.3 },
      { k: "cone", u: 0.4, v: 0.3 },
      { k: "cone", u: 0.1, v: 0.7 },
      { k: "cone", u: 0.6, v: 0.7 },
      p(0.08, 0.3),
      p(0.08, 0.7),
      run(0.1, 0.3, 0.4, 0.3),
      run(0.1, 0.7, 0.6, 0.7),
    ],
  },
  {
    key: "warmup-movement",
    name: "Rörlighet och löpskolning",
    setup: "Uppvärmning längs kanten",
    trains: ["warmup", "running"],
    focus: "physical",
    zone: "wing",
    players: 0,
    minutes: 10,
    material: "Koner",
    points: [
      "Höga knän, hälspark, sidhopp",
      "Öka farten efter hand",
      "Avsluta med tre ruscher",
    ],
    fits: {},
    drawing: [
      { k: "cone", u: 0.1, v: 0.5 },
      { k: "cone", u: 0.9, v: 0.5 },
      run(0.12, 0.5, 0.88, 0.5),
      p(0.06, 0.4),
      p(0.06, 0.6),
    ],
  },
  {
    key: "cool-down",
    name: "Nedvarvning",
    setup: "Lugn löpning och stretch",
    trains: ["running", "warmup"],
    focus: "physical",
    zone: "half",
    players: 0,
    minutes: 10,
    material: "",
    points: [
      "Lugnt tempo",
      "Stretcha stora muskelgrupper",
      "Kort genomgång av passet",
    ],
    fits: {},
    drawing: [],
  },
  {
    key: "corners-attack",
    name: "Hörnor anfall",
    setup: "Inövade löpningar mot zon",
    trains: ["setpieces", "shooting"],
    focus: "tactics",
    zone: "box",
    players: 12,
    minutes: 12,
    material: "Bollar, västar",
    points: [
      "Tre löpare, en på målvakten",
      "Blockera för huvudspelaren",
      "Retur vid straffområdeskanten",
    ],
    fits: { "game.corners_attack": [] },
    drawing: [
      gk(0.96, 0.5),
      p(1, 0.02),
      p(0.55, 0.4),
      p(0.5, 0.55),
      p(0.6, 0.65),
      p(0.05, 0.5),
      o(0.85, 0.45),
      o(0.85, 0.6),
      o(0.8, 0.35),
      pass(1, 0.02, 0.88, 0.5),
      run(0.55, 0.4, 0.86, 0.38),
      run(0.5, 0.55, 0.88, 0.52),
    ],
  },
  {
    key: "goalkeeper-handling",
    name: "Målvaktsträning",
    setup: "Grepp, fall och utspark",
    trains: ["goalkeeper"],
    focus: "technique",
    zone: "box",
    players: 2,
    minutes: 15,
    material: "Bollar",
    points: ["Händerna bakom bollen", "Fall framåt", "Snabbt upp, spela ut"],
    fits: { "game.gk_distribution": ["short", "mixed", "long"] },
    drawing: [gk(0.95, 0.5), p(0.45, 0.5), pass(0.45, 0.5, 0.92, 0.4)],
  },
];

export const LIBRARY_BY_KEY = new Map(LIBRARY.map((e) => [e.key, e]));

/** Turns a library exercise into one placed on an area of the pitch. */
export function fromLibrary(
  lib: LibraryExercise,
  area: Rect = ZONES[lib.zone],
  zone: ZoneKey = lib.zone,
): Exercise {
  const at = (u: number, v: number) => ({
    x: Math.round((area.x0 + u * width(area)) * 10) / 10,
    y: Math.round((area.y0 + v * height(area)) * 10) / 10,
  });
  const items: Item[] = lib.drawing.map((d) => {
    const a = at(d.u, d.v);
    const b = d.u2 !== undefined && d.v2 !== undefined ? at(d.u2, d.v2) : null;
    return {
      id: uid(),
      kind: d.k,
      ...a,
      ...(b ? { x2: b.x, y2: b.y } : {}),
      ...(d.label ? { label: d.label } : {}),
      ...(d.facing ? { facing: d.facing } : {}),
    };
  });
  return {
    id: uid(),
    name: lib.name,
    libraryKey: lib.key,
    zone,
    area,
    players: lib.players || null,
    material: lib.material,
    points: [...lib.points],
    items,
  };
}

export type Suggestion = {
  exercise: LibraryExercise;
  /** The club's identity answers it fits, as the answers read in Identitet. */
  identity: string[];
};

/**
 * Exercises for what the coach wants to train: those that train it first,
 * then those that fit the chosen area and the club's identity, and those the
 * expected number of players can do.
 */
export function suggest(
  want: TrainTag | null,
  {
    zone,
    answers,
    players,
    limit = 4,
  }: {
    zone?: ZoneKey | null;
    answers?: Answers;
    players?: number | null;
    limit?: number;
  },
): Suggestion[] {
  const scored = LIBRARY.filter((e) => !want || e.trains.includes(want)).map(
    (exercise, index) => {
      const identity = identityMatches(exercise, answers ?? {});
      let score = 0;
      if (want && exercise.trains[0] === want) score += 3;
      if (zone && zone !== "custom" && exercise.zone === zone) score += 2;
      score += identity.length * 2;
      if (players != null && exercise.players > players) score -= 5;
      return { exercise, identity, score, index };
    },
  );
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored
    .slice(0, limit)
    .map(({ exercise, identity }) => ({ exercise, identity }));
}

/** The labels of the identity answers an exercise fits. */
export function identityMatches(
  exercise: Pick<LibraryExercise, "fits">,
  answers: Answers,
): string[] {
  const out: string[] = [];
  for (const [key, values] of Object.entries(exercise.fits)) {
    const value = answers[key];
    if (!value || (values.length && !values.includes(value))) continue;
    const label = QUESTIONS[key]?.options.find(
      (opt) => opt.value === value,
    )?.label;
    if (label) out.push(label);
  }
  return out;
}
