"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { dayTitle, monthTitle, shiftMonth } from "@/lib/calendar/month";
import {
  AUDIENCE_LABELS,
  ENTRY_KIND_LABELS,
  EVENT_COLORS,
  MATCH_KIND_LABELS,
  WEEKDAY_SHORT,
  type CalendarDay,
  type CalendarEdit,
  type CalendarEvent,
  type CalendarEventKind,
  type EntryAudience,
  type EntryKind,
  type MatchKind,
} from "@/lib/home/calendar";
import { saveMeeting } from "../styrelse/actions";
import {
  deleteCalendarEntry,
  deleteCalendarMatch,
  moveBoardDecision,
  moveBoardMeeting,
  saveCalendarEntry,
  saveCalendarMatch,
  type CalendarResult,
} from "./actions";

/** What the member may add and change here; the actions and the database check again. */
export type CalendarRights = {
  /** League, cup and training matches (coaches, analysts, admins). */
  matches: boolean;
  /** Training (coaches, fitness coaches, admins). */
  training: boolean;
  /** Board meetings, decisions, the board's own entries. */
  board: boolean;
  /** Entries shared with the team's leaders. */
  team: boolean;
};

type Week = { number: number; days: CalendarDay[] };

type AddWhat = "match" | "friendly" | "training" | "meeting" | "reminder" | "note";

type Open =
  | { mode: "day"; date: string }
  | { mode: "event"; date: string; event: CalendarEvent; editing: boolean }
  | { mode: "add"; date: string; what: AddWhat };

const LEGEND: { kind: CalendarEventKind; label: string }[] = [
  { kind: "match", label: "Match" },
  { kind: "training", label: "Träning" },
  { kind: "meeting", label: "Möte" },
  { kind: "board", label: "Styrelsen" },
  { kind: "season", label: "Säsongen" },
  { kind: "own", label: "Påminnelse och anteckning" },
];

const navButton =
  "grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-lg hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
const quiet =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
const primary =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const field = "min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const label = "flex min-w-0 flex-col gap-1 text-xs font-medium text-muted";

/** A month: weeks from Monday, the 1st always in the top row. */
export function MonthView({
  clubId,
  clubName,
  month,
  today,
  openDay,
  weeks,
  rights,
  kinds,
}: {
  clubId: string;
  clubName: string;
  month: string;
  today: string;
  openDay: string | null;
  weeks: Week[];
  rights: CalendarRights;
  /** The colours the member's role can meet, for the legend. */
  kinds: CalendarEventKind[];
}) {
  // Coming from a day on Hem, that day opens. The page gives each address its own key, so this starts afresh.
  const [open, setOpen] = useState<Open | null>(openDay ? { mode: "day", date: openDay } : null);
  const base = `/klubb/${clubId}/kalender`;
  const thisMonth = today.slice(0, 7);

  return (
    <>
      <div className="flex items-center gap-x-3 gap-y-2 sm:flex-wrap">
        <h1 className="sr-only">Kalender</h1>
        <div className="flex min-w-0 items-center gap-1.5">
          <Link href={`${base}?manad=${shiftMonth(month, -1)}`} className={navButton} aria-label="Föregående månad" scroll={false}>
            ‹
          </Link>
          <p className="text-center text-base font-semibold whitespace-nowrap first-letter:uppercase sm:min-w-[9.5rem] sm:text-xl" aria-live="polite" data-testid="calendar-month">
            <span className="max-sm:hidden">{monthTitle(month)}</span>
            <span className="sm:hidden">{monthTitle(month).slice(0, 3)} {month.slice(0, 4)}</span>
          </p>
          <Link href={`${base}?manad=${shiftMonth(month, 1)}`} className={navButton} aria-label="Nästa månad" scroll={false}>
            ›
          </Link>
          {month !== thisMonth && (
            <Link href={base} className={`${quiet} ml-1`} scroll={false}>
              Idag
            </Link>
          )}
        </div>
        <ul className="hidden flex-1 flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs text-muted md:flex" aria-label="Färgerna">
          {LEGEND.filter((l) => kinds.includes(l.kind)).map((l) => (
            <li key={l.kind} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: EVENT_COLORS[l.kind] }} aria-hidden />
              {l.label}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={`${primary} ml-auto max-sm:fixed max-sm:right-4 max-sm:bottom-[calc(1rem+env(safe-area-inset-bottom))] max-sm:z-30 max-sm:size-14 max-sm:px-0 max-sm:shadow-lg md:ml-0`}
          aria-label="Lägg till"
          onClick={() => setOpen({ mode: "day", date: month === thisMonth ? today : `${month}-01` })}
        >
          <span aria-hidden className="text-xl leading-none sm:mr-1 sm:text-base">+</span>
          <span className="max-sm:sr-only">Lägg till</span>
        </button>
      </div>

      <div
        className="calendar-grid card grid min-h-0 grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] gap-1 overflow-hidden rounded-2xl p-1 sm:grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] lg:flex-1"
        style={{ gridTemplateRows: `auto repeat(${weeks.length}, minmax(0, 1fr))` }}
        role="grid"
        aria-label={`Kalender för ${monthTitle(month)}`}
        data-testid="calendar-grid"
      >
        <div role="row" className="contents">
          <span role="columnheader" className="py-1 text-center text-[11px] text-muted">
            <span aria-hidden>v.</span>
            <span className="sr-only">Vecka</span>
          </span>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <span key={d} role="columnheader" className={`py-1 text-center text-xs font-semibold ${d >= 6 ? "text-danger" : "text-muted"}`}>
              {WEEKDAY_SHORT[d]}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div role="row" key={week.number} className="contents">
            <span role="rowheader" className="grid place-items-center text-[11px] text-muted num">
              {week.number}
            </span>
            {week.days.map((day) => (
              <DayCell
                key={day.date}
                day={day}
                inMonth={day.date.slice(0, 7) === month}
                max={weeks.length > 5 ? 3 : 4}
                onDay={() => setOpen({ mode: "day", date: day.date })}
                onEvent={(event) => setOpen({ mode: "event", date: day.date, event, editing: false })}
              />
            ))}
          </div>
        ))}
      </div>

      <CalendarDialog
        clubId={clubId}
        clubName={clubName}
        open={open}
        days={weeks.flatMap((w) => w.days)}
        rights={rights}
        onChange={setOpen}
      />
    </>
  );
}

function DayCell({
  day,
  inMonth,
  max,
  onDay,
  onEvent,
}: {
  day: CalendarDay;
  inMonth: boolean;
  max: number;
  onDay: () => void;
  onEvent: (e: CalendarEvent) => void;
}) {
  const n = Number(day.date.slice(8, 10));
  const shown = day.events.slice(0, max);
  const extra = day.events.length - shown.length;
  return (
    <div
      role="gridcell"
      aria-current={day.isToday ? "date" : undefined}
      className={`calendar-day group relative flex min-h-[5.5rem] min-w-0 flex-col gap-0.5 overflow-hidden rounded-xl p-1 sm:min-h-[5.5rem] lg:min-h-0 ${
        inMonth ? "bg-surface" : "bg-surface-muted/60"
      } ${day.isToday ? "ring-2 ring-primary ring-inset" : ""}`}
      data-date={day.date}
    >
      {/* The whole day is one button; the entries sit on top of it and open themselves. */}
      <button
        type="button"
        onClick={onDay}
        className="absolute inset-0 rounded-xl hover:bg-surface-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-ink"
        aria-label={`${dayTitle(day.date)}${day.events.length ? `, ${day.events.length} ${day.events.length === 1 ? "händelse" : "händelser"}` : ""}. Visa eller lägg till.`}
      />
      <span
        className={`pointer-events-none relative flex items-center justify-between px-0.5 text-xs leading-none ${
          day.isToday ? "font-bold text-primary-ink" : inMonth ? "font-semibold text-foreground" : "text-muted"
        }`}
      >
        <span className={`num ${day.isToday ? "grid size-6 place-items-center rounded-full bg-primary text-on-primary" : ""}`}>{n}</span>
        <span className="text-base leading-none text-muted opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden" aria-hidden>
          +
        </span>
      </span>
      {/* Phone: coloured dots, the day opens for the rest. */}
      <span className="pointer-events-none relative flex flex-wrap gap-0.5 px-0.5 sm:hidden" aria-hidden>
        {day.events.slice(0, 4).map((e) => (
          <span key={e.key} className="size-1.5 rounded-full" style={{ background: EVENT_COLORS[e.kind], opacity: e.planned ? 0.5 : 1 }} />
        ))}
      </span>
      <ul className="relative flex min-h-0 flex-col gap-0.5 max-sm:hidden">
        {shown.map((event) => (
          <li key={event.key} className="min-w-0">
            <button
              type="button"
              onClick={() => onEvent(event)}
              className={`peek block w-full truncate rounded-md border-l-[3px] px-1 py-0.5 text-left text-[11px] leading-tight font-medium ${
                event.planned ? "border border-dashed border-border" : ""
              } ${event.cancelled ? "line-through opacity-70" : ""}`}
              style={{
                borderLeftColor: EVENT_COLORS[event.kind],
                background: event.planned ? "transparent" : `color-mix(in srgb, ${EVENT_COLORS[event.kind]} 14%, transparent)`,
              }}
              title={event.detail}
              aria-label={event.detail}
            >
              {event.time && <span className="num mr-1 text-muted">{event.time}</span>}
              {event.title}
            </button>
          </li>
        ))}
        {extra > 0 && (
          <li>
            <button type="button" onClick={onDay} className="px-1 text-[11px] text-muted hover:underline">
              +{extra} till
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The box that opens: a day (what is there, what can be added), an entry
// (what it is, change it) or a form to add something.
// ---------------------------------------------------------------------------

function CalendarDialog({
  clubId,
  clubName,
  open,
  days,
  rights,
  onChange,
}: {
  clubId: string;
  clubName: string;
  open: Open | null;
  days: CalendarDay[];
  rights: CalendarRights;
  onChange: (o: Open | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // A modal dialog left open would lock the next page: Next keeps the page it
  // leaves in the document, hidden, and runs this cleanup when it does.
  useEffect(() => {
    const d = ref.current;
    return () => d?.close();
  }, []);

  const day = open ? days.find((d) => d.date === open.date) : undefined;
  const close = () => onChange(null);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      className="sheet-in mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-border bg-surface p-0 text-left text-foreground shadow-xl backdrop:bg-black/40 sm:m-auto sm:w-[34rem] sm:max-w-[calc(100vw-2rem)] sm:rounded-3xl"
      data-testid="calendar-dialog"
    >
      {open && (
        <div className="flex flex-col gap-4 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-muted first-letter:uppercase">{dayTitle(open.date)}</p>
              <h2 id={titleId} className="text-xl font-semibold">
                {open.mode === "day"
                  ? "Den här dagen"
                  : open.mode === "event"
                    ? eventHeading(open.event, clubName)
                    : ADD_TITLES[open.what]}
              </h2>
            </div>
            <button type="button" onClick={close} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-surface-muted" aria-label="Stäng">
              ✕
            </button>
          </div>
          {open.mode === "day" && (
            <DayPanel
              day={day}
              rights={rights}
              onEvent={(event) => onChange({ mode: "event", date: open.date, event, editing: false })}
              onAdd={(what) => onChange({ mode: "add", date: open.date, what })}
            />
          )}
          {open.mode === "event" && (
            <EventPanel
              clubId={clubId}
              event={open.event}
              editing={open.editing}
              rights={rights}
              onEdit={() => onChange({ ...open, editing: true })}
              onBack={() => onChange({ mode: "day", date: open.date })}
              onDone={close}
            />
          )}
          {open.mode === "add" && (
            <AddForm clubId={clubId} date={open.date} what={open.what} rights={rights} onBack={() => onChange({ mode: "day", date: open.date })} onDone={close} />
          )}
        </div>
      )}
    </dialog>
  );
}

const ADD_TITLES: Record<AddWhat, string> = {
  match: "Ny match",
  friendly: "Ny träningsmatch",
  training: "Ny träning",
  meeting: "Nytt styrelsemöte",
  reminder: "Ny påminnelse",
  note: "Ny anteckning",
};

function eventHeading(event: CalendarEvent, clubName: string): string {
  const e = event.edit;
  if (e?.type === "match") {
    const [home, away] = e.venue === "away" ? [e.opponent, clubName] : [clubName, e.opponent];
    return `${home} – ${away}`;
  }
  return event.title;
}

function DayPanel({
  day,
  rights,
  onEvent,
  onAdd,
}: {
  day: CalendarDay | undefined;
  rights: CalendarRights;
  onEvent: (e: CalendarEvent) => void;
  onAdd: (what: AddWhat) => void;
}) {
  const events = day?.events ?? [];
  const choices: { what: AddWhat; label: string; hint: string; kind: CalendarEventKind }[] = [
    ...(rights.matches
      ? [
          { what: "match" as const, label: "Match", hint: "Serie- eller cupmatch", kind: "match" as const },
          { what: "friendly" as const, label: "Träningsmatch", hint: "Mot valfritt lag", kind: "match" as const },
        ]
      : []),
    ...(rights.training ? [{ what: "training" as const, label: "Träning", hint: "Ett extra pass", kind: "training" as const }] : []),
    ...(rights.board ? [{ what: "meeting" as const, label: "Styrelsemöte", hint: "Med dagordning", kind: "meeting" as const }] : []),
    { what: "reminder", label: "Påminnelse", hint: "Något att komma ihåg", kind: "own" },
    { what: "note", label: "Anteckning", hint: "En rad om dagen", kind: "own" },
  ];
  return (
    <>
      {events.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label="Det som händer">
          {events.map((event) => (
            <li key={event.key}>
              <button
                type="button"
                onClick={() => onEvent(event)}
                className={`peek flex min-h-11 w-full items-center gap-2 rounded-xl border-l-4 px-3 py-2 text-left ${event.planned ? "border border-dashed border-border" : ""}`}
                style={{
                  borderLeftColor: EVENT_COLORS[event.kind],
                  background: event.planned ? "transparent" : `color-mix(in srgb, ${EVENT_COLORS[event.kind]} 12%, transparent)`,
                }}
              >
                {event.time && <span className="num text-sm text-muted">{event.time}</span>}
                <span className={`min-w-0 flex-1 truncate font-medium ${event.cancelled ? "line-through" : ""}`}>{event.title}</span>
                {event.place && <span className="hidden truncate text-sm text-muted sm:inline">{event.place}</span>}
                <span className="text-muted" aria-hidden>
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Inget inplanerat.</p>
      )}
      <div>
        <h3 className="mb-2 text-sm font-semibold">Lägg till</h3>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {choices.map((c) => (
            <li key={c.what}>
              <button
                type="button"
                onClick={() => onAdd(c.what)}
                className="flex min-h-14 w-full flex-col items-start justify-center gap-0.5 rounded-xl border border-border px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <span className="size-2.5 rounded-full" style={{ background: EVENT_COLORS[c.kind] }} aria-hidden />
                  {c.label}
                </span>
                <span className="text-xs text-muted">{c.hint}</span>
              </button>
            </li>
          ))}
        </ul>
        {rights.matches && <p className="mt-2 text-xs text-muted">Har en seriematch flyttats? Tryck på matchen och byt dag.</p>}
      </div>
    </>
  );
}

/** Who may change an entry, from the member's rights. */
function canEdit(edit: CalendarEdit | undefined, rights: CalendarRights): boolean {
  if (!edit) return false;
  switch (edit.type) {
    case "match":
      return rights.matches;
    case "planned":
      return rights.training;
    case "meeting":
    case "decision":
      return rights.board;
    case "entry":
      if (edit.entryKind === "training") return rights.training;
      return edit.audience === "me" ? edit.mine : edit.audience === "team" ? rights.team : rights.board;
  }
}

function EventPanel({
  clubId,
  event,
  editing,
  rights,
  onEdit,
  onBack,
  onDone,
}: {
  clubId: string;
  event: CalendarEvent;
  editing: boolean;
  rights: CalendarRights;
  onEdit: () => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const edit = event.edit;
  const editable = canEdit(edit, rights);
  if (editing && edit && editable) {
    return <EditForm clubId={clubId} edit={edit} rights={rights} onBack={onBack} onDone={onDone} />;
  }
  const facts: [string, ReactNode][] = [];
  if (edit?.type === "match") {
    facts.push(["Typ", MATCH_KIND_LABELS[edit.matchKind]]);
    if (edit.venue) facts.push(["Var", edit.venue === "home" ? "Hemma" : "Borta"]);
    if (edit.movedFrom) facts.push(["Flyttad från", dayTitle(edit.movedFrom)]);
  }
  if (edit?.type === "entry") {
    facts.push(["Typ", ENTRY_KIND_LABELS[edit.entryKind]]);
    if (edit.endTime) facts.push(["Tid", `${edit.time ?? ""}–${edit.endTime}`]);
    if (edit.entryKind !== "training") facts.push(["Syns för", AUDIENCE_LABELS[edit.audience]]);
    if (edit.plannedOn && edit.plannedOn !== edit.date) facts.push(["Flyttad från", dayTitle(edit.plannedOn)]);
  }
  if (event.time && !(edit?.type === "entry" && edit.endTime)) facts.push(["Tid", event.time]);
  if (event.place) facts.push(["Plats", event.place]);
  const note = edit?.type === "match" || edit?.type === "entry" ? edit.note : null;
  if (edit?.type === "planned") facts.push(["Från", `Träningsschemat${edit.period ? ` (${edit.period.toLowerCase()})` : ""}`]);
  return (
    <>
      {facts.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="min-w-0 break-words first-letter:uppercase">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {note && <p className="rounded-xl bg-surface-muted p-3 text-sm whitespace-pre-line">{note}</p>}
      {!edit && <p className="text-sm text-muted">{event.detail}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {editable && (
          <button type="button" className={primary} onClick={onEdit}>
            {edit?.type === "planned" ? "Ändra eller ställ in" : "Ändra"}
          </button>
        )}
        {event.path && (
          <Link href={`/klubb/${clubId}/${event.path}`} className={quiet}>
            Öppna sidan
          </Link>
        )}
        <button type="button" className={`${quiet} ml-auto`} onClick={onBack}>
          Tillbaka
        </button>
      </div>
      {!editable && edit && <p className="text-xs text-muted">Din roll kan se det här men inte ändra det.</p>}
    </>
  );
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

function useSave(onDone: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<CalendarResult>) => {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
      onDone();
    });
  };
  return { pending, error, run };
}

function Buttons({ pending, error, onBack, onDelete }: { pending: boolean; error: string | null; onBack: () => void; onDelete?: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={primary} disabled={pending}>
          {pending ? "Sparar …" : "Spara"}
        </button>
        <button type="button" className={quiet} onClick={onBack}>
          Avbryt
        </button>
        {onDelete && (
          <button
            type="button"
            className={`${quiet} ml-auto ${sure ? "border-danger text-danger" : ""}`}
            onClick={() => (sure ? onDelete() : setSure(true))}
            disabled={pending}
          >
            {sure ? "Ja, ta bort" : "Ta bort"}
          </button>
        )}
      </div>
    </>
  );
}

const clean = (v: string) => (v.trim() === "" ? null : v.trim());

function MatchFields({
  initial,
  onSubmit,
  pending,
  error,
  onBack,
  onDelete,
}: {
  initial: { matchKind: MatchKind; opponent: string; venue: "home" | "away" | null; date: string; time: string | null; place: string | null; note: string | null };
  onSubmit: (v: typeof initial) => void;
  pending: boolean;
  error: string | null;
  onBack: () => void;
  onDelete?: () => void;
}) {
  const [v, setV] = useState(initial);
  const set = <K extends keyof typeof initial>(k: K, value: (typeof initial)[K]) => setV((old) => ({ ...old, [k]: value }));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(v);
      }}
    >
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Typ av match</legend>
        {(["league", "cup", "friendly"] as const).map((k) => (
          <label key={k} className={`${quiet} cursor-pointer has-checked:border-primary has-checked:bg-primary/10`}>
            <input type="radio" name="kind" className="sr-only" checked={v.matchKind === k} onChange={() => set("matchKind", k)} />
            {MATCH_KIND_LABELS[k]}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label className={label}>
          Motståndare
          <input className={field} value={v.opponent} onChange={(e) => set("opponent", e.target.value)} maxLength={80} required autoFocus />
        </label>
        <fieldset className={label}>
          <legend className="mb-1">Var</legend>
          <div className="flex gap-1">
            {(["home", "away"] as const).map((k) => (
              <label key={k} className={`${quiet} cursor-pointer px-3 has-checked:border-primary has-checked:bg-primary/10`}>
                <input type="radio" name="venue" className="sr-only" checked={v.venue === k} onChange={() => set("venue", k)} />
                {k === "home" ? "Hemma" : "Borta"}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          Dag
          <input type="date" className={field} value={v.date} onChange={(e) => set("date", e.target.value)} required />
        </label>
        <label className={label}>
          Avspark
          <input type="time" className={field} value={v.time ?? ""} onChange={(e) => set("time", e.target.value || null)} />
        </label>
      </div>
      <label className={label}>
        Plats
        <input className={field} value={v.place ?? ""} onChange={(e) => set("place", e.target.value)} maxLength={80} placeholder="T.ex. Skytteholms IP" />
      </label>
      <label className={label}>
        Anteckning
        <textarea className={`${field} min-h-20 py-2`} value={v.note ?? ""} onChange={(e) => set("note", e.target.value)} maxLength={300} />
      </label>
      <Buttons pending={pending} error={error} onBack={onBack} onDelete={onDelete} />
    </form>
  );
}

function EntryFields({
  initial,
  rights,
  withTitle,
  withCancel,
  onSubmit,
  pending,
  error,
  onBack,
  onDelete,
}: {
  initial: {
    kind: EntryKind;
    title: string;
    date: string;
    time: string | null;
    endTime: string | null;
    place: string | null;
    note: string | null;
    audience: EntryAudience;
    cancelled: boolean;
  };
  rights: CalendarRights;
  withTitle: boolean;
  withCancel: boolean;
  onSubmit: (v: typeof initial) => void;
  pending: boolean;
  error: string | null;
  onBack: () => void;
  onDelete?: () => void;
}) {
  const [v, setV] = useState(initial);
  const set = <K extends keyof typeof initial>(k: K, value: (typeof initial)[K]) => setV((old) => ({ ...old, [k]: value }));
  const training = v.kind === "training";
  const audiences: EntryAudience[] = ["me", ...(rights.team ? (["team"] as const) : []), ...(rights.board ? (["board"] as const) : [])];
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(v);
      }}
    >
      {withCancel && (
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm font-medium">
          <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={v.cancelled} onChange={(e) => set("cancelled", e.target.checked)} />
          Ställ in träningen
        </label>
      )}
      {!v.cancelled && (
        <>
          {withTitle && (
            <label className={label}>
              {v.kind === "note" ? "Anteckning" : "Vad"}
              <input className={field} value={v.title} onChange={(e) => set("title", e.target.value)} maxLength={80} required autoFocus />
            </label>
          )}
          <div className={`grid gap-3 ${training ? "grid-cols-3" : "grid-cols-2"}`}>
            <label className={label}>
              Dag
              <input type="date" className={field} value={v.date} onChange={(e) => set("date", e.target.value)} required />
            </label>
            <label className={label}>
              {training ? "Från" : "Tid"}
              <input type="time" className={field} value={v.time ?? ""} onChange={(e) => set("time", e.target.value || null)} />
            </label>
            {training && (
              <label className={label}>
                Till
                <input type="time" className={field} value={v.endTime ?? ""} onChange={(e) => set("endTime", e.target.value || null)} />
              </label>
            )}
          </div>
          {training && (
            <label className={label}>
              Plats
              <input className={field} value={v.place ?? ""} onChange={(e) => set("place", e.target.value)} maxLength={80} placeholder="T.ex. Konstgräset" />
            </label>
          )}
          <label className={label}>
            {v.kind === "note" ? "Mer text" : "Anteckning"}
            <textarea className={`${field} min-h-20 py-2`} value={v.note ?? ""} onChange={(e) => set("note", e.target.value)} maxLength={1000} />
          </label>
          {!training && audiences.length > 1 && (
            <fieldset className="flex flex-wrap items-center gap-2 text-sm">
              <legend className="mb-1 text-xs font-medium text-muted">Syns för</legend>
              {audiences.map((a) => (
                <label key={a} className={`${quiet} cursor-pointer has-checked:border-primary has-checked:bg-primary/10`}>
                  <input type="radio" name="audience" className="sr-only" checked={v.audience === a} onChange={() => set("audience", a)} />
                  {AUDIENCE_LABELS[a]}
                </label>
              ))}
            </fieldset>
          )}
        </>
      )}
      <Buttons pending={pending} error={error} onBack={onBack} onDelete={onDelete} />
    </form>
  );
}

function AddForm({
  clubId,
  date,
  what,
  rights,
  onBack,
  onDone,
}: {
  clubId: string;
  date: string;
  what: AddWhat;
  rights: CalendarRights;
  onBack: () => void;
  onDone: () => void;
}) {
  const { pending, error, run } = useSave(onDone);
  if (what === "match" || what === "friendly") {
    return (
      <MatchFields
        initial={{ matchKind: what === "friendly" ? "friendly" : "league", opponent: "", venue: "home", date, time: null, place: null, note: null }}
        pending={pending}
        error={error}
        onBack={onBack}
        onSubmit={(v) => run(() => saveCalendarMatch(clubId, { id: null, ...v, place: clean(v.place ?? ""), note: clean(v.note ?? "") }))}
      />
    );
  }
  if (what === "meeting") {
    // The meeting is made in Styrelse, with its agenda from the template, and opens there.
    return (
      <form action={saveMeeting.bind(null, clubId)} className="flex flex-col gap-3">
        <input type="hidden" name="kind" value="board" />
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Dag
            <input type="date" name="held_on" defaultValue={date} className={field} required />
          </label>
          <label className={label}>
            Tid
            <input type="time" name="starts_at" className={field} />
          </label>
        </div>
        <label className={label}>
          Plats
          <input name="place" className={field} maxLength={80} placeholder="T.ex. Klubbstugan" />
        </label>
        <p className="text-xs text-muted">Mötet får styrelsemötets dagordning och öppnas under Styrelse, där du fyller i resten.</p>
        <div className="flex gap-2">
          <button type="submit" className={primary}>
            Skapa mötet
          </button>
          <button type="button" className={quiet} onClick={onBack}>
            Avbryt
          </button>
        </div>
      </form>
    );
  }
  const kind: EntryKind = what === "training" ? "training" : what === "note" ? "note" : "reminder";
  return (
    <EntryFields
      initial={{ kind, title: kind === "training" ? "Träning" : "", date, time: null, endTime: null, place: null, note: null, audience: "me", cancelled: false }}
      rights={rights}
      withTitle={kind !== "training"}
      withCancel={false}
      pending={pending}
      error={error}
      onBack={onBack}
      onSubmit={(v) =>
        run(() =>
          saveCalendarEntry(clubId, {
            id: null,
            ...v,
            title: v.title.trim(),
            place: clean(v.place ?? ""),
            note: clean(v.note ?? ""),
            plannedOn: null,
            cancelled: false,
          }),
        )
      }
    />
  );
}

function EditForm({
  clubId,
  edit,
  rights,
  onBack,
  onDone,
}: {
  clubId: string;
  edit: CalendarEdit;
  rights: CalendarRights;
  onBack: () => void;
  onDone: () => void;
}) {
  const { pending, error, run } = useSave(onDone);
  switch (edit.type) {
    case "match":
      return (
        <MatchFields
          initial={{ ...edit, date: edit.date ?? "" }}
          pending={pending}
          error={error}
          onBack={onBack}
          onDelete={edit.played ? undefined : () => run(() => deleteCalendarMatch(clubId, edit.id))}
          onSubmit={(v) => run(() => saveCalendarMatch(clubId, { id: edit.id, ...v, place: clean(v.place ?? ""), note: clean(v.note ?? "") }))}
        />
      );
    case "meeting":
      return (
        <SimpleForm
          fields={{ date: edit.date, time: edit.time, place: edit.place }}
          pending={pending}
          error={error}
          onBack={onBack}
          onSubmit={(v) => run(() => moveBoardMeeting(clubId, { id: edit.id, date: v.date, time: v.time, place: clean(v.place ?? "") }))}
        />
      );
    case "decision":
      return (
        <SimpleForm
          fields={{ date: edit.date }}
          dateLabel="Ska vara klart"
          pending={pending}
          error={error}
          onBack={onBack}
          onSubmit={(v) => run(() => moveBoardDecision(clubId, { id: edit.id, date: v.date }))}
        />
      );
    case "planned":
      // Changing a planned training makes a training of its own that stands in for that day.
      return (
        <EntryFields
          initial={{ kind: "training", title: "Träning", date: edit.date, time: null, endTime: null, place: null, note: null, audience: "team", cancelled: false }}
          rights={rights}
          withTitle={false}
          withCancel
          pending={pending}
          error={error}
          onBack={onBack}
          onSubmit={(v) =>
            run(() =>
              saveCalendarEntry(clubId, {
                id: null,
                ...v,
                date: v.cancelled ? edit.date : v.date,
                place: clean(v.place ?? ""),
                note: clean(v.note ?? ""),
                plannedOn: edit.date,
              }),
            )
          }
        />
      );
    case "entry":
      return (
        <EntryFields
          initial={{
            kind: edit.entryKind,
            title: edit.title,
            date: edit.date,
            time: edit.time,
            endTime: edit.endTime,
            place: edit.place,
            note: edit.note,
            audience: edit.audience,
            cancelled: false,
          }}
          rights={rights}
          withTitle={edit.entryKind !== "training"}
          withCancel={Boolean(edit.plannedOn)}
          pending={pending}
          error={error}
          onBack={onBack}
          onDelete={() => run(() => deleteCalendarEntry(clubId, edit.id))}
          onSubmit={(v) =>
            run(() =>
              saveCalendarEntry(clubId, {
                id: edit.id,
                ...v,
                date: v.cancelled && edit.plannedOn ? edit.plannedOn : v.date,
                title: v.title.trim(),
                place: clean(v.place ?? ""),
                note: clean(v.note ?? ""),
                plannedOn: edit.plannedOn,
              }),
            )
          }
        />
      );
  }
}

function SimpleForm({
  fields,
  dateLabel = "Dag",
  onSubmit,
  pending,
  error,
  onBack,
}: {
  fields: { date: string; time?: string | null; place?: string | null };
  dateLabel?: string;
  onSubmit: (v: { date: string; time: string | null; place: string | null }) => void;
  pending: boolean;
  error: string | null;
  onBack: () => void;
}) {
  const [v, setV] = useState({ date: fields.date, time: fields.time ?? null, place: fields.place ?? null });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(v);
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          {dateLabel}
          <input type="date" className={field} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} required />
        </label>
        {"time" in fields && (
          <label className={label}>
            Tid
            <input type="time" className={field} value={v.time ?? ""} onChange={(e) => setV({ ...v, time: e.target.value || null })} />
          </label>
        )}
      </div>
      {"place" in fields && (
        <label className={label}>
          Plats
          <input className={field} value={v.place ?? ""} onChange={(e) => setV({ ...v, place: e.target.value })} maxLength={80} />
        </label>
      )}
      <Buttons pending={pending} error={error} onBack={onBack} />
    </form>
  );
}
