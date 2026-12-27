"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { ABSENCE_REASONS } from "@/lib/staff-tabs/absences";
import { AVAILABILITY, QUALITIES } from "@/lib/staff-tabs/fitness";
import { isInjuryTypeKey, OTHER_TYPE } from "@/lib/staff-tabs/injuries";

export type ActionResult =
  { ok: true; id?: string } | { ok: false; message: string };

const SIGNED_OUT: ActionResult = {
  ok: false,
  message: "Du är inte inloggad längre. Logga in och försök igen.",
};
const FAILED: ActionResult = {
  ok: false,
  message: "Det gick inte att spara. Försök igen.",
};
const NOT_ALLOWED: ActionResult = {
  ok: false,
  message: "Din roll kan inte ändra det här. Be en admin om hjälp.",
};

const failed = (message: string): ActionResult =>
  message.includes("row-level security") ||
  message.includes("Not allowed") ||
  message.includes("read-only")
    ? NOT_ALLOWED
    : FAILED;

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

export async function saveSession(
  clubId: string,
  input: z.infer<typeof sessionSchema>,
): Promise<ActionResult> {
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

export async function deleteSession(
  clubId: string,
  sessionId: string,
): Promise<ActionResult> {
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

export async function saveFitnessRatings(
  clubId: string,
  input: z.infer<typeof ratingsSchema>,
): Promise<ActionResult> {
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
    const { error } = await context.supabase
      .from("fitness_ratings")
      .delete()
      .eq("player_id", playerId)
      .in("quality", clear);
    if (error) return failed(error.message);
  }
  revalidatePath(`/klubb/${clubId}/fys`, "layout");
  return { ok: true };
}

export async function setAvailability(
  clubId: string,
  playerId: string,
  status: string,
  expectedBack: string | null = null,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(playerId)) return SIGNED_OUT;
  const parsed = z.enum(AVAILABILITY).safeParse(status);
  const back = z.iso.date().nullable().safeParse(expectedBack);
  if (!parsed.success || !back.success) return FAILED;
  // A spelbar player is not expected back from anything.
  const { error } = await context.supabase
    .from("player_availability")
    .upsert({
      player_id: playerId,
      status: parsed.data,
      expected_back: parsed.data === "available" ? null : back.data,
    });
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

const year = z.number().int().min(1900).max(2100).nullable();
const detailsSchema = z.object({
  playerId: z.string().refine(isUuid),
  birthYear: year,
  contractUntil: year,
});

export async function savePlayerDetails(
  clubId: string,
  input: z.infer<typeof detailsSchema>,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "Skriv året med fyra siffror, till exempel 2004.",
    };
  const { error } = await context.supabase.rpc("set_player_details", {
    p_player_id: parsed.data.playerId,
    p_birth_year: parsed.data.birthYear,
    p_contract_until: parsed.data.contractUntil,
  });
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

export async function setTrackContracts(
  clubId: string,
  on: boolean,
): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context) return SIGNED_OUT;
  if (context.role !== "admin")
    return { ok: false, message: "Bara klubbens admins kan ändra det här." };
  const { error } = await context.supabase
    .from("clubs")
    .update({ track_contracts: on })
    .eq("id", clubId);
  if (error) return FAILED;
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Injuries and illness: the medical role only (RLS in 20270127000000_player_injuries.sql and 20270129000000)
// ---------------------------------------------------------------------------

/** Deletes all of a player's injuries, for example when the player asks for it. */
export async function deletePlayerInjuries(
  clubId: string,
  playerId: string,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(playerId)) return SIGNED_OUT;
  const { error } = await context.supabase
    .from("player_injuries")
    .delete()
    .eq("player_id", playerId);
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}/fys`, "layout");
  return { ok: true };
}

const injurySchema = z
  .object({
    id: z.string().refine(isUuid).nullable(),
    playerId: z.string().refine(isUuid),
    kind: z.enum(["injury", "illness"]),
    typeKey: z.string().refine(isInjuryTypeKey),
    label: z.string().trim().max(80).nullable(),
    side: z.enum(["left", "right"]).nullable(),
    note: z.string().trim().max(500).nullable(),
    startedOn: z.iso.date(),
    expectedBack: z.iso.date().nullable(),
    status: z.enum(["limited", "unavailable"]),
  })
  .refine((i) => i.typeKey !== OTHER_TYPE || Boolean(i.label), {
    message: "label",
  })
  .refine((i) => !i.expectedBack || i.expectedBack >= i.startedOn, {
    message: "dates",
  });

export async function saveInjury(
  clubId: string,
  input: z.infer<typeof injurySchema>,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = injurySchema.safeParse(input);
  if (!parsed.success) {
    const why = parsed.error.issues[0]?.message;
    if (why === "label")
      return {
        ok: false,
        message: "Skriv vad det är för skada eller sjukdom.",
      };
    if (why === "dates")
      return {
        ok: false,
        message: "Tillbaka-datumet kan inte vara före start.",
      };
    return FAILED;
  }
  const i = parsed.data;
  const row = {
    player_id: i.playerId,
    kind: i.kind,
    type_key: i.typeKey,
    label: i.typeKey === OTHER_TYPE ? i.label : null,
    side: i.side,
    note: i.note || null,
    started_on: i.startedOn,
    expected_back: i.expectedBack,
  };
  const { data, error } = i.id
    ? await context.supabase
        .from("player_injuries")
        .update(row)
        .eq("id", i.id)
        .select("id")
        .single()
    : await context.supabase
        .from("player_injuries")
        .insert(row)
        .select("id")
        .single();
  if (error) return failed(error.message);
  // Everyone else only sees this: the status and roughly when.
  const { error: statusError } = await context.supabase
    .from("player_availability")
    .upsert({
      player_id: i.playerId,
      status: i.status,
      expected_back: i.expectedBack,
    });
  if (statusError) return failed(statusError.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true, id: data.id };
}

/** Back in full training: the injury is closed and the player is spelbar again, unless another injury is still open. */
export async function markInjuryBack(
  clubId: string,
  injuryId: string,
  playerId: string,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(injuryId) || !isUuid(playerId)) return SIGNED_OUT;
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await context.supabase
    .from("player_injuries")
    .update({ back_on: today })
    .eq("id", injuryId);
  if (error) return failed(error.message);
  const { data: open } = await context.supabase
    .from("player_injuries")
    .select("expected_back")
    .eq("player_id", playerId)
    .is("back_on", null)
    .order("expected_back", { ascending: false, nullsFirst: true })
    .limit(1);
  const still = open?.[0];
  const { error: statusError } = still
    ? await context.supabase
        .from("player_availability")
        .update({ expected_back: still.expected_back })
        .eq("player_id", playerId)
    : await context.supabase
        .from("player_availability")
        .upsert({
          player_id: playerId,
          status: "available",
          expected_back: null,
        });
  if (statusError) return failed(statusError.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

export async function deleteInjury(
  clubId: string,
  injuryId: string,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(injuryId)) return SIGNED_OUT;
  const { error } = await context.supabase
    .from("player_injuries")
    .delete()
    .eq("id", injuryId);
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}/fys`, "layout");
  return { ok: true };
}

// Frånvaro av andra skäl än skada (TJ, 2026-12-26). Every member reads it;
// admins, coaches and the sporting director write it (RLS).
const absenceSchema = z
  .object({
    playerId: z.string().refine(isUuid),
    reason: z.enum(ABSENCE_REASONS),
    fromOn: z.iso.date(),
    untilOn: z.iso.date().nullable(),
  })
  .refine((a) => a.untilOn === null || a.untilOn >= a.fromOn);

export async function saveAbsence(
  clubId: string,
  input: z.infer<typeof absenceSchema>,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = absenceSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message:
        "Välj spelare, skäl och datum. Sista dagen kan inte vara före den första.",
    };
  const a = parsed.data;
  const { data, error } = await context.supabase
    .from("player_absences")
    .insert({
      player_id: a.playerId,
      reason: a.reason,
      from_on: a.fromOn,
      until_on: a.untilOn,
    })
    .select("id")
    .single();
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true, id: data.id as string };
}

export async function deleteAbsence(
  clubId: string,
  absenceId: string,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(absenceId)) return SIGNED_OUT;
  const { error, count } = await context.supabase
    .from("player_absences")
    .delete({ count: "exact" })
    .eq("id", absenceId);
  if (error) return failed(error.message);
  if (!count) return NOT_ALLOWED;
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

// Ändra tillgänglighet direkt på Hem (TJ, 2026-12-27). The card says what to
// change; the database decides who may: the medical status needs admin or
// the medical role, an absence admin, coaching or the sporting director.
const quickSchema = z.object({
  playerId: z.string().refine(isUuid),
  /** Set the medical status; left out, it stays. */
  medical: z.enum(AVAILABILITY).optional(),
  /** Today's absence: a reason to set it, null to end it; left out, it stays. */
  absence: z
    .object({
      id: z.string().refine(isUuid).nullable(),
      reason: z.enum(ABSENCE_REASONS),
      untilOn: z.iso.date().nullable(),
      note: z.string().max(140).nullable(),
    })
    .nullable()
    .optional(),
  /** The absence to end when absence is null. */
  endAbsenceId: z.string().refine(isUuid).nullable().optional(),
});

export async function saveQuickAvailability(
  clubId: string,
  input: z.infer<typeof quickSchema>,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = quickSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "Kontrollera datumet och texten (högst 140 tecken).",
    };
  const q = parsed.data;
  const db = context.supabase;
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
  let absenceId: string | undefined;

  if (q.medical) {
    const { data: row } = await db
      .from("player_availability")
      .select("expected_back")
      .eq("player_id", q.playerId)
      .maybeSingle();
    const { error } = await db.from("player_availability").upsert({
      player_id: q.playerId,
      status: q.medical,
      expected_back:
        q.medical === "available"
          ? null
          : ((row?.expected_back as string | null) ?? null),
    });
    if (error) return failed(error.message);
  }

  if (q.absence) {
    const a = q.absence;
    if (a.untilOn && a.untilOn < today)
      return { ok: false, message: "Sista dagen kan inte vara före idag." };
    if (a.id) {
      const { error } = await db
        .from("player_absences")
        .update({ reason: a.reason, until_on: a.untilOn })
        .eq("id", a.id)
        .eq("player_id", q.playerId);
      if (error) return failed(error.message);
      absenceId = a.id;
    } else {
      const { data, error } = await db
        .from("player_absences")
        .insert({
          player_id: q.playerId,
          reason: a.reason,
          from_on: today,
          until_on: a.untilOn,
        })
        .select("id")
        .single();
      if (error) return failed(error.message);
      absenceId = data.id as string;
    }
    const note = a.note?.trim() ?? "";
    const { error } = note
      ? await db
          .from("player_absence_notes")
          .upsert({ absence_id: absenceId, note })
      : await db
          .from("player_absence_notes")
          .delete()
          .eq("absence_id", absenceId);
    if (error) return failed(error.message);
  } else if (q.absence === null && q.endAbsenceId) {
    // Back today: an absence that started today goes, an older one ends yesterday.
    const { data: row } = await db
      .from("player_absences")
      .select("from_on")
      .eq("id", q.endAbsenceId)
      .maybeSingle();
    if (row) {
      const yesterday = new Date(`${today}T00:00:00Z`);
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      const { error } =
        (row.from_on as string) >= today
          ? await db.from("player_absences").delete().eq("id", q.endAbsenceId)
          : await db
              .from("player_absences")
              .update({ until_on: yesterday.toISOString().slice(0, 10) })
              .eq("id", q.endAbsenceId);
      if (error) return failed(error.message);
    }
  }

  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true, id: absenceId };
}
