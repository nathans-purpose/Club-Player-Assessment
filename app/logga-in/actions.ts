"use server";

import { redirect } from "next/navigation";
import { spendTemporaryPassword } from "@/lib/accounts";
import { isValidEmail } from "@/lib/email";
import { namePath, needsName } from "@/lib/profile";
import { safeNextPath } from "@/lib/safe-redirect";
import { siteOrigin } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { CHANGE_PASSWORD_PATH, tempPasswordState } from "@/lib/temp-password";

export type MagicLinkState = {
  status: "idle" | "sent" | "error";
  message?: string;
  email?: string;
  /** Which field the error is about; "password" also offers a sign-in link instead. */
  field?: "email" | "password";
};

async function callbackUrl(next: string) {
  const url = new URL("/auth/callback", await siteOrigin());
  url.searchParams.set("next", safeNextPath(next));
  return url.toString();
}

/**
 * "Logga in" signs in with the password. With the password left empty it (and
 * Enter) emails a sign-in link instead, so people without a password still get
 * in. After a wrong password the form offers "Skicka inloggningslänk i
 * stället", which submits with intent "link" and ignores the password.
 */
export async function signInWithEmail(prev: MagicLinkState, formData: FormData): Promise<MagicLinkState> {
  if (formData.get("intent") === "password" && formData.get("password")) return signInWithPassword(formData);
  return sendMagicLink(prev, formData);
}

async function signInWithPassword(formData: FormData): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");

  if (!isValidEmail(email)) {
    return { status: "error", message: "Skriv en giltig e-postadress.", email, field: "email" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return {
      status: "error",
      message:
        error.status === 429
          ? "För många försök. Vänta en stund och försök igen."
          : "Fel e-postadress eller lösenord. Vi kan mejla en inloggningslänk i stället.",
      email,
      field: error.status === 429 ? undefined : "password",
    };
  }
  // A temporary password from an invitation: used once, then the person
  // chooses their own before anything else opens (TJ, 2026-12-29).
  const temp = tempPasswordState(data.user?.app_metadata);
  if (temp === "expired") {
    await supabase.auth.signOut();
    return {
      status: "error",
      message: "Det tillfälliga lösenordet har gått ut. Be den som bjöd in dig om ett nytt.",
      email,
    };
  }
  if (temp === "active" && data.user) {
    await spendTemporaryPassword(data.user.id);
    redirect(CHANGE_PASSWORD_PATH);
  }
  if (data.user && (await needsName(supabase, data.user.id))) redirect(namePath(safeNextPath(next)));
  redirect(safeNextPath(next));
}

export async function sendMagicLink(_prev: MagicLinkState, formData: FormData): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim();
  const next = String(formData.get("next") ?? "/");

  if (!isValidEmail(email)) {
    return { status: "error", message: "Skriv en giltig e-postadress.", email, field: "email" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: await callbackUrl(next) },
  });

  if (error) {
    return {
      status: "error",
      message:
        error.status === 429
          ? "För många försök. Vänta en stund och försök igen."
          : "Det gick inte att skicka länken. Försök igen.",
      email,
    };
  }
  return { status: "sent", email };
}

export async function signInWithGoogle(formData: FormData) {
  const next = String(formData.get("next") ?? "/");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: await callbackUrl(next) },
  });
  if (error || !data.url) {
    redirect("/logga-in?fel=google");
  }
  redirect(data.url);
}

export async function signOut(formData?: FormData) {
  const next = safeNextPath(formData?.get("next")?.toString(), "");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(next ? `/logga-in?next=${encodeURIComponent(next)}` : "/logga-in");
}
