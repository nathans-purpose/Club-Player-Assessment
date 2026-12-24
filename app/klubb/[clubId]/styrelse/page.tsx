import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadAgenda, loadDecisions, loadMeetings, loadMemberNames, requireBoard } from "@/lib/board/data";
import { type AgendaItem, type Decision, type Meeting, longDate, MONTHS_SHORT, names, splitMeetings } from "@/lib/board/model";
import { t } from "@/lib/i18n";
import {
  deleteAgendaItem,
  deleteMeeting,
  moveAgendaItem,
  saveAgendaItem,
  saveMeeting,
  setMinutesDone,
} from "./actions";
import { DecisionForm, DecisionLine } from "./decision-parts";
import { area, buttonPrimary, buttonQuiet, field, label, linkButton, LockPill } from "./ui";

export const metadata: Metadata = { title: `Styrelse – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/styrelse">;

// Möten: the board's meetings on the left, the one chosen on the right with
// its agenda, notes and the decisions taken on each point.
export default function MeetingsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Meetings params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Meetings({ params, searchParams }: Props) {
  const { clubId } = await params;
  const query = await searchParams;
  const context = await requireBoard(clubId);
  const { supabase, access, userId } = context;
  const today = new Date().toISOString().slice(0, 10);
  const meetings = await loadMeetings(supabase, clubId);
  const { upcoming, past } = splitMeetings(meetings, today);
  const creating = access.board && query.nytt === "1";
  const chosen =
    meetings.find((m) => m.id === query.mote) ?? (creating ? null : (upcoming[0] ?? past[0] ?? null));
  const editing = Boolean(chosen && access.board && query.redigera === "1");
  const [agenda, decisions, people] = chosen
    ? await Promise.all([loadAgenda(supabase, chosen.id), loadDecisions(supabase, clubId, chosen.id), loadMemberNames(supabase, clubId)])
    : [[], [], await loadMemberNames(supabase, clubId)];
  const base = `/klubb/${clubId}/styrelse`;
  const counts = new Map<string, number>();
  if (meetings.length) {
    const { data } = await supabase.from("board_decisions").select("meeting_id").eq("club_id", clubId).not("meeting_id", "is", null);
    for (const d of data ?? []) counts.set(d.meeting_id as string, (counts.get(d.meeting_id as string) ?? 0) + 1);
  }

  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[20rem_1fr]">
      <section aria-labelledby="meetings" className="card flex flex-col p-5">
        <div className="flex items-center justify-between">
          <h2 id="meetings" className="font-semibold">
            {t("board.meetings.title", "Möten")}
          </h2>
          {access.board && (
            <Link href={`${base}?nytt=1`} className={linkButton}>
              + {t("board.meetings.new", "Nytt möte")}
            </Link>
          )}
        </div>
        {meetings.length === 0 && (
          <p className="mt-3 text-sm text-muted">
            {access.board
              ? t("board.meetings.empty", "Inga möten ännu. Lägg in nästa styrelsemöte, så får det en dagordning att fylla i.")
              : t("board.meetings.emptyReader", "Styrelsen har inte lagt in några möten ännu.")}
          </p>
        )}
        <MeetingGroup title={t("board.meetings.upcoming", "Kommande")} meetings={upcoming} chosen={chosen?.id} base={base} counts={counts} />
        <MeetingGroup title={t("board.meetings.past", "Tidigare")} meetings={past} chosen={chosen?.id} base={base} counts={counts} />
      </section>

      <section aria-label={chosen ? `${chosen.title} ${longDate(chosen.heldOn)}` : t("board.meetings.new", "Nytt möte")} className="card flex min-w-0 flex-col p-5">
        {creating || editing ? (
          <MeetingForm clubId={clubId} meeting={editing ? chosen : null} />
        ) : chosen ? (
          <>
            <MeetingHead clubId={clubId} meeting={chosen} isBoard={access.board} base={base} />
            <h3 className="mt-5 text-xs font-medium text-muted">{t("board.agenda.title", "Dagordning")}</h3>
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
                  isBoard={access.board}
                  userId={userId}
                  people={people}
                  edit={query.punkt === item.id}
                  addDecision={query.beslut === item.id}
                  base={`${base}?mote=${chosen.id}`}
                  today={today}
                />
              ))}
            </ol>
            {access.board && (
              <details className="mt-3 border-t border-border pt-3">
                <summary className={`${linkButton} cursor-pointer list-none`}>+ {t("board.agenda.add", "Lägg till punkt")}</summary>
                <AgendaForm clubId={clubId} meetingId={chosen.id} />
              </details>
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

function MeetingHead({ clubId, meeting, isBoard, base }: { clubId: string; meeting: Meeting; isBoard: boolean; base: string }) {
  const present = names(meeting.attendees);
  const away = names(meeting.absent);
  const line = [meeting.startsAt, meeting.place, meeting.adjusters ? `Justeras av ${meeting.adjusters}` : null].filter(Boolean).join(" · ");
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
        {isBoard && (
          <>
            <form action={setMinutesDone.bind(null, clubId, meeting.id, !meeting.minutesDone)}>
              <button className={buttonQuiet}>
                {meeting.minutesDone ? t("board.meetings.reopen", "Öppna protokollet igen") : t("board.meetings.done", "Protokollet är klart")}
              </button>
            </form>
            <Link href={`${base}?mote=${meeting.id}&redigera=1`} className={buttonQuiet}>
              {t("board.meetings.edit", "Redigera")}
            </Link>
          </>
        )}
        <Link href={`${base}/moten/${meeting.id}/protokoll`} className={buttonPrimary}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
          </svg>
          {t("board.meetings.pdf", "Protokoll som PDF")}
        </Link>
      </div>
    </div>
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
              <h4 className="font-semibold">{item.title}</h4>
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
            {item.notes && <p className="mt-0.5 text-sm whitespace-pre-line text-foreground/80">{item.notes}</p>}
          </>
        )}
        {decisions.map((d) => (
          <DecisionLine key={d.id} clubId={clubId} decision={d} people={people} userId={userId} isBoard={isBoard} today={today} />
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
        <textarea name="notes" rows={3} maxLength={4000} defaultValue={item?.notes ?? ""} className={area} />
      </label>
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

function MeetingForm({ clubId, meeting }: { clubId: string; meeting: Meeting | null }) {
  const back = `/klubb/${clubId}/styrelse${meeting ? `?mote=${meeting.id}` : ""}`;
  return (
    <form action={saveMeeting.bind(null, clubId)} className="flex max-w-2xl flex-col gap-3">
      <h2 className="text-lg font-semibold">{meeting ? t("board.meetings.editTitle", "Ändra mötet") : t("board.meetings.new", "Nytt möte")}</h2>
      {meeting && <input type="hidden" name="id" value={meeting.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_7rem]">
        <label className={label}>
          {t("board.meetings.kind", "Möte")}
          <input name="title" maxLength={80} defaultValue={meeting?.title ?? "Styrelsemöte"} className={field} />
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
        <input name="place" maxLength={80} defaultValue={meeting?.place ?? ""} className={field} />
      </label>
      <label className={label}>
        {t("board.meetings.attendees", "Närvarande (skriv namnen med komma emellan)")}
        <input name="attendees" maxLength={400} defaultValue={meeting?.attendees ?? ""} className={field} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          {t("board.meetings.absentField", "Frånvarande")}
          <input name="absent" maxLength={400} defaultValue={meeting?.absent ?? ""} className={field} />
        </label>
        <label className={label}>
          {t("board.meetings.adjusters", "Justeras av")}
          <input name="adjusters" maxLength={160} defaultValue={meeting?.adjusters ?? ""} className={field} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={buttonPrimary}>{t("board.save", "Spara")}</button>
        <Link href={back} className={buttonQuiet}>
          {t("board.cancel", "Avbryt")}
        </Link>
        {meeting && (
          <button formAction={deleteMeeting.bind(null, clubId, meeting.id)} className={`${buttonQuiet} ml-auto text-danger`}>
            {t("board.meetings.delete", "Ta bort mötet")}
          </button>
        )}
      </div>
      {!meeting && (
        <p className="text-xs text-muted">
          {t("board.meetings.newHint", "Mötet får en dagordning med de vanliga punkterna. Lägg till fler när mötet är skapat.")}
        </p>
      )}
    </form>
  );
}

