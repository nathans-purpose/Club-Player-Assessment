// Marknadsföring (TJ, 2026-12-25): posts for the club's Instagram, made on the
// computer with a phone preview. Shared by the browser and the server; the
// database mirrors the limits (20270121000000_marketing.sql).

export const MEDIA_BUCKET = "marketing-media";

export const PLATFORMS = ["instagram", "tiktok", "x"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABELS: Record<Platform, string> = { instagram: "Instagram", tiktok: "TikTok", x: "X" };

export const POST_KINDS = ["image", "carousel", "reel", "story"] as const;
export type PostKind = (typeof POST_KINDS)[number];

export function isPostKind(value: unknown): value is PostKind {
  return typeof value === "string" && (POST_KINDS as readonly string[]).includes(value);
}

export const POST_KIND_COPY: Record<PostKind, { label: string; hint: string }> = {
  image: { label: "Bild", hint: "en bild" },
  carousel: { label: "Karusell", hint: "2–10 bilder eller filmer" },
  reel: { label: "Reel", hint: "en film" },
  story: { label: "Story", hint: "syns i 24 timmar" },
};

export type PostStatus = "draft" | "scheduled" | "published" | "failed";

export const MEDIA_TYPES = ["image/jpeg", "video/mp4", "video/quicktime"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];
export type Media = { path: string; type: MediaType };

/** The bucket's limit; pictures are made into JPEGs first, so only long films meet it. */
export const MEDIA_MAX_BYTES = 50 * 1024 * 1024;
export const MEDIA_ACCEPT = "image/*,video/mp4,video/quicktime,.mp4,.mov";

export const CAPTION_MAX = 2200;
export const MAX_HASHTAGS = 30;
export const MAX_TAGS = 20;

export function isMediaType(value: unknown): value is MediaType {
  return typeof value === "string" && (MEDIA_TYPES as readonly string[]).includes(value);
}

export const isVideo = (m: Pick<Media, "type">) => m.type !== "image/jpeg";

/** Storage path for a file: `<clubId>/<random>.<ext>`. The original file name is not kept. */
export function mediaPath(clubId: string, id: string, type: MediaType): string {
  return `${clubId}/${id}.${type === "image/jpeg" ? "jpg" : type === "video/mp4" ? "mp4" : "mov"}`;
}

/** True when a path the browser sends back lies in the club's own folder and looks like one of ours. */
export function isOwnMediaPath(clubId: string, path: unknown): path is string {
  return typeof path === "string" && new RegExp(`^${clubId}/[0-9a-f-]{36}\\.(jpg|mp4|mov)$`).test(path);
}

/** The files a post keeps from what the browser sent: the club's own, of a known type, at most ten. */
export function parseMedia(clubId: string, value: unknown): Media[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((m): m is Media => Boolean(m) && isOwnMediaPath(clubId, (m as Media).path) && isMediaType((m as Media).type))
    .map(({ path, type }) => ({ path, type }))
    .slice(0, 10);
}

/** What is wrong with a post's files for its kind, in words for the page; null when they fit. */
export function mediaProblem(kind: PostKind, media: readonly Pick<Media, "type">[]): string | null {
  const videos = media.filter(isVideo).length;
  if (media.length === 0) return "Lägg till en bild eller en film.";
  switch (kind) {
    case "image":
      return media.length > 1 ? "Ett bildinlägg har en bild. Välj Karusell för flera." : videos ? "Välj Reel för en film." : null;
    case "carousel":
      return media.length < 2 ? "En karusell har minst två bilder eller filmer." : media.length > 10 ? "En karusell har högst tio." : null;
    case "reel":
      return media.length > 1 || videos !== 1 ? "En reel är en film." : null;
    case "story":
      return media.length > 1 ? "En story har en bild eller en film." : null;
  }
}

/** The kind that fits a set of files best, for when files are added before a kind is chosen. */
export function suggestedKind(current: PostKind, media: readonly Pick<Media, "type">[]): PostKind {
  if (current === "story") return current;
  if (media.length > 1) return "carousel";
  if (media.length === 1) return isVideo(media[0]) ? "reel" : "image";
  return current;
}

/** "#vimotnorrby" in a caption, each once. */
export function hashtags(caption: string): string[] {
  return [...new Set((caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((h) => h.toLowerCase()))];
}

/** What is wrong with a caption, or null. Instagram's own limits. */
export function captionProblem(caption: string): string | null {
  if (caption.length > CAPTION_MAX) return `Texten får vara högst ${CAPTION_MAX} tecken.`;
  if (hashtags(caption).length > MAX_HASHTAGS) return `Högst ${MAX_HASHTAGS} hashtags.`;
  return null;
}

/** Account names from "@norrbybk, solna.fc" : without @, valid names only, each once. */
export function parseTags(value: string): string[] {
  const names = value
    .split(/[\s,]+/)
    .map((v) => v.replace(/^@/, "").trim())
    .filter((v) => isHandle(v));
  return [...new Set(names)].slice(0, MAX_TAGS);
}

/** An Instagram account name: letters, digits, dots and underscores, at most 30. */
export function isHandle(value: string): boolean {
  return /^[A-Za-z0-9._]{1,30}$/.test(value);
}

export function cleanHandle(value: string): string | null {
  const h = value.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "");
  return isHandle(h) ? h : null;
}

// ---------------------------------------------------------------------------
// Planerat: a week of posts, Monday to Sunday, in Swedish time.
// ---------------------------------------------------------------------------

export const TIME_ZONE = "Europe/Stockholm";

/** "2027-01-02" for a moment, in Swedish time. */
export function localDate(at: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** "15:00" for a moment, in Swedish time. */
export function localTime(at: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(at);
}

/** The Monday of the week a date falls in, moved by whole weeks. */
export function weekStart(date: string, offset = 0): string {
  const d = new Date(`${date}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back + offset * 7);
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** ISO week number of a date. */
export function weekNumber(date: string): number {
  const d = new Date(`${date}T12:00:00Z`);
  // The Thursday of the same week decides the year; count weeks from that year's first day.
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - yearStart) / 86400000 / 7) + 1;
}

/**
 * A moment from a date and time typed in Swedish time ("2027-01-02", "09:00"),
 * or null. Works across summer time by trying the offset the date has.
 */
export function fromLocal(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const guess = new Date(`${date}T${time}:00Z`);
  if (Number.isNaN(guess.getTime())) return null;
  for (const hours of [1, 2]) {
    const at = new Date(guess.getTime() - hours * 3600000);
    if (localDate(at) === date && localTime(at) === time) return at;
  }
  return null;
}

const DAY_NAMES = ["Mån", "Tis", "Ons", "Tors", "Fre", "Lör", "Sön"];

/** "Lör 2/1" for a date. */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return `${DAY_NAMES[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}

/** "i dag 09:00", "i går 18:30", "lör 2/1 09:00". */
export function whenLabel(at: Date, now = new Date()): string {
  const day = localDate(at);
  const today = localDate(now);
  const prefix = day === today ? "i dag" : day === addDays(today, -1) ? "i går" : day === addDays(today, 1) ? "i morgon" : dayLabel(day).toLowerCase();
  return `${prefix} ${localTime(at)}`;
}
