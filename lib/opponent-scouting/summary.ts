// Turns the taps from the stand into something a coach can read in a minute:
// what the team did most and when, which numbers stood out, and the changes.

import {
  KEY_PLAYER_TAG,
  matchMinute,
  minuteLabel,
  PHASE_CATEGORIES,
  phaseCategory,
  sortEvents,
  type PhaseCategory,
  type ScoutEvent,
} from "./model";

/** The match in six 15-minute parts (added time counts to the part before). */
export const PERIODS = ["0–15", "15–30", "30–45", "45–60", "60–75", "75–90"] as const;

function periodIndex(minute: number, halfMinutes: number): number {
  // Scale shorter halves (youth football) to the same six parts.
  const scaled = (minute / (2 * halfMinutes)) * 90;
  return Math.min(PERIODS.length - 1, Math.max(0, Math.floor(scaled / 15)));
}

export type TeamPattern = {
  tag: string;
  label: string;
  count: number;
  /** Taps per 15-minute part. */
  byPeriod: number[];
  notes: string[];
};

export type PlayerNote = {
  shirt: number;
  isKey: boolean;
  tags: { tag: string; label: string; count: number }[];
  notes: string[];
  /** e.g. "Inbytt 62'" or "Utbytt 70'". */
  changes: string[];
  total: number;
};

export type PhaseSegment = {
  label: string;
  /** Minutes since kick-off. */
  from: number;
  to: number;
  /** "12'" – when the scout set it. */
  minute: string;
};

export type ReportSummary = {
  /** Per row (tempo, formation …): what held when, in order. Rows with nothing set are left out. */
  phases: { category: PhaseCategory; segments: PhaseSegment[] }[];
  /** Minutes the phase bars cover: the whole match, or longer with extra time. */
  length: number;
  team: TeamPattern[];
  players: PlayerNote[];
  subs: { minute: string; off: number | null; on: number | null }[];
  goals: { minute: string; forOpponent: boolean; shirt: number | null }[];
  notes: { minute: string; text: string }[];
  /** Goals for the scouted team and for the team they played. */
  score: { for: number; against: number };
  taps: number;
};

export function summarize(events: ScoutEvent[], halfMinutes: number): ReportSummary {
  const sorted = sortEvents(events);
  const team = new Map<string, TeamPattern>();
  const players = new Map<number, PlayerNote>();
  const player = (shirt: number) => {
    let p = players.get(shirt);
    if (!p) {
      p = { shirt, isKey: false, tags: [], notes: [], changes: [], total: 0 };
      players.set(shirt, p);
    }
    return p;
  };
  const summary: ReportSummary = { phases: [], length: 2 * halfMinutes, team: [], players: [], subs: [], goals: [], notes: [], score: { for: 0, against: 0 }, taps: sorted.length };

  for (const e of sorted) {
    const minute = minuteLabel(e.half, e.second, halfMinutes);
    if (e.kind === "team" && e.tag) {
      let row = team.get(e.tag);
      if (!row) {
        row = { tag: e.tag, label: e.label ?? e.tag, count: 0, byPeriod: PERIODS.map(() => 0), notes: [] };
        team.set(e.tag, row);
      }
      row.count += 1;
      row.byPeriod[periodIndex(matchMinute(e.half, e.second, halfMinutes), halfMinutes)] += 1;
      if (e.note) row.notes.push(`${minute} ${e.note}`);
    } else if (e.kind === "player" && e.tag && e.shirt !== null) {
      const p = player(e.shirt);
      p.total += 1;
      if (e.tag === KEY_PLAYER_TAG) p.isKey = true;
      const tag = p.tags.find((t) => t.tag === e.tag);
      if (tag) tag.count += 1;
      else p.tags.push({ tag: e.tag, label: e.label ?? e.tag, count: 1 });
      if (e.note) p.notes.push(`${minute} ${e.note}`);
    } else if (e.kind === "sub") {
      summary.subs.push({ minute, off: e.shirt, on: e.shirtIn });
      if (e.shirt !== null) player(e.shirt).changes.push(`Utbytt ${minute}`);
      if (e.shirtIn !== null) player(e.shirtIn).changes.push(`Inbytt ${minute}`);
    } else if (e.kind === "goal_for" || e.kind === "goal_against") {
      const forOpponent = e.kind === "goal_for";
      summary.goals.push({ minute, forOpponent, shirt: e.shirt });
      if (forOpponent) summary.score.for += 1;
      else summary.score.against += 1;
      if (e.note) summary.notes.push({ minute, text: e.note });
    } else if (e.kind === "phase") {
      // Collected below, once the match length is known.
    } else if (e.kind === "note" && e.note) {
      if (e.shirt !== null) player(e.shirt).notes.push(`${minute} ${e.note}`);
      else summary.notes.push({ minute, text: e.note });
    }
  }

  const last = sorted.length ? matchMinute(sorted[sorted.length - 1].half, sorted[sorted.length - 1].second, halfMinutes) : 0;
  summary.length = Math.max(2 * halfMinutes, Math.ceil(last));
  for (const category of PHASE_CATEGORIES) {
    const rows = sorted.filter((e) => e.kind === "phase" && phaseCategory(e.tag) === category);
    if (rows.length === 0) continue;
    const segments = rows.map((e, i) => {
      const next = rows[i + 1];
      return {
        label: e.label ?? "",
        from: matchMinute(e.half, e.second, halfMinutes),
        to: next ? matchMinute(next.half, next.second, halfMinutes) : summary.length,
        minute: minuteLabel(e.half, e.second, halfMinutes),
      };
    });
    // Tapping the same choice again changes nothing: merge it with the one before.
    const merged: PhaseSegment[] = [];
    for (const seg of segments) {
      const prev = merged[merged.length - 1];
      if (prev && prev.label === seg.label) prev.to = seg.to;
      else merged.push({ ...seg });
    }
    summary.phases.push({ category, segments: merged });
  }

  summary.team = [...team.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "sv"));
  summary.players = [...players.values()]
    .filter((p) => p.total > 0 || p.notes.length > 0 || p.isKey)
    .map((p) => ({ ...p, tags: p.tags.filter((t) => t.tag !== KEY_PLAYER_TAG).sort((a, b) => b.count - a.count) }))
    .sort((a, b) => Number(b.isKey) - Number(a.isKey) || b.total - a.total || a.shirt - b.shirt);
  return summary;
}
