// Reports to the sporting director (TJ, 2026-12-25): the recruitment team
// sends a scout report on a player, an opponent analysis or an analysis of
// their own; the sporting director has them in one place.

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
  player: "En spelare från scoutingtavlan, med den rapport du vill att sportchefen läser.",
  opponent: "En liverapport om en motståndare, med det viktigaste i några rader.",
  analysis: "Något annat du har sett och vill att sportchefen känner till.",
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
};
