import "server-only";
import { requireStaffTab, type StaffTabContext } from "@/lib/staff-tabs/data";
import { loadOwnButtons } from "./data";
import { PLAYER_BUTTONS, TEAM_BUTTONS, type ScoutButton } from "./model";

/**
 * For the opponent pages: the staff context, or "denied" when the member's
 * role doesn't work with opponents (the database hides the reports from them
 * too). Null when the club has no team.
 */
export async function requireOpponentScouting(clubId: string): Promise<StaffTabContext | "denied" | null> {
  const context = await requireStaffTab(clubId);
  if (!context) return null;
  return context.access.opponents ? context : "denied";
}

/** The built-in buttons followed by the club's own, per kind. */
export async function loadButtons(context: StaffTabContext): Promise<{ team: ScoutButton[]; player: ScoutButton[] }> {
  const own = await loadOwnButtons(context.supabase, context.team.id);
  return {
    team: [...TEAM_BUTTONS, ...own.filter((b) => b.kind === "team")],
    player: [...PLAYER_BUTTONS, ...own.filter((b) => b.kind === "player")],
  };
}

export const OPPONENTS_DENIED = "Motståndarrapporter är för scouter, analytiker, tränare, sportchef och admins. Be en admin om du behöver dem.";
