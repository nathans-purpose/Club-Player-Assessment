import "server-only";
import { cookies } from "next/headers";
import { ROLE_COOKIE } from "@/lib/home/summary";
import { loadClubNav } from "@/lib/navigation/data";
import type { Supabase } from "./data";

// Scouting › Rapporter has two sides (TJ, 2026-12-26). The receiving side
// (the sporting director, the board, the coaching team and admins: whoever
// reports can be sent to) reads the reports, answers them and passes them
// on. The recruitment team's side sends reports and gets the answers. Someone who stands on both sides sees the side of the
// role chosen with "Byt roll" on Hem, and can switch on the page itself.

export type ReportSide = "director" | "team";

/** Kept on this device when the side can't follow a Hem role (an admin with only a scouting role). */
export const REPORT_SIDE_COOKIE = "rapporter-vy";

const DIRECTOR_AREAS = new Set(["sporting", "board", "coaching"]);

export async function loadReportSide(supabase: Supabase, clubId: string, userId: string) {
  const [direct, receive, scout, nav, jar] = await Promise.all([
    supabase.rpc("can_direct_scouting", { p_club_id: clubId }),
    supabase.rpc("can_receive_scout_submissions", { p_club_id: clubId }),
    supabase.rpc("is_scout_member", { p_club_id: clubId, p_user_id: userId }),
    loadClubNav(clubId),
    cookies(),
  ]);
  const canDirect = direct.data === true || receive.data === true;
  const isScout = scout.data === true;
  const areas = (nav?.areas ?? []) as string[];
  const both = canDirect && isScout;
  let side: ReportSide = canDirect ? "director" : "team";
  if (both) {
    const pinned = jar.get(`${REPORT_SIDE_COOKIE}-${clubId}`)?.value;
    const remembered = jar.get(`${ROLE_COOKIE}-${clubId}`)?.value;
    const homeArea = remembered && areas.includes(remembered) ? remembered : (nav?.area ?? null);
    if (pinned === "director" || pinned === "team") side = pinned;
    else side = homeArea === "scouting" ? "team" : "director";
  }
  // Where "Byt vy" can follow a Hem role, it switches that role too.
  const switchTo = both
    ? {
        side: (side === "director" ? "team" : "director") as ReportSide,
        area: side === "director" ? (areas.includes("scouting") ? "scouting" : null) : (areas.find((a) => DIRECTOR_AREAS.has(a)) ?? null),
      }
    : null;
  // Önskelista is the sporting director's (and the board's and admins').
  return { side, canDirect, canWishlist: direct.data === true, isScout, switchTo };
}
