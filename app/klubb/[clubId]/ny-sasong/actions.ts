"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext, VIEW_SEASON_COOKIE } from "@/lib/assessment/data";

export type StartResult = { ok: true } | { ok: false; message: string };

const schema = z.object({
  leaving: z.array(z.string().refine(isUuid)).max(500),
  removeScouted: z.array(z.string().refine(isUuid)).max(500),
});

/**
 * Closes the active season and starts the next (start_new_season). The
 * database checks who may do it; nothing is deleted except the scouted
 * players the member chose to remove.
 */
export async function startSeason(clubId: string, input: { leaving: string[]; removeScouted: string[] }): Promise<StartResult> {
  if (!isUuid(clubId)) return { ok: false, message: "Klubben finns inte." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Valen kunde inte läsas. Ladda om sidan och försök igen." };
  const context = await loadClubContext(clubId);
  if (!context?.team) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { error } = await context.supabase.rpc("start_new_season", {
    p_team_id: context.team.id,
    p_leaving: parsed.data.leaving,
    p_remove_scouted: parsed.data.removeScouted,
  });
  if (error) {
    if (error.message.includes("Not allowed")) return { ok: false, message: "Du får inte starta en ny säsong. Be en admin." };
    return { ok: false, message: "Det gick inte att starta säsongen. Försök igen." };
  }
  (await cookies()).delete(VIEW_SEASON_COOKIE);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}
