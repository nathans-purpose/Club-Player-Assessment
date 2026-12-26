"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { isAttributeKey, POSITION_GROUPS, type PositionGroup } from "@/lib/playing-idea/attributes";
import { ASSIGNMENT_KINDS, PRIORITY_LEVELS, RECEIVERS } from "@/lib/staff-tabs/assignments";
import { FEET, SCOUT_STATUSES } from "@/lib/staff-tabs/scouting";
import { SUBMISSION_KINDS } from "@/lib/staff-tabs/submissions";

export type ActionResult = { ok: true; id?: string } | { ok: false; message: string };

const SIGNED_OUT: ActionResult = { ok: false, message: "Du är inte inloggad längre. Logga in och försök igen." };
const FAILED: ActionResult = { ok: false, message: "Det gick inte att spara. Försök igen." };
const NOT_ALLOWED: ActionResult = { ok: false, message: "Din roll kan inte ändra det här. Be en admin om hjälp." };
const failed = (message: string): ActionResult => (message.includes("row-level security") ? NOT_ALLOWED : FAILED);

async function teamContext(clubId: string) {
  const context = await loadClubContext(clubId);
  return context?.team ? { ...context, team: context.team } : null;
}

const year = z.number().int().min(1900).max(2100).nullable();
const playerSchema = z.object({
  fullName: z.string().trim().min(1).max(100),
  birthYear: year,
  currentClub: z.string().trim().max(100).nullable(),
  group: z.enum(POSITION_GROUPS),
  foot: z.enum(FEET).nullable(),
});

export async function createScouted(
  clubId: string,
  input: z.infer<typeof playerSchema>,
  /** A player proposed for a player-type assignment points back to it. */
  assignmentId: string | null = null,
): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = playerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Skriv namnet och välj position. Födelseår skrivs med fyra siffror." };
  const p = parsed.data;
  const { data, error } = await context.supabase
    .from("scouted_players")
    .insert({
      team_id: context.team.id,
      full_name: p.fullName,
      birth_year: p.birthYear,
      current_club: p.currentClub || null,
      position_group: p.group,
      foot: p.foot,
      assignment_id: assignmentId && isUuid(assignmentId) ? assignmentId : null,
    })
    .select("id")
    .single();
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}/scouting`, "layout");
  return { ok: true, id: data.id as string };
}

const updateSchema = playerSchema.extend({
  status: z.enum(SCOUT_STATUSES),
  targetYear: z.number().int().min(2000).max(2100).nullable(),
  closedReason: z.string().trim().max(200).nullable(),
});

/** Where a scouted position group lands in Säsong › Rekrytering. */
const RECRUIT_CODE: Partial<Record<PositionGroup, string>> = { GK: "MV", ST: "A" };

export async function updateScouted(clubId: string, id: string, input: z.infer<typeof updateSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(id)) return SIGNED_OUT;
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Kontrollera namn, position och år." };
  const p = parsed.data;
  const { data: before } = await context.supabase.from("scouted_players").select("status, closed_at").eq("id", id).maybeSingle();
  if (!before) return NOT_ALLOWED;
  const { error } = await context.supabase
    .from("scouted_players")
    .update({
      full_name: p.fullName,
      birth_year: p.birthYear,
      current_club: p.currentClub || null,
      position_group: p.group,
      foot: p.foot,
      status: p.status,
      target_year: p.targetYear,
      closed_reason: p.status === "closed" ? p.closedReason || null : null,
      closed_at: p.status === "closed" ? (before.status === "closed" ? before.closed_at : new Date().toISOString()) : null,
    })
    .eq("id", id)
    .eq("team_id", context.team.id);
  if (error) return failed(error.message);

  // A target for a season that exists also shows up in Säsong › Rekrytering.
  if (p.status === "target" && p.targetYear) {
    const { data: season } = await context.supabase
      .from("seasons")
      .select("id")
      .eq("team_id", context.team.id)
      .eq("label", String(p.targetYear))
      .maybeSingle();
    if (season) {
      const { data: existing } = await context.supabase
        .from("recruitment_targets")
        .select("id")
        .eq("season_id", season.id)
        .ilike("full_name", p.fullName)
        .maybeSingle();
      if (!existing) {
        await context.supabase.from("recruitment_targets").insert({
          season_id: season.id,
          full_name: p.fullName,
          current_club: p.currentClub || null,
          position_code: RECRUIT_CODE[p.group] ?? null,
          note: "Från scouting",
        });
      }
    }
  }
  revalidatePath(`/klubb/${clubId}/scouting`, "layout");
  revalidatePath(`/klubb/${clubId}/sasong`, "layout");
  return { ok: true };
}

export async function deleteScouted(clubId: string, id: string): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(id)) return SIGNED_OUT;
  const { error, count } = await context.supabase
    .from("scouted_players")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("team_id", context.team.id);
  if (error) return failed(error.message);
  if (!count) return NOT_ALLOWED;
  revalidatePath(`/klubb/${clubId}/scouting`, "layout");
  return { ok: true };
}

const reportSchema = z.object({
  id: z.string().refine(isUuid).nullable(),
  watchedOn: z.iso.date().nullable(),
  matchLabel: z.string().trim().max(100).nullable(),
  method: z.enum(["live", "video"]).nullable(),
  ratings: z.record(z.string().refine(isAttributeKey), z.number().int().min(1).max(10)),
  summary: z.string().trim().max(1000).nullable(),
});

export async function saveScoutReport(clubId: string, scoutedId: string, input: z.infer<typeof reportSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(scoutedId)) return SIGNED_OUT;
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Rapporten kunde inte läsas. Ladda om sidan och försök igen." };
  const r = parsed.data;
  if (Object.keys(r.ratings).length === 0 && !r.summary) {
    return { ok: false, message: "Bedöm minst en egenskap eller skriv ett omdöme." };
  }
  const row = {
    scouted_player_id: scoutedId,
    watched_on: r.watchedOn,
    match_label: r.matchLabel || null,
    method: r.method,
    ratings: r.ratings,
    summary: r.summary || null,
  };
  // A new report answers the open assignment about this player, if any:
  // "titta närmare på" first, else the player type it was proposed for.
  const assignmentId = r.id ? undefined : await openAssignmentFor(context.supabase, scoutedId);
  const { error, count } = r.id
    ? await context.supabase.from("scout_reports").update(row, { count: "exact" }).eq("id", r.id).eq("scouted_player_id", scoutedId)
    : await context.supabase.from("scout_reports").insert({ ...row, assignment_id: assignmentId ?? null }, { count: "exact" });
  if (error) return failed(error.message);
  if (!count) return NOT_ALLOWED;
  // Touch the player so the board shows recent activity first.
  await context.supabase.from("scouted_players").update({ updated_at: new Date().toISOString() }).eq("id", scoutedId);
  revalidatePath(`/klubb/${clubId}/scouting`, "layout");
  return { ok: true };
}

export async function deleteScoutReport(clubId: string, reportId: string): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context || !isUuid(reportId)) return SIGNED_OUT;
  const { error, count } = await context.supabase.from("scout_reports").delete({ count: "exact" }).eq("id", reportId);
  if (error) return failed(error.message);
  if (!count) return NOT_ALLOWED;
  revalidatePath(`/klubb/${clubId}/scouting`, "layout");
  return { ok: true };
}

const needSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  group: z.enum(POSITION_GROUPS),
  wanted: z.number().int().min(0).max(15).nullable(),
});

export async function saveNeed(clubId: string, input: z.infer<typeof needSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = needSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Skriv ett antal mellan 0 och 15." };
  const n = parsed.data;
  const { error } =
    n.wanted === null
      ? await context.supabase
          .from("squad_needs")
          .delete()
          .eq("team_id", context.team.id)
          .eq("year", n.year)
          .eq("position_group", n.group)
      : await context.supabase
          .from("squad_needs")
          .upsert({ team_id: context.team.id, year: n.year, position_group: n.group, wanted: n.wanted });
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}/scouting`, "layout");
  return { ok: true };
}

type Supabase = NonNullable<Awaited<ReturnType<typeof teamContext>>>["supabase"];

async function openAssignmentFor(supabase: Supabase, scoutedId: string) {
  const { data: direct } = await supabase
    .from("scout_assignments")
    .select("id")
    .eq("scouted_player_id", scoutedId)
    .in("status", ["new", "active"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (direct) return direct.id as string;
  const { data: player } = await supabase.from("scouted_players").select("assignment_id").eq("id", scoutedId).maybeSingle();
  if (!player?.assignment_id) return null;
  const { data: proposed } = await supabase
    .from("scout_assignments")
    .select("id")
    .eq("id", player.assignment_id)
    .in("status", ["new", "active"])
    .maybeSingle();
  return (proposed?.id as string | undefined) ?? null;
}

// ---------------------------------------------------------------------------
// Assignments (Scouting › Uppdrag)
// ---------------------------------------------------------------------------

const DENIED = (message: string): ActionResult =>
  message.includes("no head scout")
    ? { ok: false, message: "Klubben har ingen huvudscout än. Välj hela rekryteringsteamet eller en viss scout." }
    : message.includes("Not a scout")
      ? { ok: false, message: "Den personen är inte med i rekryteringsteamet." }
      : message.includes("Not allowed")
        ? NOT_ALLOWED
        : FAILED;

const assignmentSchema = z
  .object({
    kind: z.enum(ASSIGNMENT_KINDS),
    title: z.string().trim().max(120),
    receiver: z.enum(RECEIVERS),
    scoutId: z.string().refine(isUuid).nullable(),
    group: z.enum(POSITION_GROUPS).nullable(),
    ageMin: z.number().int().min(10).max(60).nullable(),
    ageMax: z.number().int().min(10).max(60).nullable(),
    foot: z.enum(FEET).nullable(),
    attributes: z.array(z.string().refine(isAttributeKey)).max(8),
    where: z.string().trim().max(200).nullable(),
    note: z.string().trim().max(1000).nullable(),
    priority: z.enum(PRIORITY_LEVELS),
    dueOn: z.iso.date().nullable(),
    scoutedPlayerId: z.string().refine(isUuid).nullable(),
    newPlayer: playerSchema.nullable(),
    priorities: z.array(z.object({ group: z.enum(POSITION_GROUPS), level: z.enum(PRIORITY_LEVELS) })).max(6),
  })
  .refine((a) => a.ageMin === null || a.ageMax === null || a.ageMin <= a.ageMax);

export async function createAssignment(clubId: string, input: z.infer<typeof assignmentSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = assignmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Kontrollera uppgifterna. Åldern skrivs som två tal, det lägre först." };
  const a = parsed.data;
  if (a.kind === "priority" && a.priorities.length === 0) return { ok: false, message: "Lägg till minst en position." };
  if (a.kind === "profile" && !a.group) return { ok: false, message: "Välj position." };
  if (a.receiver === "scout" && !a.scoutId) return { ok: false, message: "Välj vilken scout som ska ta uppdraget." };

  let scoutedPlayerId = a.kind === "player" ? a.scoutedPlayerId : null;
  let title = a.title;
  if (a.kind === "player" && !scoutedPlayerId) {
    if (!a.newPlayer) return { ok: false, message: "Välj en spelare från tavlan eller skriv in en ny." };
    const created = await createScouted(clubId, a.newPlayer);
    if (!created.ok) return created;
    scoutedPlayerId = created.id ?? null;
  }
  if (a.kind === "player") {
    const { data: sp } = await context.supabase.from("scouted_players").select("full_name").eq("id", scoutedPlayerId).maybeSingle();
    if (!sp) return NOT_ALLOWED;
    title = sp.full_name as string;
  }
  if (a.kind === "priority") title = title || "Prioriteringar";
  if (!title) return { ok: false, message: "Skriv en rubrik." };

  const { data, error } = await context.supabase.rpc("create_scout_assignment", {
    p_team_id: context.team.id,
    p_kind: a.kind,
    p_title: title,
    p_receiver: a.receiver,
    p_scout_id: a.receiver === "scout" ? a.scoutId : null,
    p_position_group: a.kind === "profile" ? a.group : null,
    p_age_min: a.kind === "profile" ? a.ageMin : null,
    p_age_max: a.kind === "profile" ? a.ageMax : null,
    p_foot: a.kind === "profile" ? a.foot : null,
    p_attributes: a.kind === "profile" ? a.attributes : [],
    p_where: a.kind === "player" ? null : a.where,
    p_note: a.note,
    p_priority: a.priority,
    p_due_on: a.kind === "priority" ? null : a.dueOn,
    p_scouted_player_id: scoutedPlayerId,
    p_priorities: a.kind === "priority" ? a.priorities : [],
  });
  if (error) return DENIED(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true, id: data as string };
}

async function rpc(clubId: string, fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const { error } = await context.supabase.rpc(fn, args);
  if (error) return DENIED(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true };
}

export async function distributeAssignment(clubId: string, id: string, userIds: string[], note: string): Promise<ActionResult> {
  if (!isUuid(id) || !userIds.every(isUuid)) return FAILED;
  if (userIds.length === 0) return { ok: false, message: "Välj minst en scout." };
  return rpc(clubId, "distribute_scout_assignment", { p_id: id, p_user_ids: userIds, p_note: note.trim().slice(0, 500) || null });
}

export async function takeAssignment(clubId: string, id: string): Promise<ActionResult> {
  if (!isUuid(id)) return FAILED;
  return rpc(clubId, "take_scout_assignment", { p_id: id });
}

export async function setAssignmentPartDone(clubId: string, id: string, done: boolean): Promise<ActionResult> {
  if (!isUuid(id)) return FAILED;
  return rpc(clubId, "set_scout_assignment_part_done", { p_id: id, p_done: done });
}

export async function setAssignmentStatus(clubId: string, id: string, status: "active" | "done" | "cancelled"): Promise<ActionResult> {
  if (!isUuid(id) || !["active", "done", "cancelled"].includes(status)) return FAILED;
  return rpc(clubId, "set_scout_assignment_status", { p_id: id, p_status: status });
}

export async function setScoutArea(clubId: string, userId: string, area: string): Promise<ActionResult> {
  if (!isUuid(clubId) || !isUuid(userId)) return FAILED;
  return rpc(clubId, "set_scout_area", { p_club_id: clubId, p_user_id: userId, p_area: area.trim().slice(0, 80) });
}

// ---------------------------------------------------------------------------
// Reports to the sporting director (TJ, 2026-12-25)
// ---------------------------------------------------------------------------

const submissionSchema = z.object({
  kind: z.enum(SUBMISSION_KINDS),
  title: z.string().trim().max(120),
  message: z.string().trim().max(2000),
  scoutedPlayerId: z.string().refine(isUuid).nullable(),
  scoutReportId: z.string().refine(isUuid).nullable(),
  opponentReportId: z.string().refine(isUuid).nullable(),
  recipientRoleIds: z.array(z.string().refine(isUuid)).max(20),
});

export async function sendSubmission(clubId: string, input: z.infer<typeof submissionSchema>): Promise<ActionResult> {
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Kontrollera uppgifterna. Meddelandet får vara högst 2 000 tecken." };
  const s = parsed.data;
  if (s.kind === "player" && !s.scoutedPlayerId) return { ok: false, message: "Välj en spelare från tavlan." };
  if (s.kind === "opponent" && !s.opponentReportId && !s.message) return { ok: false, message: "Välj en liverapport eller skriv analysen." };
  if (s.kind === "analysis" && !s.message) return { ok: false, message: "Skriv vad du vill berätta." };
  if (s.recipientRoleIds.length === 0) return { ok: false, message: "Välj vem som ska få det." };

  let title = s.title;
  if (!title && s.kind === "player") {
    const { data } = await context.supabase.from("scouted_players").select("full_name").eq("id", s.scoutedPlayerId).maybeSingle();
    title = (data?.full_name as string | undefined) ?? "";
  }
  if (!title && s.kind === "opponent" && s.opponentReportId) {
    const { data } = await context.supabase.from("opponent_reports").select("opponent").eq("id", s.opponentReportId).maybeSingle();
    title = (data?.opponent as string | undefined) ?? "";
  }
  if (!title) return { ok: false, message: "Skriv en rubrik." };

  const { data, error } = await context.supabase.rpc("send_scout_submission", {
    p_team_id: context.team.id,
    p_kind: s.kind,
    p_title: title,
    p_message: s.message || null,
    p_scouted_player_id: s.kind === "player" ? s.scoutedPlayerId : null,
    p_scout_report_id: s.kind === "player" ? s.scoutReportId : null,
    p_opponent_report_id: s.kind === "opponent" ? s.opponentReportId : null,
    p_recipient_role_ids: [...new Set(s.recipientRoleIds)],
  });
  if (error) return DENIED(error.message);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: true, id: data as string };
}

/** Mark one report (or, with id null, every unread one) read or unread. */
export async function setSubmissionRead(clubId: string, id: string | null, read: boolean): Promise<ActionResult> {
  if (id !== null && !isUuid(id)) return FAILED;
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  return rpc(clubId, "set_scout_submission_read", { p_team_id: context.team.id, p_id: id, p_read: read });
}

const replySchema = z.object({
  submissionId: z.string().refine(isUuid),
  audience: z.enum(["sender", "team"]),
  message: z.string().trim().min(1).max(2000),
});

/** The sporting director answers a report: to the one who sent it, or to the whole recruitment team. */
export async function replySubmission(clubId: string, input: z.infer<typeof replySchema>): Promise<ActionResult> {
  const parsed = replySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Skriv ett svar på högst 2 000 tecken." };
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  return rpc(clubId, "reply_scout_submission", {
    p_team_id: context.team.id,
    p_submission_id: parsed.data.submissionId,
    p_audience: parsed.data.audience,
    p_message: parsed.data.message,
  });
}

/** Mark one reply (or, with id null, every one you have received) read or unread, for yourself. */
export async function setReplyRead(clubId: string, id: string | null, read: boolean): Promise<ActionResult> {
  if (id !== null && !isUuid(id)) return FAILED;
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  return rpc(clubId, "set_scout_reply_read", { p_team_id: context.team.id, p_id: id, p_read: read });
}

/**
 * Önskelista (TJ, 2026-12-26): the sporting director puts a player everyone
 * agrees on there, or takes them off again. The list is the players marked
 * "Aktuell för värvning", so it is the same step as on the player board.
 */
export async function setOnWishlist(clubId: string, playerId: string, on: boolean): Promise<ActionResult> {
  if (!isUuid(playerId)) return FAILED;
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  const { data: direct } = await context.supabase.rpc("can_direct_scouting", { p_club_id: clubId });
  if (direct !== true) return NOT_ALLOWED;
  const { error } = await context.supabase
    .from("scouted_players")
    .update({ status: on ? "target" : "watching", closed_reason: null, closed_at: null })
    .eq("id", playerId)
    .eq("team_id", context.team.id);
  if (error) return failed(error.message);
  revalidatePath(`/klubb/${clubId}/scouting`, "layout");
  return { ok: true };
}

/** A receiver passes a report on, for example the sporting director to the head coach. */
export async function forwardSubmission(clubId: string, id: string, roleIds: string[]): Promise<ActionResult> {
  if (!isUuid(id) || !roleIds.every(isUuid)) return FAILED;
  if (roleIds.length === 0) return { ok: false, message: "Välj vem som ska få den." };
  const context = await teamContext(clubId);
  if (!context) return SIGNED_OUT;
  return rpc(clubId, "forward_scout_submission", { p_team_id: context.team.id, p_submission_id: id, p_recipient_role_ids: [...new Set(roleIds)] });
}
