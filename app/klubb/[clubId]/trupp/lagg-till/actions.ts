"use server";

import { redirect } from "next/navigation";
import { requireClubMember } from "@/lib/assessment/data";
import { saveReviewedPlayers } from "@/lib/players/save";
import { createClient } from "@/lib/supabase/server";
import type { SavePlayersState } from "@/app/kom-igang/[clubId]/spelare/actions";

/**
 * Trupp's "Lägg till spelare": saves the reviewed rows as players of the team
 * the admin is looking at (not the club's first team), then goes back to the
 * squad list.
 */
export async function addSquadPlayers(
  clubId: string,
  _prev: SavePlayersState,
  formData: FormData,
): Promise<SavePlayersState> {
  const context = await requireClubMember(clubId);
  if (
    context.role !== "admin" ||
    !context.canEditTeam ||
    context.viewingPast ||
    !context.team
  ) {
    return {
      status: "error",
      message: "Du kan inte lägga till spelare i det här laget.",
    };
  }

  const supabase = await createClient();
  const message = await saveReviewedPlayers(
    supabase,
    context.team.id,
    formData,
    "Lägg till minst en spelare.",
  );
  if (message) return { status: "error", message };

  redirect(`/klubb/${clubId}/trupp`);
}
