/** How the app names the club in short places such as match titles: the short name if set, else the full name. */
export function clubLabel(club: { name: string; shortName: string | null }): string {
  return club.shortName?.trim() || club.name;
}

/** Cleans what an admin typed as short name: null when empty, else upper case, or "invalid". */
export function parseShortName(raw: string): string | null | "invalid" {
  const value = raw.trim().toLocaleUpperCase("sv");
  if (!value) return null;
  return /^[\p{L}\p{N}]{2,5}$/u.test(value) ? value : "invalid";
}
