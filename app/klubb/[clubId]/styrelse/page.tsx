import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadAgenda, loadBoardYear, loadDecisions, loadMeetings, loadMemberNames, requireBoard } from "@/lib/board/data";
import { boardYearLabel, boardYearRange } from "@/lib/board/year";
import { type AgendaItem, type Decision, type Meeting, longDate, MONTHS_SHORT, names, REMINDER_CHOICES, splitMeetings } from "@/lib/board/model";
import { InfoTip, InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import {
  deleteAgendaItem,
  deleteMeeting,
  moveAgendaItem,
  saveAgendaItem,
  saveFreeNotesForm,
  saveMeeting,
  setMinutesDone,
} from "./actions";
import { blanks, isMeetingKind, MEETING_KINDS, MEETING_TYPES, type MeetingKind, withBlanks } from "@/lib/board/templates";
import { DecisionForm, DecisionLine } from "./decision-parts";
import { area, buttonPrimary, buttonQuiet, field, label, linkButton, LockPill } from "./ui";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Styrelse – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/styrelse">;

// Möten: the board's meetings on the left, the one chosen on the right with
// its agenda, notes and the decisions taken on each point.
export default function MeetingsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Meetings params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Meetings({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <MeetingsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function MeetingsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const context = await requireBoard(clubId);
  const { supabase, access, userId } = context;
  const today = new Date().toISOString().slice(0, 10);
  const [meetings, year] = await Promise.all([loadMeetings(supabase, clubId), loadBoardYear(clubId)]);
  // Coming meetings always show; the earlier ones are the chosen year's.
  const range = boardYearRange(year.viewed, year.startMonth);
  const inYear = meetings.filter((m) => m.heldOn >= range.from && m.heldOn <= range.to);
  const split = splitMeetings(year.past ? inYear : meetings, today);
  const upcoming = year.past ? [] : split.upcoming;
  const past = year.past ? split.past : split.past.filter((m) => m.heldOn >= range.from);
  const creating = access.board && !year.past && query.nytt === "1";
  const chosen =
    meetings.find((m) => m.id === query.mote) ?? (creating ? null : (upcoming[0] ?? past[0] ?? null));
  // The meeting opens as an overview; changes are made after pressing Redigera (TJ, 2026-12-25).
  const editing = Boolean(chosen && access.board && query.redigera === "1");
  const editingDetails = editing && query.uppgifter === "1";
  const [agenda, decisions, people] = chosen
    ? await Promise.all([loadAgenda(supabase, chosen.id), loadDecisions(supabase, clubId, { meetingId: chosen.id }), loadMemberNames(supabase, clubId)])
    : [[], [], await loadMemberNames(supabase, clubId)];
  const base = `/klubb/${clubId}/styrelse`;
  const counts = new Map<string, number>();
  if (meetings.length) {
    const { data } = await supabase.from("board_decisions").select("meeting_id").eq("club_id", clubId).not("meeting_id", "is", null);
    for (const d of data ?? []) counts.set(d.meeting_id as string, (counts.get(d.meeting_id as string) ?? 0) + 1);
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <section aria-labelledby="meetings" className="card flex min-w-0 flex-col p-5">
        <div className="flex items-center justify-between">
          <h2 id="meetings" className="font-semibold">
            {t("board.meetings.title", "Möten")}
          </h2>
          {access.board && !year.past && (
            <Link href={`${base}?nytt=1`} className={linkButton}>
              + {t("board.meetings.new", "Nytt möte")}
            </Link>
          )}
        </div>
        {meetings.length === 0 && (
          access.board ? (
            <InfoLine
              className="mt-3 text-sm text-muted"
              text={t("board.meetings.empty.short", "Inga möten ännu.")}
              info={t("board.meetings.empty.info", "Lägg in nästa styrelsemöte, så får det en dagordning att fylla i.")}
            />
          ) : (
            <p className="mt-3 text-sm text-muted">{t("board.meetings.emptyReader", "Styrelsen har inte lagt in några möten ännu.")}</p>
          )
        )}
        <MeetingGroup title={t("board.meetings.upcoming", "Kommande")} meetings={upcoming} chosen={chosen?.id} base={base} counts={counts} />
        <MeetingGroup
          title={year.past ? boardYearLabel(year.viewed, year.startMonth) : t("board.meetings.pastYear", "Tidigare i år")}
          meetings={past} chosen={chosen?.id} base={base} counts={counts} />
      </section>

      <section aria-label={chosen ? `${chosen.title} ${longDate(chosen.heldOn)}` : t("board.meetings.new", "Nytt möte")} className="card flex min-w-0 flex-col p-5">
        {creating && !isMeetingKind(query.typ) ? (
          <KindChooser base={base} />
        ) : creating || editingDetails ? (
          <MeetingForm
            clubId={clubId}
            meeting={editingDetails ? chosen : null}
            kind={editingDetails && chosen ? chosen.kind : isMeetingKind(query.typ) ? query.typ : "board"}
            earlier={meetings}
            roles={(await supabase.from("staff_roles").select("id, name, area").eq("club_id", clubId).order("sort_order")).data ?? []}
          />
        ) : chosen ? (
          <>
            {query.sparat === "1" && !editing && (
              <p role="status" className="mb-4 rounded-xl bg-tile px-4 py-2.5 text-sm font-semibold text-primary-ink">
                {t("board.meetings.saved", "Protokollet är sparat. Besluten från mötet finns under Beslut.")}
              </p>
            )}
            <MeetingHead clubId={clubId} meeting={chosen} isBoard={access.board} editing={editing} base={base} started={Boolean(chosen.freeNotes) || decisions.length > 0} today={today} />
            {chosen.minutesMode === "free" && !editing ? (
              <FreeNotes meeting={chosen} decisions={decisions} clubId={clubId} people={people} userId={userId} today={today} />
            ) : (
              <>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <h3 className="text-xs font-medium text-muted">{t("board.agenda.title", "Dagordning")}</h3>
                  {access.board && <BlankCount agenda={agenda} />}
                </div>
                <ol className="flex flex-col">
                  {agenda.map((item, i) => (
                    <AgendaRow
                      key={item.id}
                      clubId={clubId}
                      item={item}
                      number={i + 1}
                      first={i === 0}
                      last={i === agenda.length - 1}
                      decisions={decisions.filter((d) => d.agendaItemId === item.id)}
                      isBoard={access.board && editing}
                      userId={userId}
                      people={people}
                      edit={editing && query.punkt === item.id}
                      addDecision={editing && query.beslut === item.id}
                      base={`${base}?mote=${chosen.id}&redigera=1`}
                      today={today}
                    />
                  ))}
                </ol>
                {decisions.some((d) => !d.agendaItemId) && (
                  <MeetingDecisions decisions={decisions.filter((d) => !d.agendaItemId)} clubId={clubId} people={people} userId={userId} today={today} />
                )}
                {editing && chosen.freeNotes && (
                  <FreeNotesForm clubId={clubId} meeting={chosen} />
                )}
              </>
            )}
            {editing && (
              <>
                <details className="mt-3 border-t border-border pt-3">
                  <summary className={`${linkButton} cursor-pointer list-none`}>+ {t("board.agenda.add", "Lägg till punkt")}</summary>
                  <AgendaForm clubId={clubId} meetingId={chosen.id} />
                </details>
                {chosen.minutesMode === "free" && !chosen.freeNotes && <FreeNotesForm clubId={clubId} meeting={chosen} />}
              </>
            )}
          </>
        ) : (
          <p className="text-muted">{t("board.meetings.none", "Välj ett möte.")}</p>
        )}
      </section>
    </div>
  );
}

function MeetingGroup({
  title,
  meetings,
  chosen,
  base,
  counts,
}: {
  title: string;
  meetings: Meeting[];
  chosen: string | undefined;
  base: string;
  counts: Map<string, number>;
}) {
  if (meetings.length === 0) return null;
  return (
    <>
      <h3 className="mt-4 mb-1 text-xs font-medium text-muted">{title}</h3>
      <ul className="-mx-2 flex flex-col">
        {meetings.map((m) => {
          const [, month, day] = m.heldOn.split("-").map(Number);
          const n = counts.get(m.id) ?? 0;
          return (
            <li key={m.id}>
              <Link
                href={`${base}?mote=${m.id}`}
                aria-current={m.id === chosen ? "true" : undefined}
                className={`flex items-center gap-3 rounded-xl px-2 py-2 focus-visible:outline-2 focus-visible:outline-primary-ink ${m.id === chosen ? "bg-tile" : "hover:bg-surface-muted"}`}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-surface text-center leading-none">
                  <span>
                    <span className="num block text-lg">{day}</span>
                    <span className="block text-[10.5px] text-muted">{MONTHS_SHORT[month - 1]}</span>
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{m.title}</span>
                  {m.title !== MEETING_TYPES[m.kind].label && m.kind !== "other" && (
                    <span className="block truncate text-[11px] text-muted">{MEETING_TYPES[m.kind].label}</span>
                  )}
                  <span className="block truncate text-xs text-muted">
                    {[m.startsAt, n ? `${n} beslut` : null].filter(Boolean).join(" · ") || m.place}
                  </span>
                </span>
                {m.minutesDone && (
                  <span className="rounded-full bg-[color-mix(in_srgb,var(--scale-high)_30%,var(--surface))] px-2.5 py-0.5 text-xs font-semibold text-primary-ink">
                    {t("board.meetings.minutes", "Protokoll")}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function MeetingHead({
  clubId,
  meeting,
  isBoard,
  editing,
  base,
  started,
  today,
}: {
  clubId: string;
  meeting: Meeting;
  isBoard: boolean;
  editing: boolean;
  base: string;
  started: boolean;
  today: string;
}) {
  const present = names(meeting.attendees);
  const away = names(meeting.absent);
  const type = MEETING_TYPES[meeting.kind];
  const write = `${base}/moten/${meeting.id}/skriv`;
  const line = [
    meeting.startsAt,
    meeting.place,
    meeting.chair ? `${type.chairTitle}: ${meeting.chair}` : null,
    meeting.secretary ? `${type.secretaryTitle}: ${meeting.secretary}` : null,
    meeting.adjusters ? `Justeras av ${meeting.adjusters}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">
          {meeting.title} {longDate(meeting.heldOn)}
        </h2>
        {line && <p className="mt-1 text-sm text-muted">{line}</p>}
        {(present.length > 0 || away.length > 0) && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t("board.meetings.people", "Närvarande och frånvarande")}>
            {present.map((n) => (
              <li key={`p-${n}`} className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs">
                {n}
              </li>
            ))}
            {away.map((n) => (
              <li key={`a-${n}`} className="rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs text-muted line-through">
                <span className="sr-only">{t("board.meetings.absent", "Frånvarande")}: </span>
                {n}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isBoard && editing ? (
          <>
            <form action={setMinutesDone.bind(null, clubId, meeting.id, !meeting.minutesDone)}>
              <button className={buttonQuiet}>
                {meeting.minutesDone ? t("board.meetings.reopen", "Öppna protokollet igen") : t("board.meetings.done", "Protokollet är klart")}
              </button>
            </form>
            <Link href={`${base}?mote=${meeting.id}&redigera=1&uppgifter=1`} className={buttonQuiet}>
              {t("board.meetings.details", "Datum, plats och namn")}
            </Link>
            <Link href={`${base}?mote=${meeting.id}`} className={buttonPrimary}>
              {t("board.meetings.doneEditing", "Klar")}
            </Link>
          </>
        ) : (
          <>
            {isBoard && !meeting.minutesDone && (
              <Link href={write} className={buttonPrimary}>
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="currentColor">
                  <path d="M8 5.5v13l10.5-6.5z" />
                </svg>
                {started
                  ? t("board.meetings.continue", "Fortsätt skriva protokollet")
                  : meeting.heldOn >= today
                    ? t("board.meetings.start", "Starta mötet")
                    : t("board.meetings.write", "Skriv protokollet")}
              </Link>
            )}
            {isBoard && meeting.minutesDone && (
              <Link href={`${write}?steg=finskriv`} className={buttonQuiet}>
                {t("board.meetings.polish", "Se över och finskriv")}
              </Link>
            )}
            <Link href={`${base}/moten/${meeting.id}/protokoll`} className={meeting.minutesDone || !isBoard ? buttonPrimary : buttonQuiet}>
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
              </svg>
              {t("board.meetings.pdf", "Protokoll som PDF")}
            </Link>
            {isBoard && (
              <Link
                href={`${base}?mote=${meeting.id}&redigera=1`}
                aria-label={t("board.meetings.edit", "Redigera")}
                title={t("board.meetings.edit", "Redigera")}
                className={`${buttonQuiet} w-10 px-0`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16v4z" />
                  <path d="M13.5 6.5l4 4" />
                </svg>
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The minutes written as one free text, with the meeting's decisions under it. */
function FreeNotes({
  meeting,
  decisions,
  clubId,
  people,
  userId,
  today,
}: {
  meeting: Meeting;
  decisions: Decision[];
  clubId: string;
  people: { userId: string; name: string; onBoard: boolean }[];
  userId: string;
  today: string;
}) {
  return (
    <>
      <h3 className="mt-5 text-xs font-medium text-muted">{t("board.meetings.notes", "Anteckningar")}</h3>
      {meeting.freeNotes ? (
        <p className="mt-1 text-sm whitespace-pre-line text-foreground/80">{meeting.freeNotes}</p>
      ) : (
        <p className="mt-1 text-sm text-muted">{t("board.meetings.noNotes", "Inget skrivet ännu.")}</p>
      )}
      {decisions.length > 0 && <MeetingDecisions decisions={decisions} clubId={clubId} people={people} userId={userId} today={today} />}
    </>
  );
}

function MeetingDecisions({
  decisions,
  clubId,
  people,
  userId,
  today,
}: {
  decisions: Decision[];
  clubId: string;
  people: { userId: string; name: string; onBoard: boolean }[];
  userId: string;
  today: string;
}) {
  return (
    <div className="mt-4 border-t border-border pt-3">
      <h3 className="text-xs font-medium text-muted">{t("board.meetings.decisions", "Beslut på mötet")}</h3>
      {decisions.map((d) => (
        <DecisionLine key={d.id} clubId={clubId} decision={d} people={people} userId={userId} isBoard={false} today={today} readOnly />
      ))}
    </div>
  );
}

function FreeNotesForm({ clubId, meeting }: { clubId: string; meeting: Meeting }) {
  return (
    <form action={saveFreeNotesForm.bind(null, clubId, meeting.id)} className="mt-4 flex flex-col gap-2 border-t border-border pt-3">
      <label className={label}>
        {t("board.meetings.freeNotes", "Anteckningar i fritext")}
        <textarea name="free_notes" rows={8} maxLength={20000} defaultValue={meeting.freeNotes ?? ""} className={area} />
      </label>
      <button className={`${buttonQuiet} self-start`}>{t("board.save", "Spara")}</button>
    </form>
  );
}

function AgendaRow({
  clubId,
  item,
  number,
  first,
  last,
  decisions,
  isBoard,
  userId,
  people,
  edit,
  addDecision,
  base,
  today,
}: {
  clubId: string;
  item: AgendaItem;
  number: number;
  first: boolean;
  last: boolean;
  decisions: Decision[];
  isBoard: boolean;
  userId: string;
  people: { userId: string; name: string; onBoard: boolean }[];
  edit: boolean;
  addDecision: boolean;
  base: string;
  today: string;
}) {
  return (
    <li className={`grid grid-cols-[1.75rem_1fr] gap-2 py-3 ${first ? "" : "border-t border-border"}`}>
      <span className="num pt-0.5 text-muted">{number}</span>
      <div className="min-w-0">
        {edit ? (
          <AgendaForm clubId={clubId} meetingId={item.meetingId} item={item} cancel={base} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold">
                <WithBlanks text={item.title} />
              </h4>
              {item.boardOnly && <LockPill>{t("board.boardOnly", "Bara styrelsen")}</LockPill>}
              {isBoard && (
                <span className="ml-auto flex items-center gap-1 text-xs">
                  <Link href={`${base}&punkt=${item.id}`} className="rounded px-1.5 py-1 font-semibold text-primary-ink hover:underline">
                    {t("board.edit", "Ändra")}
                  </Link>
                  <Link href={`${base}&beslut=${item.id}`} className="rounded px-1.5 py-1 font-semibold text-primary-ink hover:underline">
                    + {t("board.decision", "Beslut")}
                  </Link>
                  <form action={moveAgendaItem.bind(null, clubId, item.meetingId, item.id, -1)}>
                    <button disabled={first} aria-label={t("board.agenda.up", "Flytta upp")} className="size-8 rounded text-muted hover:bg-surface-muted disabled:opacity-30">
                      ↑
                    </button>
                  </form>
                  <form action={moveAgendaItem.bind(null, clubId, item.meetingId, item.id, 1)}>
                    <button disabled={last} aria-label={t("board.agenda.down", "Flytta ner")} className="size-8 rounded text-muted hover:bg-surface-muted disabled:opacity-30">
                      ↓
                    </button>
                  </form>
                  <form action={deleteAgendaItem.bind(null, clubId, item.meetingId, item.id)}>
                    <button aria-label={`${t("board.remove", "Ta bort")} ${item.title}`} className="size-8 rounded text-muted hover:bg-surface-muted hover:text-danger">
                      ×
                    </button>
                  </form>
                </span>
              )}
            </div>
            {item.notes && (
              <p className="mt-0.5 text-sm whitespace-pre-line text-foreground/80">
                <WithBlanks text={item.notes} />
              </p>
            )}
            {isBoard && item.guide && <Guide text={item.guide} />}
          </>
        )}
        {decisions.map((d) => (
          <DecisionLine key={d.id} clubId={clubId} decision={d} people={people} userId={userId} isBoard={isBoard} today={today} readOnly={!isBoard} />
        ))}
        {addDecision && (
          <div className="mt-2 rounded-xl border border-border bg-surface p-3">
            <DecisionForm
              clubId={clubId}
              people={people}
              meetingId={item.meetingId}
              agendaItemId={item.id}
              boardOnly={item.boardOnly}
              back={base}
              cancel={base}
            />
          </div>
        )}
      </div>
    </li>
  );
}

function AgendaForm({ clubId, meetingId, item, cancel }: { clubId: string; meetingId: string; item?: AgendaItem; cancel?: string }) {
  return (
    <form action={saveAgendaItem.bind(null, clubId)} className="mt-2 flex flex-col gap-2">
      <input type="hidden" name="meeting_id" value={meetingId} />
      {item && <input type="hidden" name="id" value={item.id} />}
      <label className={label}>
        {t("board.agenda.point", "Punkt")}
        <input name="title" required maxLength={120} defaultValue={item?.title} className={field} />
      </label>
      <label className={label}>
        {t("board.agenda.notes", "Anteckningar")}
        <textarea name="notes" rows={Math.min(8, Math.max(3, (item?.notes ?? "").split("\n").length + 1))} maxLength={4000} defaultValue={item?.notes ?? ""} className={area} />
      </label>
      {item?.guide && <Guide text={item.guide} />}
      {item && blanks(item.notes).length + blanks(item.title).length > 0 && (
        <p className="text-xs text-muted">{t("board.agenda.blanksHint", "Skriv över det som står inom [hakparentes] och ta bort parenteserna.")}</p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="board_only" defaultChecked={item?.boardOnly} className="size-4 accent-[var(--primary)]" />
        {t("board.boardOnlyHint", "Bara styrelsen (visas inte för andra som får läsa, och kommer inte med i PDF:en som delas)")}
      </label>
      <div className="flex gap-2">
        <button className={buttonPrimary}>{t("board.save", "Spara")}</button>
        {cancel && (
          <Link href={cancel} className={buttonQuiet}>
            {t("board.cancel", "Avbryt")}
          </Link>
        )}
      </div>
    </form>
  );
}

function KindChooser({ base }: { base: string }) {
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold">{t("board.meetings.whichKind", "Vad är det för möte?")}</h2>
        <InfoTip label={t("common.explain", "Förklaring")}>
          {t(
            "board.meetings.whichKindHint",
            "Välj typ, så får mötet en färdig dagordning med det protokollet brukar säga. Allt går att ändra, ta bort eller lägga till efteråt.",
          )}
        </InfoTip>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {MEETING_KINDS.map((kind) => {
          const type = MEETING_TYPES[kind];
          return (
            <li key={kind}>
              <Link
                href={`${base}?nytt=1&typ=${kind}`}
                className="flex h-full flex-col gap-1 rounded-xl border border-border bg-surface p-4 hover:border-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <span className="font-semibold">{type.label}</span>
                <span className="text-sm text-muted">{type.about}</span>
                {kind !== "other" && (
                  <span className="mt-1 text-xs text-muted">
                    {type.items.length} {t("board.meetings.points", "punkter")}
                    {kind === "annual" || kind === "extra_annual" ? ` · ${t("board.meetings.rf", "enligt RF:s stadgemall")}` : ""}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href={base} className={`${buttonQuiet} self-start`}>
        {t("board.cancel", "Avbryt")}
      </Link>
    </div>
  );
}

function MeetingForm({
  clubId,
  meeting,
  kind,
  earlier,
  roles,
}: {
  clubId: string;
  meeting: Meeting | null;
  kind: MeetingKind;
  earlier: Meeting[];
  roles: { id: string; name: string; area: string }[];
}) {
  const base = `/klubb/${clubId}/styrelse`;
  const back = meeting ? `${base}?mote=${meeting.id}` : `${base}?nytt=1`;
  const type = MEETING_TYPES[kind];
  return (
    <form action={saveMeeting.bind(null, clubId)} className="flex max-w-2xl flex-col gap-3">
      <h2 className="text-lg font-semibold">
        {meeting ? t("board.meetings.editTitle", "Ändra mötet") : `${t("board.meetings.new", "Nytt möte")}: ${type.label}`}
      </h2>
      {meeting && <input type="hidden" name="id" value={meeting.id} />}
      <input type="hidden" name="kind" value={kind} />
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_7rem]">
        <label className={label}>
          {t("board.meetings.kind", "Möte")}
          <input name="title" maxLength={80} defaultValue={meeting?.title ?? (kind === "other" ? "" : type.label)} required className={field} />
        </label>
        <label className={label}>
          {t("board.meetings.date", "Datum")}
          <input type="date" name="held_on" required defaultValue={meeting?.heldOn} className={field} />
        </label>
        <label className={label}>
          {t("board.meetings.time", "Tid")}
          <input type="time" name="starts_at" defaultValue={meeting?.startsAt ?? ""} className={field} />
        </label>
      </div>
      <label className={label}>
        {t("board.meetings.place", "Plats")}
        <input name="place" maxLength={80} defaultValue={meeting?.place ?? ""} placeholder="Klubbstugan / Digitalt" className={field} />
      </label>
      <label className={label}>
        {t("board.meetings.attendees", "Närvarande (skriv namnen med komma emellan)")}
        <input name="attendees" maxLength={400} defaultValue={meeting?.attendees ?? ""} className={field} />
      </label>
      <label className={label}>
        {t("board.meetings.absentField", "Frånvarande")}
        <input name="absent" maxLength={400} defaultValue={meeting?.absent ?? ""} className={field} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={label}>
          {type.chairTitle}
          <input name="chair" maxLength={80} defaultValue={meeting?.chair ?? ""} className={field} />
        </label>
        <label className={label}>
          {type.secretaryTitle}
          <input name="secretary" maxLength={80} defaultValue={meeting?.secretary ?? ""} className={field} />
        </label>
        <label className={label}>
          {t("board.meetings.adjusters", "Justeras av")}
          <input name="adjusters" maxLength={160} defaultValue={meeting?.adjusters ?? ""} className={field} />
        </label>
      </div>
      <div className={label}>
        <label htmlFor="remind_minutes">{t("board.meetings.reminder", "Påminnelse")}</label>
        <select id="remind_minutes" name="remind_minutes" aria-describedby="remind_hint" defaultValue={meeting ? (meeting.remindMinutes ?? "") : 15} className={`${field} sm:max-w-xs`}>
          {REMINDER_CHOICES.map((c) => (
            <option key={c.label} value={c.minutes ?? ""}>
              {c.label}
            </option>
          ))}
        </select>
        <p id="remind_hint" className="font-normal">
          {t("board.meetings.reminderHint", "En ruta dyker upp var man än är på sidan. Styrelsen kan starta mötet direkt därifrån. Kräver att mötet har en tid.")}
        </p>
      </div>
      {roles.length > 0 && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs font-medium text-muted">{t("board.meetings.reminderWho", "Vilka får påminnelsen?")}</legend>
          <div className="flex flex-wrap gap-2">
            {roles.map((r) => (
              <label key={r.id} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-border bg-surface px-3.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-tile has-[:checked]:font-semibold">
                <input
                  type="checkbox"
                  name="remind_roles"
                  value={r.id}
                  defaultChecked={meeting ? meeting.remindRoleIds.includes(r.id) : r.area === "board"}
                  className="size-4 accent-[var(--primary)]"
                />
                {r.name}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted">
            {t("board.meetings.reminderWhoHint", "Den som inte får läsa Styrelse ser bara mötets namn, tid och plats, aldrig dagordningen.")}
          </p>
        </fieldset>
      )}
      {!meeting && kind === "other" && earlier.length > 0 && (
        <label className={label}>
          {t("board.meetings.copyFrom", "Utgå från dagordningen i ett tidigare möte (valfritt)")}
          <select name="copy_from" defaultValue="" className={field}>
            <option value="">{t("board.meetings.copyNone", "Nej, börja med en tom dagordning")}</option>
            {earlier.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} {longDate(m.heldOn)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={buttonPrimary}>{meeting ? t("board.save", "Spara") : t("board.meetings.create", "Skapa mötet")}</button>
        <Link href={back} className={buttonQuiet}>
          {meeting ? t("board.cancel", "Avbryt") : `← ${t("board.meetings.otherKind", "Annan typ")}`}
        </Link>
        {meeting && (
          <button formAction={deleteMeeting.bind(null, clubId, meeting.id)} className={`${buttonQuiet} ml-auto text-danger`}>
            {t("board.meetings.delete", "Ta bort mötet")}
          </button>
        )}
      </div>
      {!meeting && kind !== "other" && (
        <details className="rounded-xl border border-border bg-surface p-3 text-sm">
          <summary className="cursor-pointer font-semibold">
            {t("board.meetings.preview", "Dagordningen mötet får")} ({type.items.length} {t("board.meetings.points", "punkter")})
          </summary>
          <ol className="mt-2 list-decimal pl-6 text-muted">
            {type.items.map((i) => (
              <li key={i.title}>{i.title.replace("[Laget]", "laget")}</li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted">
            {t("board.meetings.previewHint", "Namnen och datumen du fyller i här skrivs in i protokollets meningar. Resten står inom [hakparentes] tills du fyller i det.")}
          </p>
        </details>
      )}
    </form>
  );
}

function WithBlanks({ text }: { text: string }) {
  return (
    <>
      {withBlanks(text).map((part, i) =>
        part.blank ? (
          <mark key={i} className="rounded bg-[color-mix(in_srgb,var(--scale-mid)_35%,transparent)] px-0.5 text-inherit">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

function Guide({ text }: { text: string }) {
  return (
    <p className="mt-1 flex gap-1.5 text-xs text-muted">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="mt-px size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
      <span>
        <span className="sr-only">{t("board.agenda.tip", "Tips")}: </span>
        {text}
      </span>
    </p>
  );
}

function BlankCount({ agenda }: { agenda: AgendaItem[] }) {
  const left = agenda.reduce((n, i) => n + blanks(i.title).length + blanks(i.notes).length, 0);
  if (!left) return null;
  return (
    <span className="rounded-full bg-[color-mix(in_srgb,var(--scale-mid)_32%,var(--surface))] px-2.5 py-0.5 text-xs font-semibold text-[#6b5310] dark:text-[#f1d48a]">
      {left === 1 ? t("board.agenda.blankOne", "1 lucka kvar att fylla i") : `${left} ${t("board.agenda.blanks", "luckor kvar att fylla i")}`}
    </span>
  );
}
