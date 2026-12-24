import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { type ClubContext, loadClubContext, requireClubMember } from "@/lib/assessment/data";
import { loadMyStaffRole } from "@/lib/staff-tabs/data";
import {
  type AgendaItem,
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
  const role = await loadMyStaffRole(context);
  const board = role?.area === "board";
  if (board) return { read: true, board, finance: true };
  const finance = role?.area === "finance";
  const { data } = await context.supabase.rpc("can_read_board", { p_club_id: clubId });
  return { read: data === true, board: false, finance };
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
    .select("id, title, held_on, starts_at, place, attendees, absent, adjusters, minutes_done, kind, chair, secretary")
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

export async function loadDecisions(supabase: Supabase, clubId: string, meetingId?: string): Promise<Decision[]> {
  let query = supabase
    .from("board_decisions")
    .select("id, meeting_id, agenda_item_id, text, owner_id, due_on, status, done_on, linked_to, board_only, created_at")
    .eq("club_id", clubId);
  if (meetingId) query = query.eq("meeting_id", meetingId);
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
          },
        ]
      : [],
  );
}

export async function loadCalendarItems(supabase: Supabase, clubId: string): Promise<CalendarItem[]> {
  const { data } = await supabase
    .from("board_calendar_items")
    .select("id, title, month, day, kind, note")
    .eq("club_id", clubId)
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

export async function loadBudget(supabase: Supabase, clubId: string, year: number, today = new Date().toISOString().slice(0, 10)) {
  const [{ data: lines }, { data: meta }, { data: years }, entries] = await Promise.all([
    supabase
      .from("board_budget_lines")
      .select("id, kind, name, budget, actual, position")
      .eq("club_id", clubId)
      .eq("year", year)
      .order("position")
      .order("created_at"),
    supabase.from("board_budget_years").select("actual_through, updated_by, updated_at").eq("club_id", clubId).eq("year", year).maybeSingle(),
    supabase.from("board_budget_lines").select("year").eq("club_id", clubId),
    loadFinanceEntries(supabase, clubId, year),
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
    actualThrough: stored ?? impliedThrough(year, today, entries.length > 0),
    /** The month typed in by hand, for the edit form. */
    storedThrough: stored,
    updatedBy: (meta?.updated_by as string | null) ?? null,
    updatedAt: (meta?.updated_at as string | null) ?? null,
    years: [...new Set((years ?? []).map((y) => y.year as number))].sort((a, b) => b - a),
  };
}

/** The year's entries, newest first. Only the board and the Ekonom get any (RLS). */
export async function loadFinanceEntries(supabase: Supabase, clubId: string, year: number): Promise<FinanceEntry[]> {
  const { data } = await supabase
    .from("board_finance_entries")
    .select("id, line_id, entry_date, amount, description, receipt_type, created_by")
    .eq("club_id", clubId)
    .gte("entry_date", `${year}-01-01`)
    .lte("entry_date", `${year}-12-31`)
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
  }));
}

/** Names of the club's members, by user id; never their addresses. */
export async function loadMemberNames(supabase: Supabase, clubId: string) {
  const { data: members } = await supabase.from("club_members").select("user_id, staff_roles(name, area)").eq("club_id", clubId);
  const ids = (members ?? []).map((m) => m.user_id as string);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? null]));
  return (members ?? [])
    .map((m) => {
      const role = m.staff_roles as unknown as { name: string; area: string } | null;
      return {
        userId: m.user_id as string,
        name: names.get(m.user_id as string) || role?.name || "Ledare",
        onBoard: role?.area === "board",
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
