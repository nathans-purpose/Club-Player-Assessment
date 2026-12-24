// Every season is its own chapter. These helpers say how a club's seasons are
// named, when the current one is over and when to offer starting the next.
// The database does the actual start (start_new_season), with the same rules.

export type SeasonFormat = "calendar" | "split";

export function isSeasonFormat(value: unknown): value is SeasonFormat {
  return value === "calendar" || value === "split";
}

export type ChapterSeason = {
  id: string;
  label: string;
  isActive: boolean;
  /** ISO dates; null for old seasons with a free-text label. */
  startsOn: string | null;
  endsOn: string | null;
  closed: boolean;
};

/** Days before the season ends that Hem starts offering the next one. */
export const START_NOTICE_DAYS = 31;

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

/** "2027" for the calendar year, "2026/27" for autumn to spring. */
export function seasonLabel(format: SeasonFormat, startYear: number): string {
  return format === "split" ? `${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}` : String(startYear);
}

/**
 * The season after one that ends on `endsOn`: it starts on the first day of
 * the club's season month after that (so a changed format applies from the
 * next season on) and lasts a year.
 */
export function nextSeason(
  format: SeasonFormat,
  startMonth: number,
  endsOn: string,
): { label: string; startsOn: string; endsOn: string } {
  const month = format === "calendar" ? 1 : startMonth;
  const after = addDays(endsOn, 1);
  let year = Number(after.slice(0, 4));
  let starts = `${year}-${String(month).padStart(2, "0")}-01`;
  if (starts < after) {
    year += 1;
    starts = `${year}-${String(month).padStart(2, "0")}-01`;
  }
  const ends = addDays(`${year + 1}-${String(month).padStart(2, "0")}-01`, -1);
  return { label: seasonLabel(format, year), startsOn: starts, endsOn: ends };
}

/** The season a new club starts in, today. */
export function currentSeason(
  format: SeasonFormat,
  startMonth: number,
  today: Date,
): { label: string; startsOn: string; endsOn: string } {
  const month = format === "calendar" ? 1 : startMonth;
  const year = today.getMonth() + 1 >= month ? today.getFullYear() : today.getFullYear() - 1;
  const mm = String(month).padStart(2, "0");
  return { label: seasonLabel(format, year), startsOn: `${year}-${mm}-01`, endsOn: addDays(`${year + 1}-${mm}-01`, -1) };
}

/** The label of the season a new club starts in, today. */
export function currentSeasonLabel(format: SeasonFormat, startMonth: number, today: Date): string {
  return currentSeason(format, startMonth, today).label;
}

export type StartState = "early" | "soon" | "over";

/**
 * Where the active season is: "soon" within a month of its end (Hem offers to
 * start the next), "over" once it has ended (the app starts it if nobody
 * does), otherwise "early". Seasons without dates never move on by themselves.
 */
export function startState(season: Pick<ChapterSeason, "endsOn"> | null, today: Date): StartState {
  if (!season?.endsOn) return "early";
  const day = iso(new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())));
  if (day > season.endsOn) return "over";
  if (day >= addDays(season.endsOn, -START_NOTICE_DAYS)) return "soon";
  return "early";
}

/** The month names used where a club picks when its season starts. */
export const MONTHS = [
  "januari",
  "februari",
  "mars",
  "april",
  "maj",
  "juni",
  "juli",
  "augusti",
  "september",
  "oktober",
  "november",
  "december",
] as const;

/**
 * The closed season just before `current`: the one whose ratings a leader
 * sees as "last year" when rating the squad again. Null in a team's first season.
 */
export function previousSeason(
  seasons: readonly Pick<ChapterSeason, "id" | "label" | "startsOn" | "closed">[],
  current: Pick<ChapterSeason, "id" | "startsOn"> | null,
): Pick<ChapterSeason, "id" | "label"> | null {
  if (!current) return null;
  const earlier = seasons
    .filter((s) => s.closed && s.id !== current.id)
    .filter((s) => !current.startsOn || !s.startsOn || s.startsOn < current.startsOn)
    .sort((a, b) => (b.startsOn ?? "").localeCompare(a.startsOn ?? "") || b.label.localeCompare(a.label, "sv"));
  return earlier[0] ? { id: earlier[0].id, label: earlier[0].label } : null;
}
