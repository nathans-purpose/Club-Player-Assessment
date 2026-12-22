// Reads a tactic from the database or from the page, and drops anything that
// doesn't fit (an unknown formation, a role from another position group, a
// board that is too big), so a tampered or old value never breaks the page.

import { z } from "zod";
import { findTacticalRole } from "@/lib/playing-idea/formations";
import { isTacticFormation, positionKind, slotsOf } from "./formations";
import {
  MAX_BENCH,
  MAX_NOTES,
  MAX_SHAPES,
  MAX_SITUATIONS,
  MAX_STEPS,
  MENTALITIES,
  SHAPE_KINDS,
  emptyLayout,
  newSituation,
  type Layout,
  type Situation,
  type Tactic,
} from "./model";

const coord = z.number().finite().min(-10).max(110);
const point = z.object({ x: coord, y: coord });
const id = z.string().min(1).max(64);
const tokenKey = z.string().regex(/^(h:[a-z0-9]{1,6}|a:\d{1,2}|ball)$/);

const stepSchema = z.object({
  id,
  title: z.string().trim().max(60).catch(""),
  tokens: z.record(tokenKey, point).refine((t) => Object.keys(t).length <= 30),
  shapes: z.array(z.object({ id, kind: z.enum(SHAPE_KINDS), from: point, to: point })).max(MAX_SHAPES),
  notes: z.array(z.object({ id, at: point, text: z.string().trim().min(1).max(120) })).max(MAX_NOTES),
});

const slotKey = z.string().regex(/^[a-z0-9]{1,6}$/);
const layoutSchema = z.object({
  in: z.record(slotKey, point).catch({}),
  out: z.record(slotKey, point).catch({}),
  kinds: z.record(slotKey, z.string().max(8)).catch({}),
});

const situationSchema = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  phase: z.enum(["in", "out"]),
  showOpponents: z.boolean(),
  opponentFormation: z.string().refine(isTacticFormation),
  steps: z.array(stepSchema).min(1).max(MAX_STEPS),
});

export const tacticInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  formationIn: z.string().refine(isTacticFormation),
  formationOut: z.string().refine(isTacticFormation),
  mentality: z.enum(MENTALITIES),
  lineup: z.record(z.string().max(8), z.uuid()),
  roles: z.record(z.string().max(8), z.string().max(40)),
  bench: z.array(z.uuid()).max(MAX_BENCH),
  situations: z.array(situationSchema).max(MAX_SITUATIONS),
  notes: z.string().trim().max(2000),
  layout: layoutSchema.catch(emptyLayout()),
});

/** Keeps only roles that exist for the slot's position group, and places that exist. */
export function tidy(tactic: Tactic): Tactic {
  const slots = slotsOf(tactic.formationIn);
  const keys = new Set(slots.map((s) => s.key));
  const roles: Record<string, string> = {};
  for (const slot of slots) {
    const role = tactic.roles[slot.key];
    if (role && findTacticalRole(slot.group, role)) roles[slot.key] = role;
  }
  const lineup = Object.fromEntries(Object.entries(tactic.lineup).filter(([k]) => keys.has(k)));
  return { ...tactic, roles, lineup, layout: tidyLayout(tactic.layout, slots) };
}

/** Only places that exist, and position names that exist and keep the keeper in goal. */
function tidyLayout(layout: Layout | undefined, slots: ReturnType<typeof slotsOf>): Layout {
  const clean = emptyLayout();
  if (!layout) return clean;
  for (const slot of slots) {
    if (layout.in[slot.key]) clean.in[slot.key] = layout.in[slot.key]!;
    if (layout.out[slot.key]) clean.out[slot.key] = layout.out[slot.key]!;
    const kind = positionKind(layout.kinds[slot.key]);
    if (kind && kind.key !== slot.key && (kind.group === "GK") === (slot.group === "GK")) clean.kinds[slot.key] = kind.key;
  }
  return clean;
}

/** A row from team_tactics → a tactic. Bad parts fall back to empty. */
export function tacticFromRow(row: {
  id: string;
  name: string;
  formation_in: string;
  formation_out: string;
  mentality: string;
  lineup: unknown;
  roles: unknown;
  bench: unknown;
  situations: unknown;
  notes: string | null;
  layout?: unknown;
}): Tactic {
  const formationIn = isTacticFormation(row.formation_in) ? row.formation_in : "4-4-2";
  const formationOut = isTacticFormation(row.formation_out) ? row.formation_out : formationIn;
  const parsedSituations = z.array(z.unknown()).catch([]).parse(row.situations);
  const situations: Situation[] = parsedSituations.flatMap((s) => {
    const r = situationSchema.safeParse(s);
    return r.success ? [r.data] : [];
  });
  const tactic: Tactic = {
    id: row.id,
    name: row.name,
    formationIn,
    formationOut,
    mentality: (MENTALITIES as readonly string[]).includes(row.mentality) ? (row.mentality as Tactic["mentality"]) : "balanced",
    lineup: z.record(z.string(), z.string()).catch({}).parse(row.lineup),
    roles: z.record(z.string(), z.string()).catch({}).parse(row.roles),
    bench: z.array(z.string()).catch([]).parse(row.bench).slice(0, MAX_BENCH),
    situations: situations.length ? situations : [newSituation({ formationIn, formationOut }, "Uppspel")],
    notes: row.notes ?? "",
    layout: layoutSchema.catch(emptyLayout()).parse(row.layout ?? {}),
  };
  return tidy(tactic);
}
