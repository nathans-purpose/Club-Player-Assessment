"use server";

import { keepVisitedPages } from "@/lib/supabase/visited-pages";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { EVENT_KINDS } from "@/lib/opponent-scouting/model";

export type ActionResult = { ok: true } | { ok: false; message: string; retry?: boolean };

const uuid = z.string().refine(isUuid);
const shirt = z.number().int().min(0).max(99).nullable();
const text = (max: number) => z.string().trim().max(max).nullable();

const headSchema = z.object({
  id: uuid,
  opponent: z.string().trim().min(1).max(80),
  against: text(80),
  playedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  matchId: uuid.nullable(),
  halfMinutes: z.number().int().min(10).max(60),
  status: z.enum(["live", "done"]),
  formation: text(20),
  summary: text(1500),
});

const eventSchema = z.object({
  id: uuid,
  half: z.number().int().min(1).max(4),
  second: z.number().int().min(0).max(7200),
  kind: z.enum(EVENT_KINDS),
  tag: text(60),
  label: text(60),
  shirt,
  shirtIn: shirt,
  note: text(200),
});

const syncSchema = z.object({
  head: headSchema,
  events: z.array(eventSchema).max(500),
  deleted: z.array(uuid).max(500),
});
export type SyncInput = z.infer<typeof syncSchema>;

/**
 * Saves what the phone has. Safe to call again with the same data: the phone
 * keeps sending until this answers ok.
 */
export async function syncOpponentReport(clubId: string, input: SyncInput): Promise<ActionResult> {
  return keepVisitedPages(async () => {
    const context = await loadClubContext(clubId);
    if (!context) return { ok: false, message: "Du är inte inloggad längre. Logga in igen, det du noterat ligger kvar i telefonen." };
    if (!context.team) return { ok: false, message: "Klubben har inget lag." };
    const parsed = syncSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "Rapporten kunde inte läsas. Ladda om sidan." };
    const { head, events, deleted } = parsed.data;
    const { error } = await context.supabase.rpc("sync_opponent_report", {
      p_report: {
        id: head.id,
        team_id: context.team.id,
        opponent: head.opponent,
        against: head.against,
        played_on: head.playedOn,
        match_id: head.matchId,
        half_minutes: head.halfMinutes,
        status: head.status,
        formation: head.formation,
        summary: head.summary,
      },
      p_events: events.map((e) => ({
        id: e.id,
        half: e.half,
        second: e.second,
        kind: e.kind,
        tag: e.tag,
        label: e.label,
        shirt: e.shirt,
        shirt_in: e.shirtIn,
        note: e.note,
      })),
      p_deleted: deleted,
    });
    if (error) {
      if (error.message.includes("row-level security")) {
        return { ok: false, message: "Din roll kan inte rapportera om motståndare. Be en admin om hjälp." };
      }
      return { ok: false, message: "Det gick inte att spara just nu. Telefonen försöker igen.", retry: true };
    }
    // No revalidatePath here, and quiet (keepVisitedPages): it would re-render the live page on every tap.
    // The list and report pages read fresh data on each visit.
    return { ok: true };
  });
}

export async function deleteOpponentReport(clubId: string, reportId: string): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team || !isUuid(reportId)) return { ok: false, message: "Du är inte inloggad längre." };
  const { error } = await context.supabase.from("opponent_reports").delete().eq("id", reportId).eq("team_id", context.team.id);
  if (error) return { ok: false, message: "Det gick inte att ta bort rapporten." };
  revalidatePath(`/klubb/${clubId}/matcher/motstandare`, "layout");
  return { ok: true };
}

const buttonSchema = z.object({ kind: z.enum(["team", "player"]), label: z.string().trim().min(1).max(40) });

export async function addOpponentButton(clubId: string, input: z.infer<typeof buttonSchema>): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team) return { ok: false, message: "Du är inte inloggad längre." };
  const parsed = buttonSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Skriv en text på högst 40 tecken." };
  const { count } = await context.supabase
    .from("opponent_buttons")
    .select("id", { count: "exact", head: true })
    .eq("team_id", context.team.id);
  const { error } = await context.supabase
    .from("opponent_buttons")
    .insert({ team_id: context.team.id, kind: parsed.data.kind, label: parsed.data.label, sort_order: count ?? 0 });
  if (error) {
    if (error.code === "23505") return { ok: false, message: "Den knappen finns redan." };
    return { ok: false, message: "Det gick inte att spara knappen." };
  }
  revalidatePath(`/klubb/${clubId}/matcher/motstandare`, "layout");
  return { ok: true };
}

export async function removeOpponentButton(clubId: string, buttonId: string): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team || !isUuid(buttonId)) return { ok: false, message: "Du är inte inloggad längre." };
  const { error } = await context.supabase.from("opponent_buttons").delete().eq("id", buttonId).eq("team_id", context.team.id);
  if (error) return { ok: false, message: "Det gick inte att ta bort knappen." };
  revalidatePath(`/klubb/${clubId}/matcher/motstandare`, "layout");
  return { ok: true };
}
