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
