"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { lookBackCookieOptions, VIEW_SEASON_COOKIE } from "@/lib/season/look-back";

/**
 * Opens a closed season to look back at (read-only), or goes back to the
 * current one when seasonId is null. Kept in a cookie that lasts an hour from
 * the latest page (see lib/season/look-back.ts), so the year stays while the
 * member clicks around, and the app opens in the current season again later.
 */
export async function viewSeason(clubId: string, seasonId: string | null, returnTo: string) {
  if (!isUuid(clubId)) return;
  const context = await loadClubContext(clubId);
  if (!context) return;
  const store = await cookies();
  const target = seasonId ? context.seasons.find((s) => s.id === seasonId && s.closed) : null;
  if (target) {
    store.set(VIEW_SEASON_COOKIE, target.id, lookBackCookieOptions());
  } else {
    store.delete(VIEW_SEASON_COOKIE);
  }
  // Only paths inside the club, so the redirect cannot leave the site.
  const base = `/klubb/${clubId}`;
  redirect(returnTo.startsWith(`${base}/`) || returnTo === base ? returnTo : `${base}/hem`);
}
