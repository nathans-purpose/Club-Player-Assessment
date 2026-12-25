/**
 * Looking back at an earlier year (a closed season, or an earlier board year)
 * is kept in a cookie. It lasts an hour from the person's latest page, so the
 * chosen year stays while they click around, but someone who leaves the app
 * (say, a phone left for the night) comes back to the current year.
 */

/** Cookie holding the closed season a member is looking at. */
export const VIEW_SEASON_COOKIE = "cpa-view-season";

/** Prefix of the per-club cookie holding the board year a member is looking at. */
export const BOARD_YEAR_COOKIE_PREFIX = "cpa-board-year-";

/** How long a chosen earlier year stays without any page being opened. */
export const LOOK_BACK_MAX_AGE = 60 * 60;

export function isLookBackCookie(name: string): boolean {
  return name === VIEW_SEASON_COOKIE || name.startsWith(BOARD_YEAR_COOKIE_PREFIX);
}

export type LookBackCookieOptions = {
  path: "/";
  maxAge: number;
  sameSite: "lax";
  httpOnly: true;
  secure: boolean;
};

export function lookBackCookieOptions(): LookBackCookieOptions {
  return { path: "/", maxAge: LOOK_BACK_MAX_AGE, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" };
}

/**
 * The look-back cookies to send again with a fresh hour. Not on a server
 * action's request: an action may be the one that goes back to the current
 * year, and a renewal sent with it could undo that.
 */
export function lookBackCookiesToRenew(
  cookies: { name: string; value: string }[],
  isServerAction: boolean,
): { name: string; value: string }[] {
  if (isServerAction) return [];
  return cookies.filter((c) => isLookBackCookie(c.name) && c.value !== "");
}
