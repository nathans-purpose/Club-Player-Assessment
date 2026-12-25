// Scouting assignments (TJ, 2026-12-25): the sporting director's directives to
// the recruitment team, passed on by the head scout. Labels and the small
// rules the pages share; the database rules are in
// supabase/migrations/20270130000000_scout_assignments.sql.

import { ATTRIBUTES, POSITION_GROUP_LABELS, type AttributeKey, type Importance, type PositionGroup } from "@/lib/playing-idea/attributes";
import type { Foot } from "./scouting";

export const ASSIGNMENT_KINDS = ["priority", "profile", "player"] as const;
export type AssignmentKind = (typeof ASSIGNMENT_KINDS)[number];
export const ASSIGNMENT_KIND_LABELS: Record<AssignmentKind, string> = {
  priority: "Prioritering",
  profile: "Spelartyp",
  player: "Titta närmare på",
};
export const ASSIGNMENT_KIND_HINTS: Record<AssignmentKind, string> = {
  priority: "Vilka positioner som är viktigast just nu, i ordning.",
  profile: "Vilken sorts spelare ni letar efter.",
  player: "En spelare du har hittat och vill ha bedömd.",
};

export const PRIORITY_LEVELS = ["urgent", "high", "normal", "watch"] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];
export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  urgent: "Brådskande",
  high: "Hög",
  normal: "Normal",
  watch: "Bevaka",
};

export const RECEIVERS = ["head_scout", "team", "scout"] as const;
export type Receiver = (typeof RECEIVERS)[number];

export const ASSIGNMENT_STATUSES = ["new", "active", "done", "cancelled"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const isKind = (v: unknown): v is AssignmentKind => typeof v === "string" && (ASSIGNMENT_KINDS as readonly string[]).includes(v);
export const isPriorityLevel = (v: unknown): v is PriorityLevel => typeof v === "string" && (PRIORITY_LEVELS as readonly string[]).includes(v);
export const isReceiver = (v: unknown): v is Receiver => typeof v === "string" && (RECEIVERS as readonly string[]).includes(v);
export const isAssignmentStatus = (v: unknown): v is AssignmentStatus =>
  typeof v === "string" && (ASSIGNMENT_STATUSES as readonly string[]).includes(v);

export type PriorityItem = { group: PositionGroup; level: PriorityLevel };

export type Assignment = {
  id: string;
  kind: AssignmentKind;
  title: string;
  group: PositionGroup | null;
  ageMin: number | null;
  ageMax: number | null;
  foot: Foot | null;
  attributes: AttributeKey[];
  where: string | null;
  note: string | null;
  priority: PriorityLevel;
  dueOn: string | null;
  player: { id: string; name: string; club: string | null; birthYear: number | null; group: PositionGroup } | null;
  priorities: PriorityItem[];
  receiver: Receiver;
  delegateNote: string | null;
  status: AssignmentStatus;
  doneAt: string | null;
  createdBy: string | null;
  createdByName: string;
  createdAt: string;
  people: { userId: string; name: string; doneAt: string | null }[];
  /** Scouted players proposed for it. */
  proposals: number;
  /** Reports written for it, newest first. */
  reports: { scoutedPlayerId: string; authorName: string; createdAt: string }[];
};

/** "Ytterback, 19–24 år": a starting title for a player type. */
export function profileTitle(group: PositionGroup | null, ageMin: number | null, ageMax: number | null): string {
  const age =
    ageMin && ageMax ? `${ageMin}–${ageMax} år` : ageMin ? `från ${ageMin} år` : ageMax ? `upp till ${ageMax} år` : null;
  return [group ? POSITION_GROUP_LABELS[group] : "Spelare", age].filter(Boolean).join(", ");
}

/** The position's attributes from the requirement profile, Viktigt first, to start a player type with. */
export function suggestedAttributes(profile: Partial<Record<AttributeKey, Importance>> | undefined): AttributeKey[] {
  return (Object.entries(profile ?? {}) as [AttributeKey, Importance][])
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .slice(0, 4);
}

export const attributeName = (k: AttributeKey) => ATTRIBUTES[k].name;

/** A starting priority list from Kommande säsonger: short positions first, then thin ones. */
export function suggestedPriorities(rows: { group: PositionGroup; status: "ok" | "thin" | "short"; missing: number }[]): PriorityItem[] {
  return rows
    .filter((r) => r.status !== "ok")
    .sort((a, b) => (a.status === b.status ? b.missing - a.missing : a.status === "short" ? -1 : 1))
    .map((r) => ({ group: r.group, level: r.status === "short" ? "urgent" : "high" }));
}

export type AssignmentState = "toDistribute" | "free" | "working" | "done" | "cancelled";

/** Where an assignment stands, for its label. */
export function assignmentState(a: Pick<Assignment, "status" | "people">): AssignmentState {
  if (a.status === "cancelled") return "cancelled";
  if (a.status === "done") return "done";
  if (a.status === "new") return "toDistribute";
  return a.people.length ? "working" : "free";
}

export const STATE_LABELS: Record<AssignmentState, string> = {
  toDistribute: "Hos huvudscouten",
  free: "Ledigt att ta",
  working: "Pågår",
  done: "Klar",
  cancelled: "Avbrutet",
};

/** Past its last day and not done. */
export function isLate(a: Pick<Assignment, "status" | "dueOn">, today: string): boolean {
  return Boolean(a.dueOn && a.dueOn < today && (a.status === "new" || a.status === "active"));
}

export const isOpen = (a: Pick<Assignment, "status">) => a.status === "new" || a.status === "active";

/** The signed-in scout's own open part. */
export function myOpenPart(a: Pick<Assignment, "status" | "people">, userId: string): boolean {
  return a.status === "active" && a.people.some((p) => p.userId === userId && !p.doneAt);
}

/** "3 jan" */
export function shortDay(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "short" }).replace(".", "");
}
