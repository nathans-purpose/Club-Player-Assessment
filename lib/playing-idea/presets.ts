// Ready-made playing styles: a quick start that fills in the basic questions,
// a formation and roles. Choosing one is an answer, so its details are saved
// too, from what the basic answers suggest (presetAnswers).

import type { Answers } from "./questions";
import { FORMATION_IN, FORMATION_OUT, GAME_SECTIONS, roleKey } from "./questions";

export type Preset = { key: string; name: string; description: string; answers: Answers };

export const PRESETS: Preset[] = [
  {
    key: "direct",
    name: "Direkt spel",
    description: "Långt mot en target, vinna andrabollar, inlägg från kanterna.",
    answers: {
      "game.style": "long",
      "game.block": "mid",
      "game.transition_attack": "counter",
      "game.set_piece_focus": "high",
      [FORMATION_IN]: "4-4-2",
      [FORMATION_OUT]: "4-4-2",
      [roleKey("gk")]: "classic_gk",
      [roleKey("lcb")]: "stopper",
      [roleKey("rcb")]: "stopper",
      [roleKey("lb")]: "defensive_fb",
      [roleKey("rb")]: "defensive_fb",
      [roleKey("lm")]: "wide_winger",
      [roleKey("rm")]: "wide_winger",
      [roleKey("lcm")]: "pressing_mid",
      [roleKey("rcm")]: "box_to_box",
      [roleKey("lst")]: "target",
      [roleKey("rst")]: "runner",
    },
  },
  {
    key: "possession",
    name: "Bollinnehav",
    description: "Kort spel genom mitten, tålamod och många spelare runt bollen.",
    answers: {
      "game.style": "possession",
      "game.block": "mid",
      "game.transition_attack": "keep",
      "game.set_piece_focus": "normal",
      [FORMATION_IN]: "4-3-3",
      [FORMATION_OUT]: "4-1-4-1",
      [roleKey("gk")]: "ball_playing_gk",
      [roleKey("lcb")]: "ball_playing_cb",
      [roleKey("rcb")]: "ball_playing_cb",
      [roleKey("lb")]: "inverted_fb",
      [roleKey("rb")]: "attacking_fb",
      [roleKey("dm")]: "anchor",
      [roleKey("lcm")]: "playmaker",
      [roleKey("rcm")]: "attacking_mid",
      [roleKey("lw")]: "inside_forward",
      [roleKey("rw")]: "wide_winger",
      [roleKey("st")]: "false_nine",
    },
  },
  {
    key: "counter",
    name: "Kontring",
    description: "Lågt block, vinna bollen och snabbt på djupet.",
    answers: {
      "game.style": "direct",
      "game.block": "low",
      "game.transition_attack": "counter",
      "game.set_piece_focus": "high",
      [FORMATION_IN]: "4-4-2",
      [FORMATION_OUT]: "4-4-2",
      [roleKey("gk")]: "classic_gk",
      [roleKey("lcb")]: "stopper",
      [roleKey("rcb")]: "covering_cb",
      [roleKey("lb")]: "defensive_fb",
      [roleKey("rb")]: "defensive_fb",
      [roleKey("lm")]: "working_winger",
      [roleKey("rm")]: "working_winger",
      [roleKey("lcm")]: "anchor",
      [roleKey("rcm")]: "box_to_box",
      [roleKey("lst")]: "runner",
      [roleKey("rst")]: "poacher",
    },
  },
  {
    key: "high_press",
    name: "Hög press",
    description: "Vinna bollen högt upp, återerövra direkt, högt tempo.",
    answers: {
      "game.style": "direct",
      "game.block": "high",
      "game.transition_attack": "counter",
      "game.set_piece_focus": "normal",
      "physical.intensity": "high",
      [FORMATION_IN]: "4-3-3",
      [FORMATION_OUT]: "4-3-3",
      [roleKey("gk")]: "sweeper_gk",
      [roleKey("lcb")]: "covering_cb",
      [roleKey("rcb")]: "ball_playing_cb",
      [roleKey("lb")]: "attacking_fb",
      [roleKey("rb")]: "attacking_fb",
      [roleKey("dm")]: "pressing_mid",
      [roleKey("lcm")]: "box_to_box",
      [roleKey("rcm")]: "pressing_mid",
      [roleKey("lw")]: "inside_forward",
      [roleKey("rw")]: "inside_forward",
      [roleKey("st")]: "pressing_forward",
    },
  },
  {
    key: "wing_play",
    name: "Kantspel",
    description: "Bredd, ytterbackar som överlappar och många inlägg.",
    answers: {
      "game.style": "mixed",
      "game.crosses": "high",
      "game.width": "wide",
      "game.block": "mid",
      "game.transition_attack": "mixed",
      "game.set_piece_focus": "high",
      [FORMATION_IN]: "3-5-2",
      [FORMATION_OUT]: "5-3-2",
      [roleKey("gk")]: "classic_gk",
      [roleKey("lcb")]: "wide_cb",
      [roleKey("ccb")]: "stopper",
      [roleKey("rcb")]: "wide_cb",
      [roleKey("lwb")]: "wing_back",
      [roleKey("rwb")]: "wing_back",
      [roleKey("dm")]: "anchor",
      [roleKey("lcm")]: "box_to_box",
      [roleKey("rcm")]: "playmaker",
      [roleKey("lst")]: "target",
      [roleKey("rst")]: "poacher",
    },
  },
];

export function findPreset(key: string): Preset | undefined {
  return PRESETS.find((p) => p.key === key);
}

/** Everything a preset answers: its own answers and the details they suggest. */
export function presetAnswers(preset: Preset): Answers {
  const answers: Answers = { ...preset.answers };
  for (const q of GAME_SECTIONS.flatMap((s) => s.details)) {
    const value = answers[q.key] ?? q.derive?.(answers);
    if (value !== undefined && q.options.some((o) => o.value === value)) answers[q.key] = value;
  }
  return answers;
}
