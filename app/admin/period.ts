// The period choice on Besökare and Användning.

export const PERIODS = [
  ["1", "I dag"],
  ["7", "7 dagar"],
  ["30", "30 dagar"],
  ["365", "12 månader"],
] as const;

/** Midnight today in Sweden, as a moment in time. */
export function swedishMidnight(now = new Date()) {
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(now);
  const offset =
    new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Stockholm", timeZoneName: "shortOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")
      ?.value.replace("GMT", "") || "+0";
  const [h, m = "0"] = offset.split(":");
  const sign = h.startsWith("-") ? "-" : "+";
  const hh = String(Math.abs(Number(h))).padStart(2, "0");
  return new Date(`${day}T00:00:00${sign}${hh}:${m.padStart(2, "0")}`);
}

export function periodOf(value: string | undefined) {
  const days = PERIODS.find(([d]) => d === value)?.[0] ?? "30";
  const n = Number(days);
  const since = n === 1 ? swedishMidnight() : new Date(Date.now() - n * 86_400_000);
  return { days, n, since };
}

const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" });

/** The last n days in Sweden as "2026-12-29", oldest first. */
export function lastDays(n: number, now = Date.now()) {
  return Array.from({ length: n }, (_, i) => dayKey.format(new Date(now - (n - 1 - i) * 86_400_000)));
}

/** A moment n days ago, for "since" queries. */
export const daysAgo = (n: number, now = Date.now()) => new Date(now - n * 86_400_000).toISOString();

/** Whole days left until a moment (0 when passed). */
export const daysLeft = (iso: string, now = Date.now()) => Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 86_400_000));
