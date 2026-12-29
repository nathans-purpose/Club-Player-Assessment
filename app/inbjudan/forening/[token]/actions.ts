"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ClaimState = { status: "idle" | "error"; message?: string };

/** Accepts an invitation to start a club in Regia, then opens Kom igång's club step. */
export async function claimClubInvite(token: string): Promise<ClaimState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_club_invite", { p_token: token });
  if (error) return { status: "error", message: "Det gick inte att ta emot inbjudan. Den kan ha gått ut eller redan använts." };
  redirect("/kom-igang/klubb");
}
