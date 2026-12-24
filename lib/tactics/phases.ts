// The four ways to look at a shape: with the ball, without the ball, the two
// blended (each player halfway between where they stand in the two phases), or
// both side by side. The same choice is offered wherever a formation is shown
// (Identitet › Formation och roller, Taktik), and Hem shows the blended shape.

import type { Slot } from "@/lib/playing-idea/formations";
import { matchSlots, slotsOf } from "./formations";

export const PITCH_VIEWS = ["in", "out", "mix", "both"] as const;
export type PitchView = (typeof PITCH_VIEWS)[number];

export const PITCH_VIEW_LABELS: Record<PitchView, string> = {
  in: "Med boll",
  out: "Utan boll",
  mix: "Sammanlagt",
  both: "Båda",
};

export const PITCH_VIEW_HINTS: Record<PitchView, string> = {
  in: "Var spelarna står när laget har bollen.",
  out: "Var spelarna står när motståndarna har bollen.",
  mix: "Varje spelare mitt emellan sin plats med och utan boll.",
  both: "Med boll och utan boll bredvid varandra.",
};

type Point = { x: number; y: number };

/** Halfway between two points, rounded to a tenth of a percent. */
export function midpoint(a: Point, b: Point): Point {
  return { x: Math.round(((a.x + b.x) / 2) * 10) / 10, y: Math.round(((a.y + b.y) / 2) * 10) / 10 };
}

/** One player in both phases: the slot with the ball, the slot without, and the place between them. */
export type PhasePair = { inSlot: Slot; outSlot: Slot; mix: Point };

/**
 * Pairs each slot with the ball with one slot without it, so the same player
 * is the same dot in every view (a left winger who drops to left midfield is
 * one player, not two). Always as many pairs as the formation with the ball
 * has players.
 */
export function phasePairs(formationIn: string, formationOut: string): PhasePair[] {
  const inSlots = slotsOf(formationIn);
  const outSlots = slotsOf(formationOut);
  const pairs = matchSlots(inSlots, outSlots);
  return inSlots.map((inSlot) => {
    const outSlot = outSlots.find((o) => o.key === pairs.get(inSlot.key)) ?? inSlot;
    return { inSlot, outSlot, mix: midpoint(inSlot, outSlot) };
  });
}

/** A dot on Hem's pitch: one player of the blended shape and the marked position it counts as. */
export type BlendedSpot = {
  key: string;
  /** The marked position with the ball, then without it: coverage uses the first the club counts. */
  codes: string[];
  label: string;
  x: number;
  y: number;
};

/**
 * The blended shape (Sammanlagt) of a tactic or a playing idea, with each dot
 * named by the position it is with the ball. `codeOf` turns a slot kind
 * ("lw") into the marked position ("VY") that coverage is counted for.
 */
export function blendedSpots(
  slots: readonly (Slot & { kind: string })[],
  outOf: (key: string) => Slot | undefined,
  codeOf: (kind: string) => string | undefined,
): BlendedSpot[] {
  return slots.flatMap((slot) => {
    const out = outOf(slot.key) ?? slot;
    const codes = [...new Set([codeOf(slot.kind), codeOf(out.key)].filter((c): c is string => Boolean(c)))];
    if (codes.length === 0) return [];
    const label = out.label === slot.label ? slot.label : `${slot.label} med boll, ${out.label.toLowerCase()} utan boll`;
    return [{ key: slot.key, codes, label, ...midpoint(slot, out) }];
  });
}
