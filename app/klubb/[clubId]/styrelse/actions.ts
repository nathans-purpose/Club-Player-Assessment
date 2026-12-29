"use server";

import { keepVisitedPages } from "@/lib/supabase/visited-pages";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loadClubContext } from "@/lib/assessment/data";
import { boardYearCookie, loadBoardAccess, loadBoardYear } from "@/lib/board/data";
import { lookBackCookieOptions } from "@/lib/season/look-back";
import { isMeetingKind, MEETING_TYPES, type MeetingKind, nextMeetingSentence, refillPeople, templateAgenda } from "@/lib/board/templates";
import { BUDGET_TEMPLATE, CALENDAR_TEMPLATE, isDecisionLink, isDecisionStatus } from "@/lib/board/model";
import {
  type BudgetStart,
  boardYearRange,
  type DecisionChoice,
  type GoalNext,
  type GoalOutcome,
  type BudgetCarry,
  isBudgetCarry,
  isBudgetStart,
  isGoalNext,
  isGoalOutcome,
} from "@/lib/board/year";

// Styrelse's saves. The database lets only the board write
// (supabase/migrations/20270103000000_board.sql); these check it first so a
// refused save says why instead of doing nothing.

async function board(clubId: string) {
  const [context, access] = await Promise.all([loadClubContext(clubId), loadBoardAccess(clubId)]);
  return context && access.board ? context : null;
}

/** Ekonomi is kept by the board and the club's Ekonom. */
async function finance(clubId: string) {
  const [context, access] = await Promise.all([loadClubContext(clubId), loadBoardAccess(clubId)]);
  return context && access.finance ? context : null;
}

const text = (form: FormData, key: string, max: number) => {
  const v = String(form.get(key) ?? "").trim();
  return v ? v.slice(0, max) : null;
};
const date = (form: FormData, key: string) => {
  const v = String(form.get(key) ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
const time = (form: FormData, key: string) => {
  const v = String(form.get(key) ?? "");
  return /^\d{2}:\d{2}$/.test(v) ? v : null;
};
const id = (form: FormData, key: string) => {
  const v = String(form.get(key) ?? "");
  return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
};
/** Whole kronor from "150 000", "150000" or "150 000 kr"; null when empty. */
const amount = (form: FormData, key: string) => {
  const v = String(form.get(key) ?? "").replace(/[\s\u00a0\u202fkr]/gi, "").replace(",", ".");
  if (!v) return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000_000 ? n : null;
};

/** Minutes before the meeting for its pop-up; empty means no reminder. */
const reminder = (form: FormData) => {
  const n = Number(String(form.get("remind_minutes") ?? ""));
  return String(form.get("remind_minutes") ?? "") !== "" && Number.isInteger(n) && n >= 0 && n <= 1440 ? n : null;
};

/** The ticked roles that are the club's own. */
async function clubRoles(supabase: NonNullable<Awaited<ReturnType<typeof board>>>["supabase"], clubId: string, ticked: string[]) {
  const ids = ticked.filter((v) => /^[0-9a-f-]{36}$/i.test(v));
  if (!ids.length) return [];
  const { data } = await supabase.from("staff_roles").select("id").eq("club_id", clubId).in("id", ids);
  return (data ?? []).map((r) => r.id as string);
}

const base = (clubId: string) => `/klubb/${clubId}/styrelse`;

// ---------------------------------------------------------------------------
// Meetings
// ---------------------------------------------------------------------------

export async function saveMeeting(clubId: string, form: FormData) {
  const context = await board(clubId);
  if (!context) return;
  const { supabase } = context;
  const meetingId = id(form, "id");
  const heldOn = date(form, "held_on");
  if (!heldOn) return;
  const kindRaw = String(form.get("kind") ?? "");
  const row = {
    title: text(form, "title", 80) ?? (isMeetingKind(kindRaw) ? MEETING_TYPES[kindRaw].label : "Styrelsemöte"),
    held_on: heldOn,
    starts_at: time(form, "starts_at"),
    place: text(form, "place", 80),
    attendees: text(form, "attendees", 400),
    absent: text(form, "absent", 400),
    adjusters: text(form, "adjusters", 160),
    chair: text(form, "chair", 80),
    secretary: text(form, "secretary", 80),
    remind_minutes: reminder(form),
    remind_role_ids: await clubRoles(context.supabase, clubId, form.getAll("remind_roles").map(String)),
  };
  if (meetingId) {
    const { data: before } = await supabase
      .from("board_meetings")
      .select("kind, chair, secretary, adjusters")
      .eq("id", meetingId)
      .eq("club_id", clubId)
      .maybeSingle();
    await supabase.from("board_meetings").update(row).eq("id", meetingId).eq("club_id", clubId);
    // The template's sentences that name the chair, secretary or adjusters follow the change.
    if (before && isMeetingKind(before.kind)) {
      const was = { chair: before.chair as string | null, secretary: before.secretary as string | null, adjusters: before.adjusters as string | null };
      const now = { chair: row.chair, secretary: row.secretary, adjusters: row.adjusters };
      if (was.chair !== now.chair || was.secretary !== now.secretary || was.adjusters !== now.adjusters) {
        const { data: items } = await supabase.from("board_agenda_items").select("id, notes").eq("meeting_id", meetingId);
        await Promise.all(
          (items ?? []).flatMap((i) => {
            const notes = (i.notes as string | null) ?? "";
            const next = refillPeople(notes, before.kind, was, now);
            return next === notes ? [] : [supabase.from("board_agenda_items").update({ notes: next.slice(0, 4000) }).eq("id", i.id).eq("meeting_id", meetingId)];
          }),
        );
      }
    }
    redirect(`${base(clubId)}?mote=${meetingId}&redigera=1`);
  }
  const kind: MeetingKind = isMeetingKind(kindRaw) ? kindRaw : "board";
  const { data } = await supabase.from("board_meetings").insert({ ...row, kind, club_id: clubId }).select("id").single();
  if (data) {
    // The board's last meeting before this one: its date goes into "Föregående
    // protokoll", and its "Nästa möte" learns this meeting's date if still blank.
    const boardKinds = ["board", "constituent"];
    const { data: earlier } = await supabase
      .from("board_meetings")
      .select("id, held_on")
      .eq("club_id", clubId)
      .in("kind", boardKinds.includes(kind) ? boardKinds : [kind])
      .lt("held_on", heldOn)
      .order("held_on", { ascending: false })
      .limit(1);
    const previous = earlier?.[0] ?? null;
    const copyFrom = id(form, "copy_from");
    let items: { position: number; title: string; notes: string | null; guide: string | null }[];
    if (kind === "other" && copyFrom) {
      // The points of an earlier meeting, without what was written under them.
      const { data: old } = await supabase
        .from("board_agenda_items")
        .select("position, title, guide, board_meetings!inner(club_id)")
        .eq("meeting_id", copyFrom)
        .eq("board_meetings.club_id", clubId)
        .order("position");
      items = (old ?? []).map((i) => ({ position: i.position as number, title: i.title as string, notes: null, guide: (i.guide as string | null) ?? null }));
    } else {
      const { data: team } = await supabase.from("teams").select("name").eq("club_id", clubId).order("created_at").limit(1).maybeSingle();
      items = templateAgenda(kind, {
        heldOn,
        chair: row.chair,
        secretary: row.secretary,
        adjusters: row.adjusters,
        previousOn: (previous?.held_on as string | undefined) ?? null,
        team: (team?.name as string | undefined) ?? null,
      });
    }
    if (items.length) await supabase.from("board_agenda_items").insert(items.map((i) => ({ ...i, meeting_id: data.id })));
    if (previous && boardKinds.includes(kind)) {
      const { data: next } = await supabase
        .from("board_agenda_items")
        .select("id, notes")
        .eq("meeting_id", previous.id)
        .eq("title", "Nästa möte")
        .maybeSingle();
      if (next && (!next.notes || String(next.notes).includes("[Datum]"))) {
        await supabase
          .from("board_agenda_items")
          .update({ notes: nextMeetingSentence(kind, heldOn, row.starts_at, row.place) })
          .eq("id", next.id)
          .eq("meeting_id", previous.id);
      }
    }
  }
  redirect(data ? `${base(clubId)}?mote=${data.id}` : base(clubId));
}

export async function deleteMeeting(clubId: string, meetingId: string) {
  const context = await board(clubId);
  if (!context) return;
  await context.supabase.from("board_meetings").delete().eq("id", meetingId).eq("club_id", clubId);
  redirect(base(clubId));
}

export async function saveFreeNotesForm(clubId: string, meetingId: string, form: FormData) {
  const context = await board(clubId);
  if (!context) return;
  const value = String(form.get("free_notes") ?? "").trim().slice(0, 20000) || null;
  await context.supabase.from("board_meetings").update({ free_notes: value }).eq("id", meetingId).eq("club_id", clubId);
  refresh();
}

export async function setMinutesDone(clubId: string, meetingId: string, done: boolean) {
  const context = await board(clubId);
  if (!context) return;
  await context.supabase.from("board_meetings").update({ minutes_done: done }).eq("id", meetingId).eq("club_id", clubId);
  refresh();
}

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------

export async function saveAgendaItem(clubId: string, form: FormData) {
  const context = await board(clubId);
  if (!context) return;
  const itemId = id(form, "id");
  const meetingId = id(form, "meeting_id");
  const title = text(form, "title", 120);
  if (!meetingId || !title) return;
  const row = { title, notes: text(form, "notes", 4000), board_only: form.get("board_only") === "on" };
  if (itemId) {
    await context.supabase.from("board_agenda_items").update(row).eq("id", itemId).eq("meeting_id", meetingId);
  } else {
    // New points go before "Övriga frågor" and "Nästa möte".
    const { data: items } = await context.supabase.from("board_agenda_items").select("position").eq("meeting_id", meetingId);
    const below = (items ?? []).map((i) => i.position as number).filter((p) => p < 90);
    await context.supabase
      .from("board_agenda_items")
      .insert({ ...row, meeting_id: meetingId, position: Math.min(89, (below.length ? Math.max(...below) : 0) + 1) });
  }
  redirect(`${base(clubId)}?mote=${meetingId}&redigera=1`);
}

export async function moveAgendaItem(clubId: string, meetingId: string, itemId: string, step: -1 | 1) {
  const context = await board(clubId);
  if (!context) return;
  const { data } = await context.supabase
    .from("board_agenda_items")
    .select("id, position")
    .eq("meeting_id", meetingId)
    .order("position")
    .order("created_at");
  const list = (data ?? []).map((i) => i.id as string);
  const at = list.indexOf(itemId);
  const to = at + step;
  if (at < 0 || to < 0 || to >= list.length) return;
  [list[at], list[to]] = [list[to], list[at]];
  await Promise.all(
    list.map((itemId, i) => context.supabase.from("board_agenda_items").update({ position: i + 1 }).eq("id", itemId).eq("meeting_id", meetingId)),
  );
  refresh();
}

export async function deleteAgendaItem(clubId: string, meetingId: string, itemId: string) {
  const context = await board(clubId);
  if (!context) return;
  await context.supabase.from("board_agenda_items").delete().eq("id", itemId).eq("meeting_id", meetingId);
  refresh();
}

// ---------------------------------------------------------------------------
// Decisions
// ---------------------------------------------------------------------------

export async function saveDecision(clubId: string, form: FormData) {
  const context = await board(clubId);
  if (!context) return;
  const decisionId = id(form, "id");
  const body = text(form, "text", 300);
  if (!body) return;
  const status = String(form.get("status") ?? "not_started");
  const link = String(form.get("linked_to") ?? "");
  const row = {
    text: body,
    owner_id: id(form, "owner_id"),
    due_on: date(form, "due_on"),
    linked_to: isDecisionLink(link) ? link : null,
    board_only: form.get("board_only") === "on",
    ...(isDecisionStatus(status) ? { status } : {}),
  };
  const meetingId = id(form, "meeting_id");
  if (decisionId) {
    await context.supabase.from("board_decisions").update(row).eq("id", decisionId).eq("club_id", clubId);
  } else {
    await context.supabase
      .from("board_decisions")
      .insert({ ...row, club_id: clubId, meeting_id: meetingId, agenda_item_id: meetingId ? id(form, "agenda_item_id") : null });
  }
  const back = String(form.get("back") ?? "");
  redirect(back.startsWith(base(clubId)) ? back : `${base(clubId)}/beslut`);
}

/** The board, or the person the decision is given to. */
export async function setDecisionStatus(clubId: string, decisionId: string, status: string) {
  const context = await loadClubContext(clubId);
  if (!context || !isDecisionStatus(status)) return;
  await context.supabase.rpc("set_board_decision_status", { p_decision_id: decisionId, p_status: status });
  refresh();
}

export async function deleteDecision(clubId: string, decisionId: string) {
  const context = await board(clubId);
  if (!context) return;
  await context.supabase.from("board_decisions").delete().eq("id", decisionId).eq("club_id", clubId);
  refresh();
}

// ---------------------------------------------------------------------------
// Årshjul
// ---------------------------------------------------------------------------

export async function saveCalendarItem(clubId: string, form: FormData) {
  const context = await board(clubId);
  if (!context) return;
  const itemId = id(form, "id");
  const title = text(form, "title", 80);
  const month = Number(form.get("month"));
  const dayRaw = String(form.get("day") ?? "").trim();
  const day = dayRaw ? Number(dayRaw) : null;
  if (!title || !Number.isInteger(month) || month < 1 || month > 12) return;
  if (day !== null && (!Number.isInteger(day) || day < 1 || day > 31)) return;
  const row = { title, month, day, kind: form.get("kind") === "finance" ? "finance" : "board", note: text(form, "note", 120) };
  if (itemId) await context.supabase.from("board_calendar_items").update(row).eq("id", itemId).eq("club_id", clubId);
  else await context.supabase.from("board_calendar_items").insert({ ...row, club_id: clubId });
  redirect(`${base(clubId)}/arshjul`);
}

export async function deleteCalendarItem(clubId: string, itemId: string) {
  const context = await board(clubId);
  if (!context) return;
  await context.supabase.from("board_calendar_items").delete().eq("id", itemId).eq("club_id", clubId);
  redirect(`${base(clubId)}/arshjul`);
}

export async function applyCalendarTemplate(clubId: string) {
  const context = await board(clubId);
  if (!context) return;
  const { current } = await loadBoardYear(clubId);
  const { count } = await context.supabase
    .from("board_calendar_items")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)
    .eq("year", current);
  if (count) return;
  await context.supabase.from("board_calendar_items").insert(CALENDAR_TEMPLATE.map((i) => ({ ...i, club_id: clubId })));
  refresh();
}

// ---------------------------------------------------------------------------
// Ekonomi
// ---------------------------------------------------------------------------

/**
 * Saves the whole year's budget at once: names and budget per row. The
 * outcome is not typed in here any more (TJ, 2026-12-25); it comes from the
 * entries. A figure typed in by hand before can only be removed.
 */
export async function saveBudget(clubId: string, year: number, form: FormData) {
  const context = await finance(clubId);
  if (!context || !Number.isInteger(year)) return;
  const { supabase } = context;
  const { data: existing } = await supabase.from("board_budget_lines").select("id").eq("club_id", clubId).eq("year", year);
  const ids = (existing ?? []).map((l) => l.id as string);

  await Promise.all(
    ids.map((lineId) => {
      if (form.get(`remove-${lineId}`) === "on") return supabase.from("board_budget_lines").delete().eq("id", lineId).eq("club_id", clubId);
      const name = text(form, `name-${lineId}`, 60);
      if (!name) return null;
      return supabase
        .from("board_budget_lines")
        .update({ name, budget: amount(form, `budget-${lineId}`) ?? 0, ...(form.get(`clear-actual-${lineId}`) === "on" ? { actual: null } : {}) })
        .eq("id", lineId)
        .eq("club_id", clubId);
    }),
  );

  // Empty rows at the bottom of each table add new lines.
  const added = (["income", "expense"] as const).flatMap((kind) =>
    [0, 1, 2].flatMap((n) => {
      const name = text(form, `new-${kind}-${n}-name`, 60);
      return name
        ? [
            {
              club_id: clubId,
              year,
              kind,
              name,
              budget: amount(form, `new-${kind}-${n}-budget`) ?? 0,
              position: 100 + n,
            },
          ]
        : [];
    }),
  );
  if (added.length) await supabase.from("board_budget_lines").insert(added);

  // The month only matters while some row still has a figure typed in by hand.
  const { count: manualLeft } = await supabase
    .from("board_budget_lines")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)
    .eq("year", year)
    .not("actual", "is", null);
  const through = manualLeft ? Number(form.get("actual_through")) : 0;
  await supabase
    .from("board_budget_years")
    .upsert(
      { club_id: clubId, year, actual_through: through >= 1 && through <= 12 ? through : null, updated_by: context.userId },
      { onConflict: "club_id,year" },
    );
  redirect(`/klubb/${clubId}/ekonomi?ar=${year}&vy=budget`);
}

/** Starts a year from last year's rows and budget, or from the usual rows of a club. */
export async function startBudgetYear(clubId: string, year: number) {
  const context = await finance(clubId);
  if (!context || !Number.isInteger(year)) return;
  if (await createBudgetYear(context.supabase, clubId, year, "same")) redirect(`/klubb/${clubId}/ekonomi?ar=${year}&redigera=1`);
}

/**
 * A year's budget rows: last year's rows and amounts ("same"), last year's
 * rows with no amounts ("rows"), the template, or the rows the board picked
 * with their new amounts (a carry list). Only names and budgets follow, never
 * an outcome. Nothing happens when the year already has rows. True when rows
 * were made.
 */
async function createBudgetYear(
  supabase: NonNullable<Awaited<ReturnType<typeof loadClubContext>>>["supabase"],
  clubId: string,
  year: number,
  start: BudgetStart | BudgetCarry,
): Promise<boolean> {
  const { count } = await supabase.from("board_budget_lines").select("id", { count: "exact", head: true }).eq("club_id", clubId).eq("year", year);
  if (count) return false;
  const { data: previous } =
    start === "template"
      ? { data: [] }
      : await supabase.from("board_budget_lines").select("id, kind, name, budget, position").eq("club_id", clubId).eq("year", year - 1).order("position");
  let rows;
  if (Array.isArray(start)) {
    const chosen = new Map(start.map((r) => [r.lineId, r.budget]));
    rows = (previous ?? [])
      .filter((l) => chosen.has(l.id as string))
      .map((l) => ({ club_id: clubId, year, kind: l.kind, name: l.name, budget: chosen.get(l.id as string) ?? 0, position: l.position }));
    if (!rows.length) return false;
  } else {
    rows = previous?.length
      ? previous.map((l) => ({ club_id: clubId, year, kind: l.kind, name: l.name, budget: start === "same" ? l.budget : 0, position: l.position }))
      : BUDGET_TEMPLATE.map((l, i) => ({ club_id: clubId, year, kind: l.kind, name: l.name, budget: 0, position: i + 1 }));
  }
  const { error } = await supabase.from("board_budget_lines").insert(rows);
  return !error;
}

/**
 * Ekonomi's own start of a new year: the rows the board picked from last year
 * with their new amounts, or the template. Returns a message when it fails.
 */
export async function startBudgetFrom(clubId: string, year: number, carry: BudgetCarry | "template"): Promise<string | null> {
  const context = await finance(clubId);
  if (!context || !Number.isInteger(year)) return "Bara styrelsen och ekonom kan lägga upp budgeten.";
  if (carry !== "template" && (!isBudgetCarry(carry) || carry.length === 0)) return "Välj minst en rad som ska följa med.";
  if (!(await createBudgetYear(context.supabase, clubId, year, carry))) return "Det gick inte att lägga upp budgeten. Försök igen.";
  refresh();
  return null;
}

// ---------------------------------------------------------------------------
// The board's year
// ---------------------------------------------------------------------------

/** Look at an earlier board year (an hour from the latest page), or back at the current one. */
export async function viewBoardYear(clubId: string, year: number | null, back: string) {
  const store = await cookies();
  if (year === null) store.delete(boardYearCookie(clubId));
  else if (Number.isInteger(year)) store.set(boardYearCookie(clubId), String(year), lookBackCookieOptions());
  redirect(back.startsWith(`/klubb/${clubId}/`) ? back : base(clubId));
}

export async function setBoardYearStart(clubId: string, form: FormData) {
  const context = await board(clubId);
  if (!context) return;
  const month = Number(form.get("month"));
  if (!Number.isInteger(month) || month < 1 || month > 12) return;
  await context.supabase.rpc("set_board_year_start", { p_club_id: clubId, p_month: month });
  refresh();
}

export type StartYearInput = {
  year: number;
  decisions: { id: string; action: DecisionChoice; dueOn: string | null }[];
  calendar: { title: string; month: number; day: number | null; kind: "board" | "finance"; note: string | null }[];
  meetings: string[];
  meetingTime: string | null;
  meetingPlace: string | null;
  goals: { id: string; teamId: string; text: string; outcome: GoalOutcome | null; next: GoalNext; rewrite: string | null }[];
  newGoals: { teamId: string; text: string }[];
  /** "none" when the year's budget is already started; a carry list when the board picked rows. */
  budget: BudgetStart | BudgetCarry | "none";
};

/**
 * The board's review of a new year (Starta styrelseåret): decisions and the
 * wheel in one go in the database, then meetings, goals and the budget.
 */
export async function startBoardYear(clubId: string, input: StartYearInput): Promise<{ ok: boolean; message?: string }> {
  const context = await board(clubId);
  if (!context) return { ok: false, message: "Bara styrelsen kan starta ett nytt år." };
  const { supabase } = context;
  const year = Number(input.year);
  if (!Number.isInteger(year)) return { ok: false, message: "Okänt år." };
  const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

  const decisions = (input.decisions ?? [])
    .filter((d) => isId(d.id) && ["carry", "done", "drop"].includes(d.action))
    .map((d) => ({ id: d.id, action: d.action, due_on: isDate(d.dueOn) ? d.dueOn : null }));
  const calendar = (input.calendar ?? [])
    .filter((i) => typeof i.title === "string" && i.title.trim() && Number.isInteger(i.month) && i.month >= 1 && i.month <= 12)
    .map((i) => ({
      title: i.title.trim().slice(0, 80),
      month: i.month,
      day: Number.isInteger(i.day) && i.day! >= 1 && i.day! <= 31 ? i.day : null,
      kind: i.kind === "finance" ? "finance" : "board",
      note: typeof i.note === "string" && i.note.trim() ? i.note.trim().slice(0, 120) : null,
    }));
  const { error } = await supabase.rpc("start_board_year", {
    p_club_id: clubId,
    p_year: year,
    p_decisions: decisions,
    p_calendar: calendar,
  });
  if (error) return { ok: false, message: "Det gick inte att starta året. Ladda om sidan och försök igen." };

  // Meetings: the board's ordinary agenda, at the time and place chosen.
  const { from, to } = boardYearRange(year, (await loadBoardYear(clubId)).startMonth);
  const days = [...new Set((input.meetings ?? []).filter(isDate))].filter((d) => d >= from && d <= to).sort();
  if (days.length) {
    const { data: existing } = await supabase.from("board_meetings").select("held_on").eq("club_id", clubId).gte("held_on", from).lte("held_on", to);
    const taken = new Set((existing ?? []).map((m) => m.held_on as string));
    const startsAt = typeof input.meetingTime === "string" && /^\d{2}:\d{2}$/.test(input.meetingTime) ? input.meetingTime : null;
    const place = typeof input.meetingPlace === "string" && input.meetingPlace.trim() ? input.meetingPlace.trim().slice(0, 80) : null;
    const { data: team } = await supabase.from("teams").select("name").eq("club_id", clubId).order("created_at").limit(1).maybeSingle();
    const fresh = days.filter((d) => !taken.has(d));
    let previousOn: string | null = null;
    for (const heldOn of fresh) {
      const { data: meeting } = await supabase
        .from("board_meetings")
        .insert({ club_id: clubId, kind: "board", title: MEETING_TYPES.board.label, held_on: heldOn, starts_at: startsAt, place })
        .select("id")
        .single();
      if (!meeting) continue;
      const items = templateAgenda("board", {
        heldOn,
        chair: null,
        secretary: null,
        adjusters: null,
        previousOn,
        team: (team?.name as string | undefined) ?? null,
      });
      if (items.length) await supabase.from("board_agenda_items").insert(items.map((i) => ({ ...i, meeting_id: meeting.id })));
      previousOn = heldOn;
    }
  }

  // Goals: how each went is kept for the year; then kept, rewritten or ended in Identitet.
  const { data: teams } = await supabase.from("teams").select("id").eq("club_id", clubId);
  const teamIds = new Set((teams ?? []).map((t) => t.id as string));
  for (const g of input.goals ?? []) {
    if (!isId(g.id) || !teamIds.has(g.teamId) || !isGoalNext(g.next)) continue;
    const { data: note } = await supabase.from("playing_idea_notes").select("body").eq("id", g.id).eq("team_id", g.teamId).eq("part", "goals").maybeSingle();
    if (!note) continue;
    await supabase.from("board_goal_reviews").insert({
      club_id: clubId,
      year: year - 1,
      team_id: g.teamId,
      text: String(note.body).slice(0, 500),
      outcome: isGoalOutcome(g.outcome) ? g.outcome : null,
      next: g.next,
    });
    const rewrite = typeof g.rewrite === "string" ? g.rewrite.trim().slice(0, 500) : "";
    if (g.next === "rewrite" && rewrite) await supabase.from("playing_idea_notes").update({ body: rewrite }).eq("id", g.id).eq("team_id", g.teamId);
    if (g.next === "end") await supabase.from("playing_idea_notes").delete().eq("id", g.id).eq("team_id", g.teamId);
  }
  for (const g of input.newGoals ?? []) {
    const body = typeof g.text === "string" ? g.text.trim().slice(0, 500) : "";
    if (body && teamIds.has(g.teamId)) await supabase.from("playing_idea_notes").insert({ team_id: g.teamId, part: "goals", body });
  }

  if (isBudgetStart(input.budget) || (isBudgetCarry(input.budget) && input.budget.length > 0))
    await createBudgetYear(supabase, clubId, year, input.budget);

  (await cookies()).delete(boardYearCookie(clubId));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Starta mötet: the minutes written during the meeting (moten/[id]/skriv).
// Called from the page as it is typed in, so these answer instead of redirecting.
// ---------------------------------------------------------------------------

const uuid = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

/** The meeting, when it is the club's and the caller is on the board. */
async function boardMeeting(clubId: string, meetingId: string) {
  const context = await board(clubId);
  if (!context || !uuid(meetingId)) return null;
  const { data } = await context.supabase.from("board_meetings").select("id, title").eq("id", meetingId).eq("club_id", clubId).maybeSingle();
  return data ? { ...context, meetingTitle: data.title as string } : null;
}

export async function saveLiveNotes(clubId: string, meetingId: string, itemId: string, notes: string): Promise<boolean> {
  return keepVisitedPages(async () => {
    const context = await boardMeeting(clubId, meetingId);
    if (!context || !uuid(itemId)) return false;
    const value = notes.trim() ? notes.slice(0, 4000) : null;
    const { error } = await context.supabase.from("board_agenda_items").update({ notes: value }).eq("id", itemId).eq("meeting_id", meetingId);
    return !error;
  });
}

export async function saveFreeNotes(clubId: string, meetingId: string, notes: string): Promise<boolean> {
  return keepVisitedPages(async () => {
    const context = await boardMeeting(clubId, meetingId);
    if (!context) return false;
    const value = notes.trim() ? notes.slice(0, 20000) : null;
    const { error } = await context.supabase.from("board_meetings").update({ free_notes: value }).eq("id", meetingId).eq("club_id", clubId);
    return !error;
  });
}

export async function setMinutesMode(clubId: string, meetingId: string, mode: "points" | "free"): Promise<boolean> {
  return keepVisitedPages(async () => {
    const context = await boardMeeting(clubId, meetingId);
    if (!context || (mode !== "points" && mode !== "free")) return false;
    const { error } = await context.supabase.from("board_meetings").update({ minutes_mode: mode }).eq("id", meetingId).eq("club_id", clubId);
    return !error;
  });
}

/** A point of the board's own, added before "Övriga frågor" and the closing points. */
export async function addLivePoint(clubId: string, meetingId: string, title: string) {
  return keepVisitedPages(async () => {
    const context = await boardMeeting(clubId, meetingId);
    const name = title.trim().slice(0, 120);
    if (!context || !name) return null;
    const { data: items } = await context.supabase.from("board_agenda_items").select("position").eq("meeting_id", meetingId);
    const below = (items ?? []).map((i) => i.position as number).filter((p) => p < 90);
    const { data } = await context.supabase
      .from("board_agenda_items")
      .insert({ meeting_id: meetingId, title: name, position: Math.min(89, (below.length ? Math.max(...below) : 0) + 1) })
      .select("id")
      .single();
    if (!data) return null;
    // The whole agenda back, in order, so the page shows the point where it landed.
    const { data: all } = await context.supabase.from("board_agenda_items").select("id, title").eq("meeting_id", meetingId).order("position").order("created_at");
    return { id: data.id as string, order: (all ?? []).map((i) => ({ id: i.id as string, title: i.title as string })) };
  });
}

/** A decision taken at the meeting goes straight into Beslut, tied to the meeting and its point. */
export async function addLiveDecision(
  clubId: string,
  meetingId: string,
  input: { itemId: string | null; text: string; ownerId: string | null; dueOn: string | null; boardOnly: boolean },
) {
  return keepVisitedPages(async () => {
    const context = await boardMeeting(clubId, meetingId);
    const text = input.text.trim().slice(0, 300);
    if (!context || !text) return null;
    const { data } = await context.supabase
      .from("board_decisions")
      .insert({
        club_id: clubId,
        meeting_id: meetingId,
        agenda_item_id: uuid(input.itemId),
        text,
        owner_id: uuid(input.ownerId),
        due_on: input.dueOn && /^\d{4}-\d{2}-\d{2}$/.test(input.dueOn) ? input.dueOn : null,
        board_only: input.boardOnly,
      })
      .select("id")
      .single();
    return data ? { id: data.id as string } : null;
  });
}

export async function removeLiveDecision(clubId: string, meetingId: string, decisionId: string): Promise<boolean> {
  return keepVisitedPages(async () => {
    const context = await boardMeeting(clubId, meetingId);
    if (!context || !uuid(decisionId)) return false;
    const { error } = await context.supabase.from("board_decisions").delete().eq("id", decisionId).eq("meeting_id", meetingId).eq("club_id", clubId);
    return !error;
  });
}

export type PolishResult =
  | { ok: true; points: { id: string; notes: string }[]; decisions: { pointId: string | null; text: string }[] }
  | { ok: false; message: string };

/** Asks Claude for cleaned-up minutes. Nothing is saved here; the board reads it first. */
export async function polishLiveMinutes(clubId: string, meetingId: string): Promise<PolishResult> {
  return keepVisitedPages(async () => {
    const context = await boardMeeting(clubId, meetingId);
    if (!context) return { ok: false, message: "Bara styrelsen kan skriva protokollet." };
    const { supabase } = context;
    const [{ data: items }, { data: meeting }, { data: decisions }] = await Promise.all([
      supabase.from("board_agenda_items").select("id, title, notes").eq("meeting_id", meetingId).order("position").order("created_at"),
      supabase.from("board_meetings").select("minutes_mode, free_notes").eq("id", meetingId).single(),
      supabase.from("board_decisions").select("text").eq("meeting_id", meetingId),
    ]);
    const { polishMinutes, PolishNotConfiguredError } = await import("@/lib/board/polish");
    try {
      const result = await polishMinutes({
        meetingTitle: context.meetingTitle,
        points: (items ?? []).map((i) => ({ id: i.id as string, title: i.title as string, notes: (i.notes as string | null) ?? null })),
        freeText: meeting?.minutes_mode === "free" ? ((meeting.free_notes as string | null) ?? null) : null,
        decisions: (decisions ?? []).map((d) => d.text as string),
      });
      return { ok: true, points: result.points, decisions: result.decisions.map((d) => ({ pointId: d.point_id, text: d.text })) };
    } catch (error) {
      if (error instanceof PolishNotConfiguredError) return { ok: false, message: "Finskrivningen är inte påslagen på den här sidan ännu. Du kan skriva om texten själv nedan." };
      console.error("polishLiveMinutes", error);
      return { ok: false, message: "Det gick inte att finskriva just nu. Försök igen om en stund, eller skriv om texten själv nedan." };
    }
  });
}

/** Saves the reviewed minutes: every point's notes, the free text, and whether the minutes are done. */
export async function saveReviewedMinutes(clubId: string, meetingId: string, form: FormData) {
  const context = await boardMeeting(clubId, meetingId);
  if (!context) return;
  const { supabase } = context;
  const { data: items } = await supabase.from("board_agenda_items").select("id, notes").eq("meeting_id", meetingId);
  await Promise.all(
    (items ?? []).flatMap((i) => {
      if (!form.has(`notes_${i.id}`)) return [];
      const next = String(form.get(`notes_${i.id}`) ?? "").trim().slice(0, 4000) || null;
      return next === ((i.notes as string | null) ?? null) ? [] : [supabase.from("board_agenda_items").update({ notes: next }).eq("id", i.id).eq("meeting_id", meetingId)];
    }),
  );
  const update: Record<string, unknown> = { minutes_done: form.get("minutes_done") === "on" };
  if (form.has("free_notes")) update.free_notes = String(form.get("free_notes") ?? "").trim().slice(0, 20000) || null;
  if (form.get("minutes_mode") === "points" || form.get("minutes_mode") === "free") update.minutes_mode = form.get("minutes_mode");
  await supabase.from("board_meetings").update(update).eq("id", meetingId).eq("club_id", clubId);
  // Decisions the finskrivning found, ticked by the board.
  const found = form.getAll("new_decision").map(String).flatMap((raw) => {
    const [pointId, ...rest] = raw.split("|");
    const text = rest.join("|").trim().slice(0, 300);
    return text ? [{ pointId: uuid(pointId), text }] : [];
  });
  if (found.length) {
    const known = new Set((items ?? []).map((i) => i.id as string));
    await supabase.from("board_decisions").insert(
      found.map((d) => ({ club_id: clubId, meeting_id: meetingId, agenda_item_id: d.pointId && known.has(d.pointId) ? d.pointId : null, text: d.text })),
    );
  }
  redirect(`${base(clubId)}?mote=${meetingId}&sparat=1`);
}
