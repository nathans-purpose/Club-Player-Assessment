"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadClubContext } from "@/lib/assessment/data";
import { parseFeatures } from "@/lib/settings/features";

export type FeaturesState = { status: "idle" | "saved" | "error"; message?: string };

/**
 * Saves which optional parts the club uses. From Kom igång, `next` is the
 * following step and the admin goes there once it is saved.
 */
export async function saveFeatures(
  clubId: string,
  next: string | null,
  _prev: FeaturesState,
  formData: FormData,
): Promise<FeaturesState> {
  const context = await loadClubContext(clubId);
  if (!context) return { status: "error", message: "Du är inte inloggad längre. Logga in och försök igen." };
  if (context.role !== "admin") return { status: "error", message: "Bara klubbens admins kan välja funktioner." };
  const features = parseFeatures(formData.getAll("features"));
  const { error } = await context.supabase.from("clubs").update({ features }).eq("id", clubId);
  if (error) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  revalidatePath(`/klubb/${clubId}`, "layout");
  // Only our own onboarding paths, never a URL from the form.
  if (next !== null && next.startsWith(`/kom-igang/${clubId}/`)) redirect(next);
  return { status: "saved" };
}
