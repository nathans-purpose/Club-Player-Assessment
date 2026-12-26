// Reads a training plan from the database or from the page and drops what
// doesn't fit, so an old or tampered value never breaks the page.

import { z } from "zod";
import {
  FOCUSES,
  MAX_EXERCISES,
  MAX_ITEMS,
  MAX_PARTS,
  MAX_POINTS,
  normalize,
  ZONE_KEYS,
  type Exercise,
  type Item,
  type Part,
  type TrainingPlan,
} from "./model";

const id = z.string().min(1).max(64);
const x = z.number().finite().min(-5).max(110);
const y = z.number().finite().min(-5).max(73);
const KINDS = [
  "player",
  "opponent",
  "neutral",
  "keeper",
  "cone",
  "goal",
  "ball",
  "run",
  "pass",
] as const;

const itemSchema = z.object({
  id,
  kind: z.enum(KINDS),
  x,
  y,
  x2: x.optional(),
  y2: y.optional(),
  label: z.string().trim().max(14).optional().catch(undefined),
  playerId: z.string().uuid().optional().catch(undefined),
  line: z.enum(["gk", "def", "mid", "att"]).optional().catch(undefined),
  facing: z.enum(["left", "right", "up", "down"]).optional().catch(undefined),
});

const rectSchema = z.object({ x0: x, y0: y, x1: x, y1: y });

const exerciseSchema = z.object({
  id,
  name: z.string().trim().max(60).catch(""),
  libraryKey: z.string().max(60).optional().catch(undefined),
  zone: z.enum([...ZONE_KEYS, "custom"]).catch("custom"),
  area: rectSchema,
  players: z.number().int().min(0).max(80).nullable().catch(null),
  material: z.string().trim().max(120).catch(""),
  points: z.array(z.string().trim().max(120)).max(MAX_POINTS).catch([]),
  items: z.array(z.unknown()).max(MAX_ITEMS).catch([]),
});

const partSchema = z.object({
  id,
  minutes: z.number().int().min(1).max(120).catch(15),
  focus: z.enum(FOCUSES).catch("technique"),
  exercises: z.array(z.unknown()).max(MAX_EXERCISES).catch([]),
});

function readItem(raw: unknown): Item | null {
  const r = itemSchema.safeParse(raw);
  if (!r.success) return null;
  const item = r.data;
  const arrow = item.kind === "run" || item.kind === "pass";
  if (arrow && (item.x2 === undefined || item.y2 === undefined)) return null;
  const out: Item = { id: item.id, kind: item.kind, x: item.x, y: item.y };
  if (arrow) Object.assign(out, { x2: item.x2, y2: item.y2 });
  if (item.label) out.label = item.label;
  if (
    item.playerId &&
    ["player", "opponent", "neutral", "keeper"].includes(item.kind)
  )
    out.playerId = item.playerId;
  if (item.line) out.line = item.line;
  if (item.kind === "goal") out.facing = item.facing ?? "right";
  return out;
}

function readExercise(raw: unknown): Exercise | null {
  const r = exerciseSchema.safeParse(raw);
  if (!r.success) return null;
  const e = r.data;
  const area = normalize(e.area);
  if (area.x1 - area.x0 < 2 || area.y1 - area.y0 < 2) return null;
  return {
    id: e.id,
    name: e.name,
    ...(e.libraryKey ? { libraryKey: e.libraryKey } : {}),
    zone: e.zone,
    area,
    players: e.players,
    material: e.material,
    points: e.points.filter(Boolean),
    items: e.items.map(readItem).filter((i): i is Item => i !== null),
  };
}

export function readParts(raw: unknown): Part[] {
  if (!Array.isArray(raw)) return [];
  const parts: Part[] = [];
  for (const entry of raw.slice(0, MAX_PARTS)) {
    const r = partSchema.safeParse(entry);
    if (!r.success) continue;
    parts.push({
      id: r.data.id,
      minutes: r.data.minutes,
      focus: r.data.focus,
      exercises: r.data.exercises
        .map(readExercise)
        .filter((e): e is Exercise => e !== null),
    });
  }
  return parts;
}

export const planInput = z.object({
  id: z.string().uuid(),
  heldOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startsAt: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .nullable(),
  title: z.string().trim().max(80),
  expectedPlayers: z.number().int().min(0).max(80).nullable(),
  absent: z.array(z.string().uuid()).max(80),
  parts: z.array(z.unknown()).max(MAX_PARTS),
});

export type PlanRow = {
  id: string;
  held_on: string;
  starts_at: string | null;
  title: string;
  expected_players: number | null;
  absent: unknown;
  parts: unknown;
};

export function planFromRow(row: PlanRow): TrainingPlan {
  return {
    id: row.id,
    heldOn: row.held_on,
    startsAt: row.starts_at ? row.starts_at.slice(0, 5) : null,
    title: row.title,
    expectedPlayers: row.expected_players,
    absent: Array.isArray(row.absent)
      ? row.absent
          .filter((v): v is string => typeof v === "string")
          .slice(0, 80)
      : [],
    parts: readParts(row.parts),
  };
}
