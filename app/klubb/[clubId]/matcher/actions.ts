"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { ASPECTS } from "@/lib/staff-tabs/matches";

export type ActionResult = { ok: true } | { ok: false; message: string };

const scale5 = z.number().int().min(1).max(5).nullable();
const reportSchema = z.object({
  oppLongShort: scale5,
  oppPressBlock: scale5,
  oppTallShort: scale5,
  oppDirectPatient: scale5,
  oppFormation: z.string().trim().max(20).nullable(),
  summary: z.string().trim().max(1000).nullable(),
  aspects: z.array(z.object({ aspect: z.enum(ASPECTS), score: scale5, note: z.string().trim().max(200).nullable() })).max(ASPECTS.length),
  players: z
    .array(
      z.object({
        playerId: z.string().refine(isUuid),
        started: z.boolean(),
        minutes: z.number().int().min(0).max(130),
        rating: z.number().int().min(1).max(10).nullable(),
        note: z.string().trim().max(120).nullable(),
      }),
    )
    .max(60),
});
export type ReportInput = z.infer<typeof reportSchema>;

export async function saveMatchReport(clubId: string, matchId: string, input: ReportInput): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team || !isUuid(matchId)) return { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Utvärderingen kunde inte läsas. Ladda om sidan och försök igen." };
  const r = parsed.data;
  const players = r.players.filter((p) => p.minutes > 0 || p.rating !== null || p.note);
  const { error } = await context.supabase.rpc("save_match_report", {
    p_match_id: matchId,
    p_report: {
      opp_long_short: r.oppLongShort,
      opp_press_block: r.oppPressBlock,
      opp_tall_short: r.oppTallShort,
      opp_direct_patient: r.oppDirectPatient,
      opp_formation: r.oppFormation || null,
      summary: r.summary || null,
    },
    p_aspects: r.aspects
      .filter((a) => a.score !== null || a.note)
      .map((a) => ({ aspect: a.aspect, score: a.score, note: a.note || null })),
    p_players: players.map((p) => ({
      player_id: p.playerId,
      started: p.started,
      minutes: p.minutes,
      rating: p.rating,
      note: p.note || null,
    })),
  });
  if (error) {
    if (error.message.includes("row-level security")) {
      return { ok: false, message: "Din roll kan inte utvärdera matcher. Be en admin om hjälp." };
    }
    return { ok: false, message: "Det gick inte att spara. Försök igen." };
  }
  revalidatePath(`/klubb/${clubId}/matcher`, "layout");
  revalidatePath(`/klubb/${clubId}/fys`, "layout");
  return { ok: true };
}
