import "server-only";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { type ClubContext, loadClubContext, requireClubMember } from "@/lib/assessment/data";
import { BOARD_YEAR_COOKIE_PREFIX } from "@/lib/season/look-back";
import { loadMyStaffRole } from "@/lib/staff-tabs/data";
import {
  type AgendaItem,
  type BudgetKind,
  type BudgetLine,
  type CalendarItem,
  type Decision,
  type FinanceEntry,
  impliedThrough,
  isDecisionLink,
  isDecisionStatus,
  lineActual,
  type Meeting,
} from "./model";
import { isMeetingKind } from "./templates";
import type { FinancePlan, PlanUnit } from "./plans";
import { boardYearOf, boardYearRange } from "./year";

type Supabase = ClubContext["supabase"];

export type BoardAccess = {
  /** May open Styrelse: the board, and roles the club lets read it. */
  read: boolean;
  /** On the board: writes everything and sees board-only lines and the finances. */
  board: boolean;
  /** Keeps Ekonomi: the board and the club's Ekonom (can_manage_finance()). */
  finance: boolean;
};

/** What the signed-in member may do in Styrelse. Being admin alone gives nothing. */
export const loadBoardAccess = cache(async (clubId: string): Promise<BoardAccess> => {
  const context = await loadClubContext(clubId);
  if (!context) return { read: false, board: false, finance: false };
  // Both at once: one trip to the database fewer on every page that asks.
  const [role, { data }] = await Promise.all([
    loadMyStaffRole(context),
    context.supabase.rpc("can_read_board", { p_club_id: clubId }),
  ]);
  // Someone who holds several roles gets what each of them gives (TJ, 2026-12-25).
  const board = Boolean(role?.areas.includes("board"));
  if (board) return { read: true, board, finance: true };
  const finance = Boolean(role?.areas.includes("finance"));
  return { read: data === true, board: false, finance };
});

/** The board year a member looks at; cookie per club, kept like the season's (lib/season/look-back.ts). */
export function boardYearCookie(clubId: string): string {
  return `${BOARD_YEAR_COOKIE_PREFIX}${clubId}`;
}

export type BoardYear = {
  /** The newest year the board has started. */
  current: number;
  /** The year being looked at: the current one, or an earlier one chosen in the year picker. */
  viewed: number;
  /** Looking at an earlier year. */
  past: boolean;
  /** The current year has been gone through (false when it started by itself). */
  reviewed: boolean;
  /** The month the board's year starts (1 = January). */
  startMonth: number;
  /** Every started year, newest first. */
  years: number[];
};

/**
 * The board's year: starts the current one by itself when its first day has
 * come (ensure_board_year()), and reads which year the member looks at.
 */
export const loadBoardYear = cache(async (clubId: string): Promise<BoardYear> => {
  const context = await loadClubContext(clubId);
  const today = new Date().toISOString().slice(0, 10);
  const fallback = boardYearOf(today);
  if (!context) return { current: fallback, viewed: fallback, past: false, reviewed: true, startMonth: 1, years: [fallback] };
  const { supabase } = context;
  const { data: ensured } = await supabase.rpc("ensure_board_year", { p_club_id: clubId });
  const [{ data: club }, { data: rows }, store] = await Promise.all([
    supabase.from("clubs").select("board_year_start_month").eq("id", clubId).maybeSingle(),
    supabase.from("board_years").select("year, reviewed").eq("club_id", clubId).order("year", { ascending: false }),
    cookies(),
  ]);
  const startMonth = (club?.board_year_start_month as number | null) ?? 1;
  const years = (rows ?? []).map((r) => r.year as number);
  const current = (ensured as number | null) ?? years[0] ?? boardYearOf(today, startMonth);
  if (!years.includes(current)) years.unshift(current);
  const asked = Number(store.get(boardYearCookie(clubId))?.value);
  const viewed = years.includes(asked) && asked < current ? asked : current;
  const reviewed = (rows ?? []).find((r) => r.year === current)?.reviewed !== false;
  return { current, viewed, past: viewed !== current, reviewed, startMonth, years };
});

export type BoardContext = ClubContext & { access: BoardAccess };

/** For Styrelse's pages: others get a 404, as if the page did not exist. */
/** For Ekonomi: the board and the Ekonom; others get a 404. */
export async function requireFinance(clubId: string): Promise<BoardContext> {
  const context = await requireClubMember(clubId);
  const access = await loadBoardAccess(clubId);
  if (!access.finance) notFound();
  return { ...context, access };
}

export async function requireBoard(clubId: string, { boardOnly = false } = {}): Promise<BoardContext> {
  const context = await requireClubMember(clubId);
  const access = await loadBoardAccess(clubId);
  if (!access.read || (boardOnly && !access.board)) notFound();
  return { ...context, access };
}

export async function loadMeetings(supabase: Supabase, clubId: string): Promise<Meeting[]> {
  const { data } = await supabase
    .from("board_meetings")
    .select("id, title, held_on, starts_at, place, attendees, absent, adjusters, minutes_done, kind, chair, secretary, minutes_mode, free_notes, remind_minutes, remind_role_ids")
    .eq("club_id", clubId)
    .order("held_on", { ascending: false });
  return (data ?? []).map((m) => ({
    id: m.id as string,
    title: m.title as string,
    heldOn: m.held_on as string,
    startsAt: m.starts_at ? (m.starts_at as string).slice(0, 5) : null,
    place: (m.place as string | null) ?? null,
    attendees: (m.attendees as string | null) ?? null,
    absent: (m.absent as string | null) ?? null,
    adjusters: (m.adjusters as string | null) ?? null,
    minutesDone: Boolean(m.minutes_done),
    kind: isMeetingKind(m.kind) ? m.kind : "board",
    chair: (m.chair as string | null) ?? null,
    secretary: (m.secretary as string | null) ?? null,
    minutesMode: m.minutes_mode === "free" ? "free" : "points",
    freeNotes: (m.free_notes as string | null) ?? null,
    remindMinutes: (m.remind_minutes as number | null) ?? null,
    remindRoleIds: (m.remind_role_ids as string[] | null) ?? [],
  }));
}

export async function loadAgenda(supabase: Supabase, meetingId: string): Promise<AgendaItem[]> {
  const { data } = await supabase
    .from("board_agenda_items")
    .select("id, meeting_id, position, title, notes, guide, board_only")
    .eq("meeting_id", meetingId)
    .order("position")
    .order("created_at");
  return (data ?? []).map((i) => ({
    id: i.id as string,
    meetingId: i.meeting_id as string,
    position: i.position as number,
    title: i.title as string,
    notes: (i.notes as string | null) ?? null,
    guide: (i.guide as string | null) ?? null,
    boardOnly: Boolean(i.board_only),
  }));
}

/**
 * The club's decisions: one meeting's, or one year's. An earlier year also
 * shows what followed from it into later years (carriedFrom).
 */
export async function loadDecisions(
  supabase: Supabase,
  clubId: string,
  { meetingId, year, past = false }: { meetingId?: string; year?: number; past?: boolean } = {},
): Promise<Decision[]> {
  let query = supabase
    .from("board_decisions")
    .select("id, meeting_id, agenda_item_id, text, owner_id, due_on, status, done_on, linked_to, board_only, created_at, year, carried_from, dropped_on")
    .eq("club_id", clubId);
  if (meetingId) query = query.eq("meeting_id", meetingId);
  if (year !== undefined) query = past ? query.or(`year.eq.${year},and(carried_from.lte.${year},year.gt.${year})`) : query.eq("year", year);
  const { data } = await query.order("created_at");
  return (data ?? []).flatMap((d) =>
    isDecisionStatus(d.status)
      ? [
          {
            id: d.id as string,
            meetingId: (d.meeting_id as string | null) ?? null,
            agendaItemId: (d.agenda_item_id as string | null) ?? null,
            text: d.text as string,
            ownerId: (d.owner_id as string | null) ?? null,
            dueOn: (d.due_on as string | null) ?? null,
            status: d.status,
            doneOn: (d.done_on as string | null) ?? null,
            linkedTo: isDecisionLink(d.linked_to) ? d.linked_to : null,
            boardOnly: Boolean(d.board_only),
            createdAt: d.created_at as string,
            year: d.year as number,
            carriedFrom: (d.carried_from as number | null) ?? null,
            dropped: d.dropped_on !== null && d.dropped_on !== undefined,
          },
        ]
      : [],
  );
}

/** One board year's wheel; every year has its own copy. */
export async function loadCalendarItems(supabase: Supabase, clubId: string, year: number): Promise<CalendarItem[]> {
  const { data } = await supabase
    .from("board_calendar_items")
    .select("id, title, month, day, kind, note")
    .eq("club_id", clubId)
    .eq("year", year)
    .order("month")
    .order("day", { nullsFirst: false });
  return (data ?? []).map((i) => ({
    id: i.id as string,
    title: i.title as string,
    month: i.month as number,
    day: (i.day as number | null) ?? null,
    kind: i.kind === "finance" ? "finance" : "board",
    note: (i.note as string | null) ?? null,
  }));
}

export async function loadBudget(
  supabase: Supabase,
  clubId: string,
  year: number,
  today = new Date().toISOString().slice(0, 10),
  startMonth = 1,
) {
  const [{ data: lines }, { data: meta }, { data: years }, entries] = await Promise.all([
    supabase
      .from("board_budget_lines")
      .select("id, kind, name, budget, actual, position")
      .eq("club_id", clubId)
      .eq("year", year)
      .order("position")
      .order("created_at"),
    supabase.from("board_budget_years").select("actual_through, opening_balance, updated_by, updated_at").eq("club_id", clubId).eq("year", year).maybeSingle(),
    supabase.from("board_budget_lines").select("year").eq("club_id", clubId),
    loadFinanceEntries(supabase, clubId, year, startMonth),
  ]);
  const byLine = Map.groupBy(entries, (e) => e.lineId);
  const stored = (meta?.actual_through as number | null) ?? null;
  return {
    lines: (lines ?? []).map((l): BudgetLine => {
      const manual = l.actual === null ? null : Number(l.actual);
      const own = byLine.get(l.id as string) ?? [];
      return {
        id: l.id as string,
        kind: l.kind === "expense" ? "expense" : "income",
        name: l.name as string,
        budget: Number(l.budget),
        actual: lineActual(manual, own),
        manual,
        entryCount: own.length,
        position: l.position as number,
      };
    }),
    entries,
    actualThrough: stored ?? impliedThrough(year, today, entries.length > 0, startMonth),
    /** The month typed in by hand, for the edit form. */
    storedThrough: stored,
    /** What was in the bank when the year began, if anyone has said (Kassan). */
    openingBalance: meta?.opening_balance === null || meta?.opening_balance === undefined ? null : Number(meta.opening_balance),
    updatedBy: (meta?.updated_by as string | null) ?? null,
    updatedAt: (meta?.updated_at as string | null) ?? null,
    years: [...new Set((years ?? []).map((y) => y.year as number))].sort((a, b) => b - a),
  };
}

/** The year's entries, newest first. Only the board and the Ekonom get any (RLS). */
export async function loadFinanceEntries(supabase: Supabase, clubId: string, year: number, startMonth = 1): Promise<FinanceEntry[]> {
  const { from, to } = boardYearRange(year, startMonth);
  const { data } = await supabase
    .from("board_finance_entries")
    .select("id, line_id, entry_date, amount, description, receipt_type, created_by, sponsor_id, plan_id, plan_index")
    .eq("club_id", clubId)
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []).map((e) => ({
    id: e.id as string,
    lineId: e.line_id as string,
    date: e.entry_date as string,
    amount: Number(e.amount),
    description: e.description as string,
    receiptType: (e.receipt_type as string | null) ?? null,
    createdBy: (e.created_by as string | null) ?? null,
    sponsorId: (e.sponsor_id as string | null) ?? null,
    planId: (e.plan_id as string | null) ?? null,
    planIndex: (e.plan_index as number | null) ?? null,
  }));
}

export type Sponsor = {
  id: string;
  name: string;
  level: string | null;
  yearlyAmount: number;
  startsOn: string | null;
  endsOn: string | null;
  note: string | null;
};

/** The club's sponsors, by name. Only the board and the Ekonom get any (RLS). */
export async function loadSponsors(supabase: Supabase, clubId: string): Promise<Sponsor[]> {
  const { data } = await supabase
    .from("board_sponsors")
    .select("id, name, level, yearly_amount, starts_on, ends_on, note")
    .eq("club_id", clubId)
    .order("name");
  return (data ?? []).map((s) => ({
    id: s.id as string,
    name: s.name as string,
    level: (s.level as string | null) ?? null,
    yearlyAmount: Number(s.yearly_amount),
    startsOn: (s.starts_on as string | null) ?? null,
    endsOn: (s.ends_on as string | null) ?? null,
    note: (s.note as string | null) ?? null,
  }));
}

/** The club's recurring payments (lib/board/plans.ts), all years. */
export async function loadPlans(supabase: Supabase, clubId: string): Promise<FinancePlan[]> {
  const { data } = await supabase
    .from("board_finance_plans")
    .select("id, kind, line_name, description, sponsor_id, every_unit, every_count, first_date, amount, parts, times, ended_on")
    .eq("club_id", clubId)
    .order("first_date");
  return (data ?? []).map((p) => ({
    id: p.id as string,
    kind: p.kind as BudgetKind,
    lineName: p.line_name as string,
    description: p.description as string,
    sponsorId: (p.sponsor_id as string | null) ?? null,
    everyUnit: p.every_unit as PlanUnit,
    everyCount: Number(p.every_count),
    firstDate: p.first_date as string,
    amount: p.amount === null ? null : Number(p.amount),
    parts: p.parts ? (p.parts as (number | string)[]).map(Number) : null,
    times: p.times === null ? null : Number(p.times),
    endedOn: (p.ended_on as string | null) ?? null,
  }));
}

/** Names of the club's members, by user id; never their addresses. */
export async function loadMemberNames(supabase: Supabase, clubId: string) {
  const [{ data: members }, { data: extra }, { data: boardRoles }] = await Promise.all([
    supabase.from("club_members").select("user_id, staff_roles!club_members_staff_role_fk(name, area)").eq("club_id", clubId),
    supabase.from("club_member_roles").select("user_id, staff_role_id").eq("club_id", clubId),
    supabase.from("staff_roles").select("id").eq("club_id", clubId).eq("area", "board"),
  ]);
  // A further role on the board counts too (one person can hold several roles).
  const boardIds = new Set((boardRoles ?? []).map((r) => r.id as string));
  const alsoOnBoard = new Set((extra ?? []).filter((r) => boardIds.has(r.staff_role_id as string)).map((r) => r.user_id as string));
  const ids = (members ?? []).map((m) => m.user_id as string);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? null]));
  return (members ?? [])
    .map((m) => {
      const role = m.staff_roles as unknown as { name: string; area: string } | null;
      return {
        userId: m.user_id as string,
        name: names.get(m.user_id as string) || role?.name || "Ledare",
        onBoard: role?.area === "board" || alsoOnBoard.has(m.user_id as string),
      };
    })
    .sort((a, b) => Number(b.onBoard) - Number(a.onBoard) || a.name.localeCompare(b.name, "sv"));
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
