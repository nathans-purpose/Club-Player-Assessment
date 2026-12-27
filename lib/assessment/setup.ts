import "server-only";
import type { ClubContext } from "./data";

/**
 * May the signed-in member change how the team's players are assessed: the
 * way (per position or the same for everyone), the requirement profile and the
 * common list? The head coach and the sporting director may; the admins only
 * in a club where nobody holds either role (TJ 2026-12-27). Mirrors
 * can_edit_assessment() in 20270210000000_assessment_setup.sql.
 */
export async function canEditAssessment(context: Pick<ClubContext, "supabase" | "club" | "canEditTeam">): Promise<boolean> {
  if (!context.canEditTeam) return false;
  const { data } = await context.supabase.rpc("can_edit_assessment", { p_club_id: context.club.id });
  return data === true;
}
