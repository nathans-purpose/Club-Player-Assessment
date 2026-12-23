"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Only platform admins get past RLS here; for anyone else these change nothing.

export async function setHandled(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const handled = formData.get("handled") === "1";
  const supabase = await createClient();
  await supabase
    .from("contact_requests")
    .update({ handled_at: handled ? new Date().toISOString() : null })
    .eq("id", id);
  revalidatePath("/forfragningar");
}

export async function deleteRequest(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  await supabase.from("contact_requests").delete().eq("id", id);
  revalidatePath("/forfragningar");
}

export async function setClubSignupOpen(formData: FormData) {
  const open = formData.get("open") === "1";
  const supabase = await createClient();
  await supabase.from("platform_settings").update({ club_signup_open: open }).eq("id", true);
  revalidatePath("/forfragningar");
}
