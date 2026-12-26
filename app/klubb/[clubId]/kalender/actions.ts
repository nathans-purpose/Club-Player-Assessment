"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
import { staffAccess } from "@/lib/staff-tabs/access";
import { loadMyStaffRole } from "@/lib/staff-tabs/data";

// Kalender (TJ, 2026-12-26): add and change what is on a day. Each action
// checks the same rights as the page it belongs to; the database checks again.

export type CalendarResult = { ok: true } | { ok: false; message: string };

const FAILED: CalendarResult = { ok: false, message: "Det gick inte att spara. Försök igen." };
const NOT_ALLOWED: CalendarResult = { ok: false, message: "Din roll kan inte ändra det här." };

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullable();
const short = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

async function rights(clubId: string) {
  const context = await loadClubContext(clubId);
  if (!context) return null;
  const [role, board] = await Promise.all([loadMyStaffRole(context), loadBoardAccess(clubId)]);
  const access = staffAccess(role?.areas ?? null, context.role === "admin");
  return { ...context, access, isBoard: board.board };
}

function done(clubId: string): CalendarResult {
  revalidatePath(`/klubb/${clubId}/kalender`);
  revalidatePath(`/klubb/${clubId}/hem`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Matches: league, cup and training matches, added by hand or moved.
// ---------------------------------------------------------------------------

const matchInput = z.object({
  id: z.string().uuid().nullable(),
  date: day,
  time: clock,
  place: short(80),
  note: short(300),
  matchKind: z.enum(["league", "cup", "friendly"]),
  opponent: z.string().trim().min(1).max(80),
  venue: z.enum(["home", "away"]).nullable(),
});

export async function saveCalendarMatch(clubId: string, input: unknown): Promise<CalendarResult> {
  const parsed = matchInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Skriv motståndaren och välj en dag." };
  const context = await rights(clubId);
  if (!context) return FAILED;
  const season = context.activeSeason;
  if (!season || !context.team) return { ok: false, message: "Laget har ingen säsong att lägga matchen i." };
  if (!context.access.writeMatches || !context.canEditTeam) return NOT_ALLOWED;
  const m = parsed.data;
  const row = {
    played_on: m.date,
    starts_at: m.time,
    place: m.place,
    comment: m.note,
    kind: m.matchKind,
    opponent: m.opponent,
    venue: m.venue,
  };
  const { supabase } = context;
  if (m.id) {
    const { data: before } = await supabase
      .from("season_matches")
      .select("played_on, moved_from, kind")
      .eq("id", m.id)
      .eq("season_id", season.id)
      .maybeSingle();
    if (!before) return FAILED;
    // A league or cup match that changes day remembers the day it was first set for.
    const moved =
      before.played_on && before.played_on !== m.date && m.matchKind !== "friendly"
        ? ((before.moved_from as string | null) ?? (before.played_on as string))
        : (before.moved_from as string | null);
    const { error } = await supabase
      .from("season_matches")
      .update({ ...row, moved_from: moved === m.date ? null : moved })
      .eq("id", m.id)
      .eq("season_id", season.id);
    return error ? FAILED : done(clubId);
  }
  const half = m.matchKind === "league" ? (Number(m.date.slice(5, 7)) <= 6 ? "spring" : "autumn") : null;
  const { error } = await supabase.from("season_matches").insert({ ...row, half, season_id: season.id });
  return error ? FAILED : done(clubId);
}

export async function deleteCalendarMatch(clubId: string, matchId: string): Promise<CalendarResult> {
  const context = await rights(clubId);
  if (!context?.activeSeason || !isUuid(matchId)) return FAILED;
  if (!context.access.writeMatches || !context.canEditTeam) return NOT_ALLOWED;
  const { error } = await context.supabase.from("season_matches").delete().eq("id", matchId).eq("season_id", context.activeSeason.id);
  return error ? FAILED : done(clubId);
}

// ---------------------------------------------------------------------------
// Kalender's own entries: training, reminders, notes, other events.
// ---------------------------------------------------------------------------

const entryInput = z.object({
  id: z.string().uuid().nullable(),
  kind: z.enum(["training", "reminder", "note", "other"]),
  title: z.string().trim().max(80),
  date: day,
  time: clock,
  endTime: clock,
  place: short(80),
  note: short(1000),
  audience: z.enum(["me", "team", "board"]),
  plannedOn: day.nullable(),
  cancelled: z.boolean(),
});

const DEFAULT_TITLES = { training: "Träning", reminder: "Påminnelse", note: "Anteckning", other: "Händelse" } as const;

export async function saveCalendarEntry(clubId: string, input: unknown): Promise<CalendarResult> {
  const parsed = entryInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Kontrollera dag och tider och försök igen." };
  const context = await rights(clubId);
  if (!context) return FAILED;
  const e = parsed.data;
  // Training always belongs to the team; the rest to whoever it is for.
  const audience = e.kind === "training" ? "team" : e.audience;
  if (e.kind === "training" && !context.access.writeFitness) return NOT_ALLOWED;
  if (audience === "team" && (!context.team || !context.canEditTeam)) return NOT_ALLOWED;
  if (audience === "board" && !context.isBoard) return NOT_ALLOWED;
  const row = {
    kind: e.kind,
    title: e.title || DEFAULT_TITLES[e.kind],
    on_date: e.date,
    starts_at: e.time,
    ends_at: e.endTime,
    place: e.place,
    note: e.note,
    audience,
    team_id: audience === "board" ? null : (context.team?.id ?? null),
    planned_on: e.kind === "training" ? e.plannedOn : null,
    cancelled: e.kind === "training" && e.plannedOn ? e.cancelled : false,
  };
  const { supabase } = context;
  const { error } = e.id
    ? await supabase.from("calendar_entries").update(row).eq("id", e.id).eq("club_id", clubId)
    : await supabase.from("calendar_entries").insert({ ...row, club_id: clubId });
  return error ? FAILED : done(clubId);
}

export async function deleteCalendarEntry(clubId: string, entryId: string): Promise<CalendarResult> {
  const context = await loadClubContext(clubId);
  if (!context || !isUuid(entryId)) return FAILED;
  const { error } = await context.supabase.from("calendar_entries").delete().eq("id", entryId).eq("club_id", clubId);
  return error ? FAILED : done(clubId);
}

// ---------------------------------------------------------------------------
// The board's meetings and decisions: day, time and place.
// ---------------------------------------------------------------------------

const meetingInput = z.object({ id: z.string().uuid(), date: day, time: clock, place: short(80) });

export async function moveBoardMeeting(clubId: string, input: unknown): Promise<CalendarResult> {
  const parsed = meetingInput.safeParse(input);
  if (!parsed.success) return FAILED;
  const context = await rights(clubId);
  if (!context?.isBoard) return NOT_ALLOWED;
  const m = parsed.data;
  const { error } = await context.supabase
    .from("board_meetings")
    .update({ held_on: m.date, starts_at: m.time, place: m.place })
    .eq("id", m.id)
    .eq("club_id", clubId);
  revalidatePath(`/klubb/${clubId}/styrelse`);
  return error ? FAILED : done(clubId);
}

const decisionInput = z.object({ id: z.string().uuid(), date: day });

export async function moveBoardDecision(clubId: string, input: unknown): Promise<CalendarResult> {
  const parsed = decisionInput.safeParse(input);
  if (!parsed.success) return FAILED;
  const context = await rights(clubId);
  if (!context?.isBoard) return NOT_ALLOWED;
  const { error } = await context.supabase
    .from("board_decisions")
    .update({ due_on: parsed.data.date })
    .eq("id", parsed.data.id)
    .eq("club_id", clubId);
  revalidatePath(`/klubb/${clubId}/styrelse/beslut`);
  return error ? FAILED : done(clubId);
}
