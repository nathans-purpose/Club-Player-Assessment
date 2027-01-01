"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteOwnAccount } from "@/lib/accounts";
import { MIN_PASSWORD_LENGTH } from "@/lib/config";
import { cleanPersonName } from "@/lib/profile";
import { safeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

export type PasswordState = { status: "idle" | "saved" | "error"; message?: string };

/** Sets or changes the signed-in user's password, so they can skip the email link next time. */
export async function setPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < MIN_PASSWORD_LENGTH) {
    return { status: "error", message: `Lösenordet måste ha minst ${MIN_PASSWORD_LENGTH} tecken.` };
  }
  if (password !== confirm) {
    return { status: "error", message: "Lösenorden är inte likadana." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    switch (error.code) {
      case "weak_password":
        return { status: "error", message: "Lösenordet är för svagt. Välj ett längre eller mindre vanligt lösenord." };
      case "same_password":
        return { status: "error", message: "Det är redan ditt lösenord." };
      case "reauthentication_needed":
        return {
          status: "error",
          message: "Av säkerhetsskäl behöver du logga ut och logga in med en ny länk innan du byter lösenord.",
        };
      default:
        return { status: "error", message: "Det gick inte att spara lösenordet. Försök igen." };
    }
  }
  return { status: "saved" };
}

export type NameState = { status: "idle" | "saved" | "error"; message?: string; name?: string };

/**
 * Saves the name others in the club see instead of the email address. With a
 * `next` path (the first-sign-in question), goes on there once saved.
 */
export async function setName(_prev: NameState, formData: FormData): Promise<NameState> {
  const raw = String(formData.get("name") ?? "");
  const checked = cleanPersonName(raw);
  if ("error" in checked) return { status: "error", message: checked.error, name: raw };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/logga-in?next=/konto");

  const { error } = await supabase.from("profiles").update({ full_name: checked.name }).eq("id", userId);
  if (error) return { status: "error", message: "Det gick inte att spara namnet. Försök igen.", name: raw };

  const next = formData.get("next");
  if (typeof next === "string" && next) redirect(safeNextPath(next));
  revalidatePath("/", "layout");
  return { status: "saved", name: checked.name };
}

export type DeleteAccountResult = { ok: false; message: string };

/** The word the person types to confirm that the account goes for good. */
const DELETE_ACCOUNT_WORD = "RADERA";

/**
 * Deletes the signed-in person's own account and everything Regia keeps
 * about them (TJ, 2027-01-01). Refused while a club would be left without an
 * admin. Redirects to the login page when it is done.
 */
export async function deleteMyAccount(confirmWord: string): Promise<DeleteAccountResult> {
  if (confirmWord.trim().toUpperCase() !== DELETE_ACCOUNT_WORD) {
    return { ok: false, message: `Skriv ${DELETE_ACCOUNT_WORD} för att radera kontot.` };
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/logga-in?next=/konto");

  const { data: blockers, error } = await supabase.rpc("account_deletion_blockers");
  if (error) return { ok: false, message: "Det gick inte att radera kontot. Försök igen." };
  if ((blockers ?? []).length > 0) {
    return { ok: false, message: "Lämna över eller radera dina klubbar först, se listan ovanför knappen." };
  }
  if (!(await deleteOwnAccount(userId))) {
    return { ok: false, message: "Det gick inte att radera kontot. Försök igen eller kontakta oss." };
  }
  // The account is gone; clear this browser's session cookies too.
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/logga-in?konto=raderat");
}
