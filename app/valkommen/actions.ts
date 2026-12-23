"use server";

import { CONTACT_MIN_FILL_MS, validateContact, type ContactField, type ContactInput } from "@/lib/platform/contact";
import { createClient } from "@/lib/supabase/server";

export type ContactState = {
  status: "idle" | "error" | "sent";
  message?: string;
  fieldErrors?: Partial<Record<ContactField, string>>;
  values?: ContactInput;
  /** Kept when the form comes back with errors, so a quick fix is not taken for a bot. */
  startedAt?: string;
};

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

/** The start page's contact form: saved for the platform's admins to read. */
export async function sendContactRequest(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const values: ContactInput = {
    name: text(formData, "name"),
    email: text(formData, "email").toLowerCase(),
    club: text(formData, "club"),
    message: text(formData, "message"),
  };

  // Bots fill the hidden field or send at once; pretend it went through.
  const startedAt = Number(formData.get("startedAt"));
  if (text(formData, "website") || !Number.isFinite(startedAt) || Date.now() - startedAt < CONTACT_MIN_FILL_MS) {
    return { status: "sent", values };
  }

  const fieldErrors = validateContact(values);
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors, values, startedAt: String(startedAt) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_contact_request", {
    p_name: values.name,
    p_email: values.email,
    p_club: values.club,
    p_message: values.message,
  });
  if (error) {
    return {
      status: "error",
      values,
      startedAt: String(startedAt),
      message: error.message.includes("rate_limited")
        ? "Vi har redan fått flera förfrågningar från den adressen i dag. Vi hör av oss."
        : "Det gick inte att skicka. Försök igen om en stund.",
    };
  }
  return { status: "sent", values };
}
