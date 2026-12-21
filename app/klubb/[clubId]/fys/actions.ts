"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { AVAILABILITY, QUALITIES } from "@/lib/staff-tabs/fitness";

export type ActionResult = { ok: true; id?: string } | { ok: false; message: string };

const SIGNED_OUT: ActionResult = { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
const FAILED: ActionResult = { ok: false, message: "Det gick inte att spara. Försök igen." };
const NOT_ALLOWED: ActionResult = { ok: false, message: "Din roll kan inte ändra det här. Be en admin om hjälp." };

const failed = (message: string): ActionResult =>
  message.includes("row-level security") || message.includes("Not allowed") ? NOT_ALLOWED : FAILED;

async function teamContext(clubId: string) {
  const context = await loadClubContext(clubId);
  return context?.team ? { ...context, team: context.team } : null;
}

const sessionSchema = z.object({
  id: z.string().refine(isUuid).nullable(),
  heldOn: z.iso.date(),
  kind: z.enum(["training", "gym"]),
  absent: z.array(z.string().refine(isUuid)).max(80),
});

export async function saveSession(clubId: string, input: z.infer<typeof sessionSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = sessionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Välj ett datum." };
  const s = parsed.data;
  const { data, error } = await context.supabase.rpc("save_training_session", {
    p_team_id: context.team.id,
    p_session_id: s.id,
    p_held_on: s.heldOn,
    p_kind: s.kind,
    p_absent: s.absent,
  });
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}/fys`, "layout");
  return { ok: true, id: data as string };
}

export async function deleteSession(clubId: string, sessionId: string): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(sessionId)) return SIGNED_OUT;
  const { error, count } = await context.supabase
    .from("training_sessions")
    .delete({ count: "exact" })
    .eq("id", sessionId)
    .eq("team_id", context.team.id);
  if (error) return failed(error.message);
  if (!count) return NOT_ALLOWED;
  revalidatePath(`/klubb/${clubId}/fys`, "layout");
  return { ok: true };
}

const ratingsSchema = z.object({
  playerId: z.string().refine(isUuid),
  ratings: z
    .array(
      z.object({
        quality: z.enum(QUALITIES),
        rating: z.number().int().min(1).max(10).nullable(),
        testResult: z.string().trim().max(60).nullable(),
      }),
    )
    .max(QUALITIES.length),
});

export async function saveFitnessRatings(clubId: string, input: z.infer<typeof ratingsSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = ratingsSchema.safeParse(input);
  if (!parsed.success) return FAILED;
  const { playerId, ratings } = parsed.data;
  const keep = ratings.filter((r) => r.rating !== null);
  const clear = ratings.filter((r) => r.rating === null).map((r) => r.quality);
  if (keep.length) {
    const { error } = await context.supabase.from("fitness_ratings").upsert(
      keep.map((r) => ({
        player_id: playerId,
        quality: r.quality,
        rating: r.rating,
        test_result: r.testResult || null,
        rated_on: new Date().toISOString().slice(0, 10),
      })),
    );
    if (error) return failed(error.message);
  }
  if (clear.length) {
    const { error } = await context.supabase.from("fitness_ratings").delete().eq("player_id", playerId).in("quality", clear);
    if (error) return failed(error.message);
  }
  revalidatePath(`/klubb/${clubId}/fys`, "layout");
  return { ok: true };
}

export async function setAvailability(clubId: string, playerId: string, status: string): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(playerId)) return SIGNED_OUT;
  const parsed = z.enum(AVAILABILITY).safeParse(status);
  if (!parsed.success) return FAILED;
  const { error } = await context.supabase.from("player_availability").upsert({ player_id: playerId, status: parsed.data });
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

const year = z.number().int().min(1900).max(2100).nullable();
const detailsSchema = z.object({ playerId: z.string().refine(isUuid), birthYear: year, contractUntil: year });

export async function savePlayerDetails(clubId: string, input: z.infer<typeof detailsSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Skriv året med fyra siffror, till exempel 2004." };
  const { error } = await context.supabase.rpc("set_player_details", {
    p_player_id: parsed.data.playerId,
    p_birth_year: parsed.data.birthYear,
    p_contract_until: parsed.data.contractUntil,
  });
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

export async function setTrackContracts(clubId: string, on: boolean): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context) return SIGNED_OUT;
  if (context.role !== "admin") return { ok: false, message: "Bara klubbens admins kan ändra det här." };
  const { error } = await context.supabase.from("clubs").update({ track_contracts: on }).eq("id", clubId);
  if (error) return FAILED;
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}
