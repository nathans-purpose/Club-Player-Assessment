"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { loadClubContext } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
import { isMeetingKind, MEETING_TYPES, type MeetingKind, nextMeetingSentence, refillPeople, templateAgenda } from "@/lib/board/templates";
import { BUDGET_TEMPLATE, CALENDAR_TEMPLATE, isDecisionLink, isDecisionStatus } from "@/lib/board/model";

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
    redirect(`${base(clubId)}?mote=${meetingId}`);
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
  redirect(`${base(clubId)}?mote=${meetingId}`);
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
  const { count } = await context.supabase.from("board_calendar_items").select("id", { count: "exact", head: true }).eq("club_id", clubId);
  if (count) return;
  await context.supabase.from("board_calendar_items").insert(CALENDAR_TEMPLATE.map((i) => ({ ...i, club_id: clubId })));
  refresh();
}

// ---------------------------------------------------------------------------
// Ekonomi
// ---------------------------------------------------------------------------

/** Saves the whole year's table at once: names, budget and actual per row, and how far the actual runs. */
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
        .update({ name, budget: amount(form, `budget-${lineId}`) ?? 0, actual: amount(form, `actual-${lineId}`) })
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
              actual: amount(form, `new-${kind}-${n}-actual`),
              position: 100 + n,
            },
          ]
        : [];
    }),
  );
  if (added.length) await supabase.from("board_budget_lines").insert(added);

  const through = Number(form.get("actual_through"));
  await supabase
    .from("board_budget_years")
    .upsert(
      { club_id: clubId, year, actual_through: through >= 1 && through <= 12 ? through : null, updated_by: context.userId },
      { onConflict: "club_id,year" },
    );
  redirect(`/klubb/${clubId}/ekonomi?ar=${year}`);
}

/** Starts a year from last year's rows and budget, or from the usual rows of a club. */
export async function startBudgetYear(clubId: string, year: number) {
  const context = await finance(clubId);
  if (!context || !Number.isInteger(year)) return;
  const { supabase } = context;
  const { count } = await supabase.from("board_budget_lines").select("id", { count: "exact", head: true }).eq("club_id", clubId).eq("year", year);
  if (count) return;
  const { data: previous } = await supabase
    .from("board_budget_lines")
    .select("kind, name, budget, position")
    .eq("club_id", clubId)
    .eq("year", year - 1)
    .order("position");
  const rows = previous?.length
    ? previous.map((l) => ({ club_id: clubId, year, kind: l.kind, name: l.name, budget: l.budget, position: l.position }))
    : BUDGET_TEMPLATE.map((l, i) => ({ club_id: clubId, year, kind: l.kind, name: l.name, budget: 0, position: i + 1 }));
  await supabase.from("board_budget_lines").insert(rows);
  redirect(`/klubb/${clubId}/ekonomi?ar=${year}&redigera=1`);
}
