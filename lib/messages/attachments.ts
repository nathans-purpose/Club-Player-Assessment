import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { clubLabel } from "@/lib/club/label";
import { totalMinutes, type Part } from "@/lib/training-plan/model";
import { canOpenAttachment, type Reach } from "./access";
import { attachmentKey, type AttachmentRef } from "./tokens";

// What can be sent along with a message (TJ, 2026-12-28): the team's training
// plans, nearest session first, and its tactics, each with its lineup and the
// situations on the tactics board. Always read live, so the reader sees the
// plan or the tactic as it is now, and only if they may open it.

export type Attachable = AttachmentRef & {
  key: string;
  /** "Träning tis 30 dec 18:00" or the tactic's name. */
  label: string;
  /** "4 delar · 90 min", "4-3-3 · Laguppställning", "Taktiktavla · 3 steg". */
  detail: string;
  /** For the order in the picker: the session's day. */
  date?: string;
};

const dayFormat = new Intl.DateTimeFormat("sv-SE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function planLabel(p: { held_on: string; starts_at: string | null; title: string }) {
  const day = dayFormat.format(new Date(`${p.held_on}T12:00:00Z`)).replace(/\./g, "");
  const name = p.title.trim() || "Träning";
  return `${name} ${day}${p.starts_at ? ` ${p.starts_at.slice(0, 5)}` : ""}`;
}

function planDetail(parts: unknown) {
  const list = Array.isArray(parts) ? (parts as Part[]) : [];
  const minutes = totalMinutes(list.map((p) => ({ minutes: Number(p?.minutes) || 0 })));
  return `${list.length} ${list.length === 1 ? "del" : "delar"}${minutes ? ` · ${minutes} min` : ""}`;
}

type TacticRow = { id: string; name: string; formation_in: string; situations: unknown };
type SituationRow = { id: string; name: string; steps?: unknown[] };

function tacticItems(t: TacticRow): Attachable[] {
  const situations = (Array.isArray(t.situations) ? t.situations : []) as SituationRow[];
  return [
    { type: "tactic", id: t.id, sub: null, key: attachmentKey({ type: "tactic", id: t.id }), label: t.name, detail: `${t.formation_in} · Laguppställning` },
    ...situations
      .filter((s) => s && typeof s.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(s.id))
      .map((s) => {
        const steps = Array.isArray(s.steps) ? s.steps.length : 0;
        return {
          type: "tactic" as const,
          id: t.id,
          sub: s.id,
          key: attachmentKey({ type: "tactic", id: t.id, sub: s.id }),
          label: `${t.name}: ${s.name}`,
          detail: `Taktiktavla · ${steps} ${steps === 1 ? "steg" : "steg"}`,
        };
      }),
  ];
}

type MatchRow = {
  id: string;
  round: number | null;
  played_on: string | null;
  starts_at: string | null;
  opponent: string;
  venue: string | null;
  kind: string | null;
  goals_for: number | null;
  goals_against: number | null;
};
const MATCH_SELECT = "id, round, played_on, starts_at, opponent, venue, kind, goals_for, goals_against";

/** "Solna FC – AIK" at home, "AIK – Solna FC" away (TJ: always the club's name, never the team's). */
function matchItem(m: MatchRow, club: { name: string; shortName: string | null }): Attachable {
  const us = clubLabel(club);
  const home = m.venue !== "away";
  const played = m.goals_for !== null && m.goals_against !== null;
  const score = played ? (home ? `${m.goals_for}–${m.goals_against}` : `${m.goals_against}–${m.goals_for}`) : null;
  const day = m.played_on ? dayFormat.format(new Date(`${m.played_on}T12:00:00Z`)).replace(/\./g, "") : null;
  const kind = m.kind === "cup" ? "Cup" : m.kind === "friendly" ? "Träningsmatch" : m.round !== null ? `Omg ${m.round}` : null;
  return {
    type: "match",
    id: m.id,
    sub: null,
    key: attachmentKey({ type: "match", id: m.id }),
    label: home ? `${us} – ${m.opponent}` : `${m.opponent} – ${us}`,
    detail: [kind, day && `${day}${!played && m.starts_at ? ` ${m.starts_at.slice(0, 5)}` : ""}`, score].filter(Boolean).join(" · "),
    date: m.played_on ?? undefined,
  };
}

type OpponentRow = { id: string; team_id: string; opponent: string; against: string | null; played_on: string; status: string; opponent_report_events?: { count: number }[] };
const OPPONENT_SELECT = "id, team_id, opponent, against, played_on, status, opponent_report_events(count)";

function opponentItem(r: OpponentRow): Attachable {
  const day = dayFormat.format(new Date(`${r.played_on}T12:00:00Z`)).replace(/\./g, "");
  const notes = r.opponent_report_events?.[0]?.count ?? 0;
  return {
    type: "opponent",
    id: r.id,
    sub: null,
    key: attachmentKey({ type: "opponent", id: r.id }),
    label: r.opponent,
    detail: [r.against ? `mot ${r.against}` : null, day, r.status === "live" ? "pågår" : `${notes} ${notes === 1 ? "notering" : "noteringar"}`]
      .filter(Boolean)
      .join(" · "),
    date: r.played_on,
  };
}

const leaders = (n: number) => `${n} ledare har bedömt`;

/**
 * What the member can attach on the team on screen, in the parts they may
 * open: training plans (from today on first, nearest first, then earlier
 * ones), tactics, the season's matches (coming first, then played, latest
 * first), the players to send an assessment of (the ones the member has
 * assessed first) and opponent reports (latest first).
 */
export async function loadAttachables(context: ClubContext, reach: Reach): Promise<Attachable[]> {
  const { supabase, team, season, userId } = context;
  if (!team) return [];
  const may = (type: Attachable["type"]) => canOpenAttachment(type, reach);
  const today = new Date().toISOString().slice(0, 10);
  const none = Promise.resolve({ data: [] as unknown[] });
  const [plans, tactics, matches, players, assessed, opponents] = await Promise.all([
    may("plan")
      ? supabase.from("training_plans").select("id, held_on, starts_at, title, parts").eq("team_id", team.id).order("held_on").limit(200)
      : none,
    may("tactic")
      ? supabase.from("team_tactics").select("id, name, formation_in, situations").eq("team_id", team.id).order("sort_order").order("created_at")
      : none,
    may("match") && season
      ? supabase.from("season_matches").select(MATCH_SELECT).eq("season_id", season.id).order("played_on", { nullsFirst: false }).limit(200)
      : none,
    may("assessment") && season
      ? supabase.from("players").select("id, full_name, shirt_number").eq("team_id", team.id).eq("is_active", true).order("full_name")
      : none,
    may("assessment") && season
      ? supabase.from("assessments").select("player_id, leader_id").eq("season_id", season.id).eq("status", "submitted")
      : none,
    may("opponent")
      ? supabase.from("opponent_reports").select(OPPONENT_SELECT).eq("team_id", team.id).order("played_on", { ascending: false }).limit(100)
      : none,
  ]);
  const planRows = (plans.data ?? []) as { id: string; held_on: string; starts_at: string | null; title: string; parts: unknown }[];
  const coming = planRows.filter((p) => p.held_on >= today);
  const past = planRows.filter((p) => p.held_on < today).reverse();
  const matchRows = (matches.data ?? []) as MatchRow[];
  const played = (m: MatchRow) => m.goals_for !== null || (m.played_on !== null && m.played_on < today);
  const submitted = (assessed.data ?? []) as { player_id: string; leader_id: string }[];
  const count = (id: string) => submitted.filter((a) => a.player_id === id).length;
  const mine = new Set(submitted.filter((a) => a.leader_id === userId).map((a) => a.player_id));
  const playerRows = ((players.data ?? []) as { id: string; full_name: string; shirt_number: string | null }[]).sort(
    (a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)),
  );
  return [
    ...[...coming, ...past].map((p) => ({
      type: "plan" as const,
      id: p.id,
      sub: null,
      key: attachmentKey({ type: "plan", id: p.id }),
      label: planLabel(p),
      detail: planDetail(p.parts),
      date: p.held_on,
    })),
    ...((tactics.data ?? []) as TacticRow[]).flatMap(tacticItems),
    ...[...matchRows.filter((m) => !played(m)), ...matchRows.filter(played).reverse()].map((m) => matchItem(m, context.club)),
    ...playerRows.map((p) => ({
      type: "assessment" as const,
      id: p.id,
      sub: null,
      key: attachmentKey({ type: "assessment", id: p.id }),
      label: p.full_name.trim(),
      detail: [mine.has(p.id) ? "Din bedömning är klar" : "Du har inte bedömt", leaders(count(p.id))].join(" · "),
    })),
    ...((opponents.data ?? []) as OpponentRow[]).map(opponentItem),
  ];
}

/**
 * The attachments in the messages on screen, as the reader may see them now:
 * the key maps to its label and detail. One missing from the map is gone, or
 * not the reader's to open. An assessment never shows scores in the message:
 * the reader sees the combined view only after sending in their own, as on
 * the player's page.
 */
export async function loadAttachmentViews(context: ClubContext, refs: AttachmentRef[], reach: Reach): Promise<Map<string, Attachable>> {
  const out = new Map<string, Attachable>();
  const mine = refs.filter((r) => canOpenAttachment(r.type, reach));
  if (!mine.length) return out;
  const teamIds = context.teams.map((tm) => tm.id);
  const ids = (type: AttachmentRef["type"]) => [...new Set(mine.filter((r) => r.type === type).map((r) => r.id))];
  const none = Promise.resolve({ data: [] as unknown[] });
  const [planIds, tacticIds, matchIds, playerIds, opponentIds] = [ids("plan"), ids("tactic"), ids("match"), ids("assessment"), ids("opponent")];
  const [plans, tactics, matches, players, opponents] = await Promise.all([
    planIds.length ? context.supabase.from("training_plans").select("id, team_id, held_on, starts_at, title, parts").in("id", planIds) : none,
    tacticIds.length ? context.supabase.from("team_tactics").select("id, team_id, name, formation_in, situations").in("id", tacticIds) : none,
    matchIds.length ? context.supabase.from("season_matches").select(`${MATCH_SELECT}, seasons!inner(team_id)`).in("id", matchIds) : none,
    playerIds.length ? context.supabase.from("players").select("id, team_id, full_name").in("id", playerIds) : none,
    opponentIds.length ? context.supabase.from("opponent_reports").select(OPPONENT_SELECT).in("id", opponentIds) : none,
  ]);
  for (const p of (plans.data ?? []) as { id: string; team_id: string; held_on: string; starts_at: string | null; title: string; parts: unknown }[]) {
    if (!teamIds.includes(p.team_id)) continue;
    out.set(attachmentKey({ type: "plan", id: p.id }), {
      type: "plan",
      id: p.id,
      key: attachmentKey({ type: "plan", id: p.id }),
      label: planLabel(p),
      detail: planDetail(p.parts),
      date: p.held_on,
    });
  }
  for (const t of (tactics.data ?? []) as (TacticRow & { team_id: string })[]) {
    if (!teamIds.includes(t.team_id)) continue;
    for (const item of tacticItems(t)) out.set(item.key, item);
  }
  for (const m of (matches.data ?? []) as (MatchRow & { seasons: { team_id: string } | null })[]) {
    if (!m.seasons || !teamIds.includes(m.seasons.team_id)) continue;
    const item = matchItem(m, context.club);
    out.set(item.key, item);
  }
  const playerRows = ((players.data ?? []) as { id: string; team_id: string; full_name: string }[]).filter((p) => teamIds.includes(p.team_id));
  if (playerRows.length) {
    // Each player's team's season going on now: how many have sent theirs in, and whether the reader has.
    const { data: rows } = await context.supabase
      .from("assessments")
      .select("player_id, leader_id, seasons!inner(is_active)")
      .in(
        "player_id",
        playerRows.map((p) => p.id),
      )
      .eq("status", "submitted")
      .eq("seasons.is_active", true);
    const submitted = (rows ?? []) as { player_id: string; leader_id: string }[];
    for (const p of playerRows) {
      const done = submitted.filter((a) => a.player_id === p.id);
      const own = done.some((a) => a.leader_id === context.userId);
      out.set(attachmentKey({ type: "assessment", id: p.id }), {
        type: "assessment",
        id: p.id,
        key: attachmentKey({ type: "assessment", id: p.id }),
        label: p.full_name.trim(),
        detail: own ? `Samlad bedömning · ${leaders(done.length)}` : "Gör din egen bedömning först, sedan ser du allas",
      });
    }
  }
  for (const r of (opponents.data ?? []) as OpponentRow[]) {
    if (!teamIds.includes(r.team_id)) continue;
    const item = opponentItem(r);
    out.set(item.key, item);
  }
  return out;
}
