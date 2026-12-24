"use server";

import { revalidatePath } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { syncTeamTables } from "@/lib/table/data";

export type RefreshState = { status: "idle" | "done" | "error"; message?: string };

/** "Uppdatera nu": fetches the team's tables from the federation again. Admins only (only they can use the key). */
export async function refreshTables(clubId: string): Promise<RefreshState> {
  const context = await loadClubContext(clubId);
  if (!context?.team) return { status: "error", message: "Du är inte inloggad längre. Logga in och försök igen." };
  if (context.role !== "admin") return { status: "error", message: "Bara klubbens admins kan hämta tabellen." };
  const { data } = await context.supabase.from("teams").select("fogis_team_id").eq("id", context.team.id).maybeSingle();
  const result = await syncTeamTables(context, { id: context.team.id, fogisTeamId: data?.fogis_team_id ?? null });
  revalidatePath(`/klubb/${clubId}`, "layout");
  return result.ok ? { status: "done", message: `Uppdaterat: ${result.count} tabeller.` } : { status: "error", message: result.message };
}
