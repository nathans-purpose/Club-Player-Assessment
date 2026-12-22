"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isUuid, loadClubContext, teamCookie, VIEW_SEASON_COOKIE } from "@/lib/assessment/data";

/**
 * Switches the team on screen (Herr A, U19 …) to one the member may open.
 * Kept per club for a year, so the club opens on the same team next time.
 * Any old season that was open belonged to the previous team, so it closes.
 */
export async function switchTeam(clubId: string, teamId: string, returnTo: string) {
  if (!isUuid(clubId) || !isUuid(teamId)) return;
  const context = await loadClubContext(clubId);
  if (!context || !context.teams.some((team) => team.id === teamId)) return;
  const store = await cookies();
  store.set(teamCookie(clubId), teamId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === "production",
  });
  store.delete(VIEW_SEASON_COOKIE);
  // Only paths inside the club, so the redirect cannot leave the site. A
  // player's own page belongs to the old team, so go to the section instead.
  const base = `/klubb/${clubId}`;
  const inClub = returnTo.startsWith(`${base}/`) ? returnTo : `${base}/hem`;
  redirect(inClub.replace(/^(\/klubb\/[^/]+\/spelare)\/[^/]+.*$/, "$1"));
}
