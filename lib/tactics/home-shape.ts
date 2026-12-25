import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { isFormation } from "@/lib/playing-idea/formations";
import { FORMATION_IN, FORMATION_OUT } from "@/lib/playing-idea/questions";
import { outOfPossession, placedSlots, SLOT_POSITION, type Layout } from "./model";
import { tacticFromRow } from "./parse";
import { TACTIC_SELECT } from "./data";
import { blendedSpots, type BlendedSpot } from "./phases";

/**
 * The shape Hem draws: the team's first tactic (with the coach's own moves),
 * else the playing idea's formations, blended. Null when neither has a formation.
 */
export async function loadHomeShape(supabase: ClubContext["supabase"], teamId: string): Promise<BlendedSpot[] | null> {
  const { data } = await supabase
    .from("team_tactics")
    .select(TACTIC_SELECT)
    .eq("team_id", teamId)
    .order("sort_order")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  let shape: { formationIn: string; formationOut: string; layout?: Layout } | null = null;
  if (data) {
    shape = tacticFromRow(data as Parameters<typeof tacticFromRow>[0]);
  } else {
    const { data: rows } = await supabase
      .from("playing_idea_answers")
      .select("question_key, value")
      .eq("team_id", teamId)
      .in("question_key", [FORMATION_IN, FORMATION_OUT]);
    const value = (key: string) => rows?.find((r) => r.question_key === key)?.value;
    const formationIn = value(FORMATION_IN);
    if (isFormation(formationIn)) {
      const formationOut = value(FORMATION_OUT);
      shape = { formationIn, formationOut: isFormation(formationOut) ? formationOut : formationIn };
    }
  }
  if (!shape) return null;
  const out = outOfPossession(shape);
  return blendedSpots(placedSlots(shape), (key) => out.get(key), (kind) => SLOT_POSITION[kind]);
}

/** The coach's Taktik card on Hem: the tactic worked on last, its players on the pitch (TJ, 2026-12-24). */
export type HomeTactic = {
  id: string;
  name: string;
  formation: string;
  spots: { key: string; label: string; x: number; y: number; playerId: string | null; player: string | null; shirt: string | null }[];
};

export async function loadHomeTactic(supabase: ClubContext["supabase"], teamId: string): Promise<HomeTactic | null> {
  const { data } = await supabase
    .from("team_tactics")
    .select(`${TACTIC_SELECT}, updated_at`)
    .eq("team_id", teamId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const tactic = tacticFromRow(data as Parameters<typeof tacticFromRow>[0]);
  const ids = Object.values(tactic.lineup).filter(Boolean);
  const { data: players } = ids.length
    ? await supabase.from("players").select("id, full_name, shirt_number").in("id", ids)
    : { data: [] as { id: string; full_name: string; shirt_number: string | null }[] };
  const byId = new Map((players ?? []).map((p) => [p.id as string, p]));
  return {
    id: tactic.id,
    name: tactic.name,
    formation: tactic.formationIn,
    spots: placedSlots(tactic).map((slot) => {
      const p = byId.get(tactic.lineup[slot.key] ?? "");
      return {
        key: slot.key,
        label: slot.label,
        x: slot.x,
        y: slot.y,
        playerId: p ? (p.id as string) : null,
        player: p ? shortName(p.full_name as string) : null,
        shirt: (p?.shirt_number as string | null) ?? null,
      };
    }),
  };
}

/** "Albin Ekström" → "A. Ekström": fits under a dot on a small pitch. */
function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return full.trim();
  return `${parts[0]![0]}. ${parts.slice(1).join(" ")}`;
}
