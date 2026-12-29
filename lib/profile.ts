import type { SupabaseClient } from "@supabase/supabase-js";

/** The longest name a person can choose ("Vad ska du kallas?"). */
export const MAX_NAME_LENGTH = 80;

/**
 * Checks a chosen name. Returns the trimmed name, or a Swedish error. Email
 * addresses are refused: others only ever see the name, never the address.
 */
export function cleanPersonName(raw: string): { name: string } | { error: string } {
  // Invisible characters and ones that turn the text around can make a name
  // look like someone else's, so they go; the rest is stored composed (NFC).
  const name = raw
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim();
  if (!name) return { error: "Skriv vad du vill kallas." };
  if (name.length > MAX_NAME_LENGTH) return { error: `Namnet får vara högst ${MAX_NAME_LENGTH} tecken.` };
  if (name.includes("@"))
    return {
      error: "Skriv ett namn, inte en e-postadress. Din e-postadress visas bara för dig.",
    };
  return { name };
}

/** A person as others see them: their chosen name, or a neutral fallback such as their role. */
export function personName(fullName: string | null | undefined, fallback: string): string {
  return fullName?.trim() || fallback;
}

/** Whether the signed-in person still has to choose the name others see. */
export async function needsName(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return !data?.full_name;
}

/** Where to send someone who has no name yet, keeping where they were going. */
export function namePath(next?: string | null): string {
  return next && next !== "/" ? `/konto/namn?next=${encodeURIComponent(next)}` : "/konto/namn";
}
