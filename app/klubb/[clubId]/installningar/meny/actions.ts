"use server";

import { revalidatePath } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { cleanHidden, cleanSections, type MenuSection } from "@/lib/navigation/layout";
import type { MenuItem } from "@/lib/navigation/menu";

export type MenuLayoutResult = { ok: true } | { ok: false; message: string };

/**
 * Saves a member's own order, headings and hidden pages for the side menu (TJ, 2026-12-26).
 * Only the order is stored: which pages are in the menu is still decided by
 * the role each time the menu is drawn.
 */
export async function saveMenuLayout(clubId: string, sections: MenuSection[], hidden: MenuItem[]): Promise<MenuLayoutResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const clean = cleanSections(sections);
  if (!clean) return { ok: false, message: "Menyn gick inte att läsa. Ladda om sidan och försök igen." };
  const { error } = await context.supabase
    .from("menu_layouts")
    .upsert({ user_id: context.userId, club_id: clubId, sections: clean, hidden: cleanHidden(hidden), updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: "Det gick inte att spara. Försök igen." };
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

/** Back to the standard menu: the member's order is removed. */
export async function resetMenuLayout(clubId: string): Promise<MenuLayoutResult> {
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const { error } = await context.supabase.from("menu_layouts").delete().eq("club_id", clubId).eq("user_id", context.userId);
  if (error) return { ok: false, message: "Det gick inte att återställa. Försök igen." };
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}
