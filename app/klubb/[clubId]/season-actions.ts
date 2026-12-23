"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isUuid, loadClubContext, VIEW_SEASON_COOKIE } from "@/lib/assessment/data";

const VIEW_SEASON_MAX_AGE = 60 * 60;

/**
 * Opens a closed season to look back at (read-only), or goes back to the
 * current one when seasonId is null. Kept in a cookie for an hour, so the app
 * opens in the current season again next time instead of staying in the past.
 */
export async function viewSeason(clubId: string, seasonId: string | null, returnTo: string) {
  if (!isUuid(clubId)) return;
  const context = await loadClubContext(clubId);
  if (!context) return;
  const store = await cookies();
  const target = seasonId ? context.seasons.find((s) => s.id === seasonId && s.closed) : null;
  if (target) {
    store.set(VIEW_SEASON_COOKIE, target.id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: VIEW_SEASON_MAX_AGE, secure: process.env.NODE_ENV === "production" });
  } else {
    store.delete(VIEW_SEASON_COOKIE);
  }
  // Only paths inside the club, so the redirect cannot leave the site.
  const base = `/klubb/${clubId}`;
  redirect(returnTo.startsWith(`${base}/`) || returnTo === base ? returnTo : `${base}/hem`);
}
