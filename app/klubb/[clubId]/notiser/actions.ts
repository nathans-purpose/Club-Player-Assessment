"use server";

import { revalidatePath } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { loadClubNav } from "@/lib/navigation/data";

/**
 * Removes notices the member has read (Rensa, TJ 2026-12-29): the given keys,
 * or every notice shown when no keys are given. The notice's number and text
 * are taken from what the server shows now, so it comes back once something
 * new happens.
 */
export async function dismissNotices(clubId: string, keys: string[] | null): Promise<void> {
  const context = await loadClubContext(clubId);
  if (!context) return;
  const nav = await loadClubNav(clubId);
  const chosen = (nav?.notices ?? []).filter((n) => keys === null || keys.includes(n.key));
  if (!chosen.length) return;
  const now = new Date().toISOString();
  await context.supabase.from("notice_dismissals").upsert(
    chosen.map((n) => ({
      user_id: context.userId,
      club_id: clubId,
      notice_key: n.key,
      notice_count: n.count ?? null,
      notice_text: n.text.slice(0, 500),
      dismissed_at: now,
    })),
  );
  revalidatePath(`/klubb/${clubId}`, "layout");
}

/** Brings back every notice the member has removed. */
export async function restoreNotices(clubId: string): Promise<void> {
  const context = await loadClubContext(clubId);
  if (!context) return;
  await context.supabase.from("notice_dismissals").delete().eq("club_id", clubId).eq("user_id", context.userId);
  revalidatePath(`/klubb/${clubId}`, "layout");
}
