// Reports sent internally (TJ, 2026-12-25 and 26): the recruitment team
// sends a scout report on a player, an opponent analysis or an analysis of
// their own to the people they pick (sporting director, board, coaches).

export const SUBMISSION_KINDS = ["player", "opponent", "analysis"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];
export const isSubmissionKind = (v: unknown): v is SubmissionKind =>
  typeof v === "string" && (SUBMISSION_KINDS as readonly string[]).includes(v);

export const SUBMISSION_KIND_LABELS: Record<SubmissionKind, string> = {
  player: "Scoutrapport",
  opponent: "Motståndaranalys",
  analysis: "Analys",
};

export const SUBMISSION_KIND_HINTS: Record<SubmissionKind, string> = {
  player: "En spelare från scoutingtavlan, med den rapport du vill att de läser.",
  opponent: "En liverapport om en motståndare, med det viktigaste i några rader.",
  analysis: "Något annat du har sett och vill att de känner till.",
};

export type Submission = {
  id: string;
  kind: SubmissionKind;
  title: string;
  message: string | null;
  player: { id: string; name: string } | null;
  report: { id: string; summary: string | null; watchedOn: string | null } | null;
  opponent: { id: string; name: string; playedOn: string } | null;
  sentBy: string | null;
  sentByName: string;
  createdAt: string;
  readAt: string | null;
  readByName: string | null;
  /** The answers, oldest first. */
  replies: SubmissionReply[];
  /** Who got it: the sender's choice, then anyone who passed it on. */
  recipients: { roleId: string; label: string; addedBy: string | null; addedByName: string }[];
  /** Whether it went to the signed-in person, and whether they have read it. */
  toMe: boolean;
  readByMe: boolean;
  /** Who has read it (never the sender). */
  readers: string[];
};

/** A choice in "Till vem?": one role, or the whole coaching team at once. */
export type RecipientOption = { key: string; label: string; roleIds: string[] };

/** The roles a report can go to, as choices: the coaching roles become one. Roles nobody holds are left out. */
export function recipientOptions(roles: { id: string; key: string | null; name: string; area: string; members: number }[]): RecipientOption[] {
  const held = roles.filter((r) => r.members > 0);
  const coaching = held.filter((r) => r.area === "coaching");
  const options: RecipientOption[] = [];
  for (const r of held) {
    if (r.area === "coaching") continue;
    const label = r.key === "board" ? "Styrelsen" : r.key === "sporting_director" ? "Sportchefen" : r.name;
    options.push({ key: r.key === "sporting_director" ? "sporting" : r.id, label, roleIds: [r.id] });
  }
  if (coaching.length) {
    const head = coaching.some((r) => r.key === "head_coach");
    options.push({
      key: "coaching",
      label: head && coaching.length > 1 ? "Huvudtränaren och tränarteamet" : head ? "Huvudtränaren" : "Tränarteamet",
      roleIds: coaching.map((r) => r.id),
    });
  }
  return options;
}

/** Who a reply from the sporting director goes to. */
export type ReplyAudience = "sender" | "team";

export type SubmissionReply = {
  id: string;
  submissionId: string;
  audience: ReplyAudience;
  message: string;
  sentBy: string | null;
  sentByName: string;
  createdAt: string;
  /** Whether the signed-in person has read it. */
  read: boolean;
};

/**
 * The replies that reach a person: those to a report they sent, and those to
 * the whole team when they are in the recruitment team. Their own replies
 * land there only when they answered, in another role, a report they sent.
 */
export function incomingReplies(submissions: Submission[], userId: string, isScout: boolean) {
  return submissions
    .flatMap((s) =>
      s.replies
        .filter((r) => s.sentBy === userId || (r.sentBy !== userId && r.audience === "team" && isScout))
        .map((r) => ({ ...r, submission: s, toMe: s.sentBy === userId && r.audience === "sender" })),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
