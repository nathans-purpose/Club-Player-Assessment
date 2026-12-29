import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import type { MenuItem } from "@/lib/navigation/menu";
import { totalMinutes, type Part } from "@/lib/training-plan/model";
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

/**
 * What the member can attach on the team on screen: training plans (from
 * today on first, nearest first, then earlier ones, latest first) and tactics.
 * Only the parts in their menu.
 */
export async function loadAttachables(context: ClubContext, menu: readonly MenuItem[]): Promise<Attachable[]> {
  const { supabase, team } = context;
  if (!team) return [];
  const today = new Date().toISOString().slice(0, 10);
  const [plans, tactics] = await Promise.all([
    menu.includes("training")
      ? supabase.from("training_plans").select("id, held_on, starts_at, title, parts").eq("team_id", team.id).order("held_on").limit(200)
      : Promise.resolve({ data: [] }),
    menu.includes("tactics")
      ? supabase.from("team_tactics").select("id, name, formation_in, situations").eq("team_id", team.id).order("sort_order").order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  const planRows = (plans.data ?? []) as { id: string; held_on: string; starts_at: string | null; title: string; parts: unknown }[];
  const coming = planRows.filter((p) => p.held_on >= today);
  const past = planRows.filter((p) => p.held_on < today).reverse();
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
  ];
}

/**
 * The attachments in the messages on screen, as the reader may see them now:
 * the key maps to its label and detail. One missing from the map is gone, or
 * not the reader's to open.
 */
export async function loadAttachmentViews(context: ClubContext, refs: AttachmentRef[]): Promise<Map<string, Attachable>> {
  const out = new Map<string, Attachable>();
  if (!refs.length) return out;
  const teamIds = context.teams.map((tm) => tm.id);
  const planIds = [...new Set(refs.filter((r) => r.type === "plan").map((r) => r.id))];
  const tacticIds = [...new Set(refs.filter((r) => r.type === "tactic").map((r) => r.id))];
  const [plans, tactics] = await Promise.all([
    planIds.length
      ? context.supabase.from("training_plans").select("id, team_id, held_on, starts_at, title, parts").in("id", planIds)
      : Promise.resolve({ data: [] }),
    tacticIds.length
      ? context.supabase.from("team_tactics").select("id, team_id, name, formation_in, situations").in("id", tacticIds)
      : Promise.resolve({ data: [] }),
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
  return out;
}
