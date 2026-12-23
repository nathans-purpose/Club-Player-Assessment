"use server";

import { refresh } from "next/cache";
import { parseShortName } from "@/lib/club/label";
import { createClient } from "@/lib/supabase/server";

export type DisplayOptionsState = { status: "idle" | "saved" | "error"; message?: string };

/** Club-wide display options; RLS lets only the club's admins change them. */
export async function saveDisplayOptions(
  clubId: string,
  _prev: DisplayOptionsState,
  formData: FormData,
): Promise<DisplayOptionsState> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clubs")
    .update({
      anonymous_leader_view: formData.get("anonymousLeaderView") === "on",
      screen_friendly: formData.get("screenFriendly") === "on",
    })
    .eq("id", clubId)
    .select("id");
  if (error || !data?.length) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  return { status: "saved" };
}

export type ShortNameState = { status: "idle" | "saved" | "error"; message?: string; value?: string | null };

/** The club's optional short name (e.g. SFC); RLS lets only the club's admins change it. */
export async function saveShortName(clubId: string, _prev: ShortNameState, formData: FormData): Promise<ShortNameState> {
  const parsed = parseShortName(String(formData.get("shortName") ?? ""));
  if (parsed === "invalid") {
    return { status: "error", message: "Förkortningen ska vara 2–5 bokstäver eller siffror, utan mellanslag." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("clubs").update({ short_name: parsed }).eq("id", clubId).select("id");
  if (error || !data?.length) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  refresh();
  return { status: "saved", value: parsed };
}
