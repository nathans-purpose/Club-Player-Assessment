// Personal: the club's staff in one list for the board (TJ, 2026-12-24).
// Pure functions that turn members, hand-added people and pay into what the
// page shows. The database decides who may read what
// (supabase/migrations/20270107000000_club_staff.sql): the pay only the board.

import type { StaffArea } from "@/lib/playing-idea/staff";

/** The parts of the club the list is grouped by, in TJ's order. */
export const STAFF_GROUPS = ["board", "sporting", "recruitment", "medical", "office", "other"] as const;
export type StaffGroup = (typeof STAFF_GROUPS)[number];

export const GROUP_LABELS: Record<StaffGroup, string> = {
  board: "Styrelse och ägare",
  sporting: "Sportsligt",
  recruitment: "Rekrytering",
  medical: "Medicinskt",
  office: "Ekonomi och marknad",
  other: "Övriga",
};

export function groupOf(area: StaffArea | null): StaffGroup {
  switch (area) {
    case "board":
      return "board";
    case "sporting":
    case "coaching":
      return "sporting";
    case "scouting":
      return "recruitment";
    case "medical":
      return "medical";
    case "finance":
    case "marketing":
      return "office";
    default:
      return "other";
  }
}

export const ENGAGEMENTS = ["volunteer", "fee", "employed"] as const;
export type Engagement = (typeof ENGAGEMENTS)[number];
export const ENGAGEMENT_LABELS: Record<Engagement, string> = {
  volunteer: "Ideell",
  fee: "Arvode",
  employed: "Anställd",
};
export function isEngagement(v: unknown): v is Engagement {
  return typeof v === "string" && (ENGAGEMENTS as readonly string[]).includes(v);
}

export const PAY_PERIODS = ["month", "year", "hour", "match"] as const;
export type PayPeriod = (typeof PAY_PERIODS)[number];
export const PAY_PERIOD_LABELS: Record<PayPeriod, string> = {
  month: "i månaden",
  year: "om året",
  hour: "i timmen",
  match: "per match",
};
export function isPayPeriod(v: unknown): v is PayPeriod {
  return typeof v === "string" && (PAY_PERIODS as readonly string[]).includes(v);
}

export type Pay = { amount: number; period: PayPeriod; note: string | null };

export type StaffPerson = {
  /** The club_staff row, when the board has written anything about the person. */
  id: string | null;
  /** Set for members with an account. */
  userId: string | null;
  name: string;
  roleName: string | null;
  /** The role's built-in key, e.g. "head_coach"; null for the club's own roles. */
  roleKey: string | null;
  area: StaffArea | null;
  /** Hand-added people's role, for the form. */
  roleId: string | null;
  title: string | null;
  startedOn: string | null;
  endedOn: string | null;
  engagement: Engagement | null;
  extent: string | null;
  contractUntil: string | null;
  note: string | null;
  /** Only ever filled in for the board. */
  pay: Pay | null;
};

/** Has the person left by this day? */
export function hasLeft(p: Pick<StaffPerson, "endedOn">, today: string): boolean {
  return p.endedOn !== null && p.endedOn <= today;
}

/** "3 år", "8 mån", "ny": how long the person has been in the club. */
export function tenure(startedOn: string | null, today: string): string | null {
  if (!startedOn) return null;
  const [y1, m1, d1] = startedOn.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (months < 0) return null;
  if (months < 1) return "ny";
  if (months < 12) return `${months} mån`;
  months = Math.floor(months / 12);
  return `${months} år`;
}

/** What the pay comes to per month; null for hourly and per-match pay, which depend on how much is worked. */
export function monthlyCost(pay: Pay | null): number | null {
  if (!pay) return null;
  if (pay.period === "month") return pay.amount;
  if (pay.period === "year") return Math.round(pay.amount / 12);
  return null;
}

export type StaffGroupList = { group: StaffGroup; people: StaffPerson[] };

/** Current staff by group, in TJ's order; empty groups left out. Each group sorted by role, then name. */
export function groupStaff(people: readonly StaffPerson[], today: string): StaffGroupList[] {
  const current = people.filter((p) => !hasLeft(p, today));
  return STAFF_GROUPS.map((group) => ({
    group,
    people: current
      .filter((p) => groupOf(p.area) === group)
      .sort((a, b) => (a.roleName ?? "").localeCompare(b.roleName ?? "", "sv") || a.name.localeCompare(b.name, "sv")),
  })).filter((g) => g.people.length > 0);
}

/** Former staff, the most recent leavers first. */
export function formerStaff(people: readonly StaffPerson[], today: string): StaffPerson[] {
  return people.filter((p) => hasLeft(p, today)).sort((a, b) => (b.endedOn ?? "").localeCompare(a.endedOn ?? ""));
}

export type StaffSummary = {
  total: number;
  paid: number;
  volunteers: number;
  /** Monthly and yearly pay together; null when nobody's pay is filled in. */
  monthlyCost: number | null;
  /** Paid people whose pay is by the hour or match, not in monthlyCost. */
  variablePay: number;
  /** Contracts that end within 90 days. */
  contractsEnding: number;
};

export function summarize(people: readonly StaffPerson[], today: string): StaffSummary {
  const current = people.filter((p) => !hasLeft(p, today));
  const soon = addDays(today, 90);
  let cost: number | null = null;
  let variablePay = 0;
  for (const p of current) {
    const m = monthlyCost(p.pay);
    if (m !== null) cost = (cost ?? 0) + m;
    else if (p.pay) variablePay += 1;
  }
  return {
    total: current.length,
    paid: current.filter((p) => p.engagement === "fee" || p.engagement === "employed").length,
    volunteers: current.filter((p) => p.engagement === "volunteer").length,
    monthlyCost: cost,
    variablePay,
    contractsEnding: current.filter((p) => p.contractUntil !== null && p.contractUntil >= today && p.contractUntil <= soon).length,
  };
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "mars 2019" for a start date; the day rarely matters. */
export function monthYear(date: string): string {
  const [y, m] = date.split("-").map(Number);
  const names = ["jan", "feb", "mars", "apr", "maj", "juni", "juli", "aug", "sep", "okt", "nov", "dec"];
  return `${names[m - 1]} ${y}`;
}
