"use server";

import { revalidatePath } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { cleanLayout } from "@/lib/home/custom";
import { loadHomeChoice } from "@/lib/home/custom-data";
import { isSituation } from "@/lib/home/situation";
import type { HomeSlot } from "@/lib/home/summary";
import { loadClubNav } from "@/lib/navigation/data";

export type HomeLayoutResult = { ok: true } | { ok: false; message: string };

/**
 * Saves a member's own Hem for one of their roles (TJ, 2026-12-26). Only the
 * cards of the role's pages are taken, and only if they fit Hem's six places.
 */
export async function saveHomeLayout(clubId: string, area: string, slots: HomeSlot[]): Promise<HomeLayoutResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const nav = await loadClubNav(clubId);
  // A situation's Hem is saved as '<area>-<situation>' (Dynamiskt Hem, TJ 2027-01-01).
  const [roleKey, situation] = area.split("-");
  if (situation !== undefined && !isSituation(situation)) return { ok: false, message: "Det läget finns inte." };
  const choice = await loadHomeChoice(context.supabase, clubId, nav, [roleKey]);
  if (choice.area !== roleKey) return { ok: false, message: "Den rollen har du inte." };
  const clean = cleanLayout(slots, choice.menu);
  if (!clean || clean.length !== slots.length) return { ok: false, message: "Rutorna får inte plats, eller så får du inte se någon av dem." };
  const { error } = await context.supabase
    .from("home_layouts")
    .upsert({ user_id: context.userId, club_id: clubId, area, slots: clean, updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: "Det gick inte att spara. Försök igen." };
  revalidatePath(`/klubb/${clubId}/hem`);
  return { ok: true };
}

/** Back to the role's own Hem: the member's arrangement is removed. */
export async function resetHomeLayout(clubId: string, area: string): Promise<HomeLayoutResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { error } = await context.supabase.from("home_layouts").delete().eq("club_id", clubId).eq("area", area).eq("user_id", context.userId);
  if (error) return { ok: false, message: "Det gick inte att återställa. Försök igen." };
  revalidatePath(`/klubb/${clubId}/hem`);
  return { ok: true };
}

/**
 * Dynamiskt Hem on or off (TJ, 2027-01-01): the answer to the pop-up on Hem,
 * and the switch under Anpassa Hem. Only the member's own row.
 */
export async function setDynamicHome(clubId: string, dynamic: boolean): Promise<HomeLayoutResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { error } = await context.supabase
    .from("home_settings")
    .upsert({ user_id: context.userId, club_id: clubId, dynamic, updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: "Det gick inte att spara. Försök igen." };
  revalidatePath(`/klubb/${clubId}/hem`);
  revalidatePath(`/klubb/${clubId}/installningar/hem`);
  return { ok: true };
}
