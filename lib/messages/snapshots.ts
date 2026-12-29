import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { ATTRIBUTES } from "@/lib/playing-idea/attributes";
import { isPositionCode, isPositionLevel, POSITION_LABELS, POSITION_LEVEL_LABELS } from "@/lib/positions";
import { FOCUS_LABELS, type Part } from "@/lib/training-plan/model";
import type { Attachable } from "./attachments";
import type { Snapshot, SnapshotSection } from "./snapshot-model";

// Builds the read-only copies for "Skicka som bild" (TJ, 2026-12-29) with the
// writer's own rights: whatever the database lets the writer read is all that
// can be copied. Health data (injury causes) and the board's hidden goals are
// not among the things that can be sent at all.

type Supabase = ClubContext["supabase"];
const longDay = new Intl.DateTimeFormat("sv-SE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const day = (d: string | null) => (d ? longDay.format(new Date(`${d}T12:00:00Z`)) : "");
const fmt = (n: number) => n.toLocaleString("sv-SE", { maximumFractionDigits: 1 });
const rows = (pairs: [string, string | null | undefined | false][]) =>
  pairs.flatMap(([label, value]) => (value ? [{ label, value: String(value) }] : []));

async function matchSnapshot(supabase: Supabase, a: Attachable): Promise<Omit<Snapshot, "takenAt" | "type"> | null> {
  const [{ data: m }, { data: report }] = await Promise.all([
    supabase.from("season_matches").select("played_on, starts_at, place, kind, venue").eq("id", a.id).maybeSingle(),
    supabase.from("match_reports").select("opp_formation, summary, match_report_players(count)").eq("match_id", a.id).maybeSingle(),
  ]);
  if (!m) return null;
  const sections: SnapshotSection[] = [
    {
      rows: rows([
        ["Dag", day(m.played_on as string | null)],
        ["Avspark", (m.starts_at as string | null)?.slice(0, 5)],
        ["Plats", (m.place as string | null) ?? (m.venue === "away" ? "Borta" : "Hemma")],
        ["Sort", m.kind === "cup" ? "Cup" : m.kind === "friendly" ? "Träningsmatch" : "Serie"],
      ]),
    },
  ];
  if (report) {
    const played = ((report.match_report_players ?? []) as { count: number }[])[0]?.count ?? 0;
    sections.push({
      title: "Matchutvärdering",
      rows: rows([
        ["Motståndarens formation", report.opp_formation as string | null],
        ["Spelare med", played ? `${played}` : null],
      ]),
      text: (report.summary as string | null) ?? undefined,
    });
  }
  return { title: a.label, subtitle: a.detail, sections };
}

async function assessmentSnapshot(context: ClubContext, a: Attachable): Promise<Omit<Snapshot, "takenAt" | "type"> | null> {
  const { supabase, season, userId } = context;
  if (!season) return null;
  // The writer's own sent-in assessment only, never anyone else's.
  const { data: mine } = await supabase
    .from("assessments")
    .select("id, comment, assessment_positions(position_code, level), assessment_scores(score, categories(name)), assessment_attribute_scores(attribute_key, score)")
    .eq("season_id", season.id)
    .eq("player_id", a.id)
    .eq("leader_id", userId)
    .eq("status", "submitted")
    .maybeSingle();
  if (!mine) return null;
  const positions = ((mine.assessment_positions ?? []) as { position_code: string; level: number }[])
    .filter((p) => isPositionCode(p.position_code) && isPositionLevel(p.level))
    .sort((x, y) => y.level - x.level)
    .map((p) => `${POSITION_LABELS[p.position_code as keyof typeof POSITION_LABELS]} (${POSITION_LEVEL_LABELS[p.level as 1 | 2 | 3].toLowerCase()})`);
  const byCategory = new Map<string, number[]>();
  for (const s of (mine.assessment_scores ?? []) as unknown as { score: number; categories: { name: string } | null }[]) {
    const name = s.categories?.name;
    if (name) byCategory.set(name, [...(byCategory.get(name) ?? []), s.score]);
  }
  const avg = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
  const attributes = ((mine.assessment_attribute_scores ?? []) as { attribute_key: string; score: number }[]).flatMap((s) => {
    const def = (ATTRIBUTES as Record<string, { name: string }>)[s.attribute_key];
    return def ? [{ label: def.name, value: `${s.score}` }] : [];
  });
  const all = [...[...byCategory.values()].flat(), ...attributes.map((r) => Number(r.value))];
  const sections: SnapshotSection[] = [
    { rows: rows([["Snitt", all.length ? fmt(avg(all)) : null], ["Positioner", positions.join(", ")]]) },
  ];
  if (byCategory.size) sections.push({ title: "Betyg", rows: [...byCategory].map(([label, xs]) => ({ label, value: fmt(avg(xs)) })) });
  if (attributes.length) sections.push({ title: "Egenskaper", rows: attributes });
  if (mine.comment) sections.push({ title: "Kommentar", text: mine.comment as string });
  return { title: a.label, subtitle: `Bedömning ${season.label}`, sections };
}

async function opponentSnapshot(supabase: Supabase, a: Attachable): Promise<Omit<Snapshot, "takenAt" | "type"> | null> {
  const { data: r } = await supabase.from("opponent_reports").select("formation, summary, against, played_on").eq("id", a.id).maybeSingle();
  if (!r) return null;
  return {
    title: `Motståndarrapport: ${a.label}`,
    subtitle: a.detail,
    sections: [
      { rows: rows([["Sågs mot", r.against as string | null], ["Dag", day(r.played_on as string)], ["Formation", r.formation as string | null]]) },
      ...(r.summary ? [{ title: "Sammanfattning", text: r.summary as string }] : []),
    ],
  };
}

async function planSnapshot(supabase: Supabase, a: Attachable): Promise<Omit<Snapshot, "takenAt" | "type"> | null> {
  const { data: p } = await supabase.from("training_plans").select("parts").eq("id", a.id).maybeSingle();
  if (!p) return null;
  const parts = (Array.isArray(p.parts) ? p.parts : []) as Part[];
  return {
    title: a.label,
    subtitle: a.detail,
    sections: [
      {
        title: "Delar",
        rows: parts.map((part, i) => ({
          label: `${i + 1}. ${FOCUS_LABELS[part.focus] ?? "Del"}`,
          value: [part.exercises?.map((e) => e.name).filter(Boolean).join(", "), part.minutes ? `${part.minutes} min` : null].filter(Boolean).join(" · "),
        })),
      },
    ],
  };
}

async function tacticSnapshot(supabase: Supabase, a: Attachable): Promise<Omit<Snapshot, "takenAt" | "type"> | null> {
  const { data: t } = await supabase.from("team_tactics").select("formation_in, formation_out, mentality, notes, lineup").eq("id", a.id).maybeSingle();
  if (!t) return null;
  const ids = Object.values((t.lineup ?? {}) as Record<string, string>).filter((v) => typeof v === "string");
  const { data: players } = ids.length ? await supabase.from("players").select("full_name").in("id", ids).order("full_name") : { data: [] };
  return {
    title: a.label,
    subtitle: a.detail,
    sections: [
      {
        rows: rows([
          ["Med boll", t.formation_in as string],
          ["Utan boll", t.formation_out as string],
          ["Inställning", t.mentality === "cautious" ? "Försiktig" : t.mentality === "attacking" ? "Anfallande" : "Balanserad"],
          ["Startelva", (players ?? []).map((p) => (p.full_name as string).trim()).join(", ")],
        ]),
      },
      ...(t.notes ? [{ title: "Anteckningar", text: t.notes as string }] : []),
    ],
  };
}

/** The copy of one attachment, made with the writer's rights; null when there is nothing to copy. */
export async function buildSnapshot(context: ClubContext, a: Attachable): Promise<Snapshot | null> {
  const base =
    a.type === "match"
      ? await matchSnapshot(context.supabase, a)
      : a.type === "assessment"
        ? await assessmentSnapshot(context, a)
        : a.type === "opponent"
          ? await opponentSnapshot(context.supabase, a)
          : a.type === "plan"
            ? await planSnapshot(context.supabase, a)
            : await tacticSnapshot(context.supabase, a);
  return base ? { ...base, type: a.type, takenAt: new Date().toISOString() } : null;
}
