"use server";

import { revalidatePath } from "next/cache";
import { isUuid, loadClubContext } from "@/lib/assessment/data";

export type DecisionResult = { ok: true } | { ok: false; message: string };

/** Marks a player as staying or not this season; null clears the mark. The database checks who may. */
export async function setSquadDecision(
  clubId: string,
  playerId: string,
  status: "staying" | "leaving" | null,
): Promise<DecisionResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  if (!context.activeSeason) return { ok: false, message: "Laget har ingen aktiv säsong." };
  if (!isUuid(playerId) || (status !== null && status !== "staying" && status !== "leaving")) {
    return { ok: false, message: "Det gick inte att spara. Försök igen." };
  }
  const { error } = await context.supabase.rpc("set_squad_decision", {
    p_season_id: context.activeSeason.id,
    p_player_id: playerId,
    p_status: status,
  });
  if (error) {
    return {
      ok: false,
      message: /Not allowed/.test(error.message)
        ? "Du har inte behörighet att fastställa truppen. En admin väljer vilka roller som får göra det."
        : "Det gick inte att spara. Försök igen.",
    };
  }
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}
