// Pure helpers for the head coach's Hem (TJ, 2026-12-25): the coach prepares
// the next match from what the medical staff and the scouts have reported.
// Who is away and roughly when they are back (never why), and the scouts'
// report on the coming opponent boiled down to a few key words.

import type { ReportSummary } from "@/lib/opponent-scouting/summary";
import { PHASE_LABELS, type PhaseCategory } from "@/lib/opponent-scouting/model";
import type { Availability } from "@/lib/staff-tabs/fitness";

// ---------------------------------------------------------------------------
// Borta
// ---------------------------------------------------------------------------

export type AwayPlayer = { id: string; name: string; status: Availability; expectedBack: string | null };

/**
 * Players who can't play (away) and those who are doubtful (limited). Away:
 * those with a return date first, nearest first, then the rest by name.
 * Nothing about the cause: that stays with the medical staff.
 */
export function awayLists(players: readonly AwayPlayer[]): { away: AwayPlayer[]; doubtful: AwayPlayer[] } {
  const byName = (a: AwayPlayer, b: AwayPlayer) => a.name.localeCompare(b.name, "sv");
  const away = players
    .filter((p) => p.status === "unavailable")
    .sort((a, b) => {
      if (a.expectedBack && b.expectedBack) return a.expectedBack.localeCompare(b.expectedBack) || byName(a, b);
      if (a.expectedBack || b.expectedBack) return a.expectedBack ? -1 : 1;
      return byName(a, b);
    });
  const doubtful = players.filter((p) => p.status === "limited").sort(byName);
  return { away, doubtful };
}

// ---------------------------------------------------------------------------
// Nästa motståndare
// ---------------------------------------------------------------------------

export type OpponentBrief = {
  /** The few words a coach should take away: what they did most, and how they played longest. */
  keyWords: string[];
  formation: string | null;
  /** Shirt numbers to watch: the key players first, then those noted most. */
  watch: { shirt: number; isKey: boolean; tags: string[] }[];
  /** The scout's own words, else the first free-text notes from the match. */
  assessment: string | null;
  notes: string[];
};

/** How many key words and players the card has room for. */
export const BRIEF_WORDS = 5;
export const BRIEF_PLAYERS = 3;

/**
 * Boils a report down to what fits the coach's card. Key words are the team
 * patterns tapped most (twice or more when there are several), and for tempo,
 * build-up and defending the choice that held for the most minutes.
 */
export function opponentBrief(summary: ReportSummary, head: { formation: string | null; summary: string | null }): OpponentBrief {
  const longest = (category: PhaseCategory) => {
    const row = summary.phases.find((p) => p.category === category);
    if (!row) return null;
    const minutes = new Map<string, number>();
    for (const s of row.segments) minutes.set(s.label, (minutes.get(s.label) ?? 0) + Math.max(0, s.to - s.from));
    return [...minutes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };
  const phaseWords = (["tempo", "buildup", "defending"] as const).flatMap((category) => {
    const label = longest(category);
    // "Hög press" as a phase says the same as the tapped pattern: say it once.
    if (!label || summary.team.some((p) => p.label.toLowerCase() === label.toLowerCase())) return [];
    return [`${PHASE_LABELS[category]}: ${label.toLowerCase()}`];
  });
  const repeated = summary.team.filter((p) => p.count >= 2);
  const patterns = (repeated.length >= 2 ? repeated : summary.team).map((p) => p.label);
  const keyWords = [...patterns.slice(0, Math.max(2, BRIEF_WORDS - phaseWords.length)), ...phaseWords].slice(0, BRIEF_WORDS);
  const watch = summary.players
    .filter((p) => p.isKey || p.tags.length > 0)
    .slice(0, BRIEF_PLAYERS)
    .map((p) => ({ shirt: p.shirt, isKey: p.isKey, tags: p.tags.slice(0, 2).map((t) => t.label) }));
  const notes = summary.notes.map((n) => n.text).filter(Boolean);
  const own = head.summary?.trim() || null;
  return {
    keyWords,
    formation: head.formation?.trim() || longest("formation"),
    watch,
    assessment: own,
    notes: own ? [] : notes.slice(0, 2),
  };
}
