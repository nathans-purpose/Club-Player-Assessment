"use server";

import { redirect } from "next/navigation";
import { saveReviewedPlayers } from "@/lib/players/save";
import { createClient } from "@/lib/supabase/server";

export type SavePlayersState = { status: "idle" | "error"; message?: string };

/** Saves the reviewed rows as players of the club's first team. */
export async function savePlayers(
  clubId: string,
  _prev: SavePlayersState,
  formData: FormData,
): Promise<SavePlayersState> {
  const supabase = await createClient();
  const { data: team } = await supabase
    .from("teams")
    .select("id")
    .eq("club_id", clubId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!team) return { status: "error", message: "Laget hittades inte." };

  const message = await saveReviewedPlayers(
    supabase,
    team.id,
    formData,
    "Lägg till minst en spelare, eller hoppa över steget.",
  );
  if (message) return { status: "error", message };

  redirect(`/kom-igang/${clubId}/ledare`);
}
