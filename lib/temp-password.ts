import { randomInt } from "node:crypto";

// Invitations give a temporary password instead of a link (TJ, 2026-12-29).
// The account carries app_metadata.temp_password_until until the person has
// chosen their own password; the proxy keeps them on /byt-losenord until then.

/** How long a temporary password can be used before the inviter has to make a new one. */
export const TEMP_PASSWORD_DAYS = 7;

/** The key in the account's app_metadata (and so in the session's JWT). */
export const TEMP_PASSWORD_KEY = "temp_password_until";
/** Who made the temporary password: only they can make a new one. */
export const TEMP_PASSWORD_BY_KEY = "temp_password_by";

/** Where a person with a temporary password chooses their own. */
export const CHANGE_PASSWORD_PATH = "/byt-losenord";

// No 0/O, 1/l/I: the password is often read off one screen and typed on another.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** "k7Pm-x3Qa-9tRw": 12 random characters (about 69 bits) in groups of four. */
export function generateTemporaryPassword(): string {
  const groups = Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(""),
  );
  return groups.join("-");
}

/** A long random password nobody knows: the temporary one is replaced by it once used. */
export function generateUnknownPassword(): string {
  return Array.from({ length: 40 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export type TempPasswordState = "none" | "active" | "expired";

/** Reads the account's (or the JWT's) app_metadata. */
export function tempPasswordState(appMetadata: unknown, now = Date.now()): TempPasswordState {
  const until = (appMetadata as Record<string, unknown> | null | undefined)?.[TEMP_PASSWORD_KEY];
  if (typeof until !== "string" || !until) return "none";
  const time = Date.parse(until);
  return Number.isFinite(time) && time > now ? "active" : "expired";
}

export function tempPasswordExpiry(now = Date.now()): string {
  return new Date(now + TEMP_PASSWORD_DAYS * 86_400_000).toISOString();
}
