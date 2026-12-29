"use server";

import { redirect } from "next/navigation";
import { finishTemporaryPassword } from "@/lib/accounts";
import { MIN_PASSWORD_LENGTH } from "@/lib/config";
import { namePath, needsName } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { TEMP_PASSWORD_KEY } from "@/lib/temp-password";

export type ChangePasswordState = { status: "idle" | "error"; message?: string };

/** First sign-in after an invitation: the person's own password replaces the temporary one. */
export async function chooseOwnPassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { status: "error", message: `Lösenordet måste ha minst ${MIN_PASSWORD_LENGTH} tecken.` };
  }
  if (password !== confirm) return { status: "error", message: "Lösenorden är inte likadana." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/logga-in");
  if (!data?.claims?.app_metadata?.[TEMP_PASSWORD_KEY]) redirect("/");

  const { error } = await finishTemporaryPassword(userId, password);
  if (error === "weak") {
    return { status: "error", message: "Lösenordet är för svagt. Välj ett längre eller mindre vanligt lösenord." };
  }
  if (error) return { status: "error", message: "Det gick inte att spara lösenordet. Försök igen." };

  // A fresh session without the temporary-password mark, so the app opens:
  // signing in again with the new password also proves it works.
  const email = String(data.claims.email ?? "");
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) redirect("/logga-in");
  // New accounts choose the name others see before the start page opens.
  if (await needsName(supabase, userId)) redirect(namePath("/"));
  redirect("/");
}
