import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadAgenda, loadDecisions, loadMeetings, loadMemberNames, requireBoard } from "@/lib/board/data";
import { longDate, names, shortDate } from "@/lib/board/model";
import { t } from "@/lib/i18n";
import { buttonPrimary, buttonQuiet } from "../../../ui";
import { blanks, MEETING_TYPES } from "@/lib/board/templates";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: `Protokoll – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/styrelse/moten/[meetingId]/protokoll">;

// The minutes of one meeting as a plain document, printed or saved as a PDF
// from the browser. Points and decisions marked board-only are left out of
// the copy that is shared, unless the board asks for its own full copy.
export default function MinutesPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Minutes params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Minutes({ params, searchParams }: Props) {
  const { clubId, meetingId } = await params;
  const query = await searchParams;
  const { supabase, access, club } = await requireBoard(clubId);
  const meeting = (await loadMeetings(supabase, clubId)).find((m) => m.id === meetingId);
  if (!meeting) notFound();
  const full = access.board && query.alla === "1";
  const [agenda, decisions, people] = await Promise.all([
    loadAgenda(supabase, meetingId),
    loadDecisions(supabase, clubId, { meetingId }),
    loadMemberNames(supabase, clubId),
  ]);
  // Minutes written as free text print that text instead of the agenda's points.
  const free = meeting.minutesMode === "free";
  const items = free ? [] : agenda.filter((i) => full || !i.boardOnly);
  const loose = decisions.filter((d) => (free || !d.agendaItemId) && (full || !d.boardOnly));
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  const back = `/klubb/${clubId}/styrelse?mote=${meetingId}`;
  const here = `/klubb/${clubId}/styrelse/moten/${meetingId}/protokoll`;
  const today = new Date().toISOString().slice(0, 10);
  const present = names(meeting.attendees);
  const away = names(meeting.absent);
  const type = MEETING_TYPES[meeting.kind];
  const left = items.reduce((n, i) => n + blanks(i.title).length + blanks(i.notes).length, 0);
  const adjusters = names(meeting.adjusters)
    .flatMap((n) => n.split(/\s+och\s+/i))
    .map((n) => n.replace(/^och\s+/i, "").trim())
    .filter(Boolean)
    .slice(0, 3);
  const decided = (d: (typeof decisions)[number]) => (
                    <p key={d.id} className="mt-1">
                      <strong>{type.body} {t("board.minutes.decided", "beslutade")}</strong> {d.text.replace(/\.?$/, ".")}
                      {(d.ownerId || d.dueOn) && (
                        <span className="text-[#5a6169]">
                          {" "}
                          ({[d.ownerId ? `${t("board.decision.owner", "Ansvarig")}: ${nameOf.get(d.ownerId) ?? "–"}` : null, d.dueOn ? `${t("board.decision.due", "senast")} ${shortDate(d.dueOn, today)}` : null]
                            .filter(Boolean)
                            .join(", ")}
                          )
                        </span>
                      )}
                    </p>
  );
  const signLine = (name: string | null, role: string) => (
    <div className="break-inside-avoid">
      <div className="h-10 border-b border-[#14171a]" />
      <p className="mt-1">{name || "\u00a0"}</p>
      <p className="text-xs text-[#5a6169]">{role}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-[#eef1f4] print:static print:bg-white">
      {/* Only the document is printed, without the app around it. */}
      <style>{`@media print { @page { margin: 18mm 16mm; } body * { visibility: hidden; } .minutes, .minutes * { visibility: visible; } .minutes { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; margin: 0 !important; padding: 0 !important; } }`}</style>
      <div className="mx-auto flex max-w-[52rem] flex-wrap items-center gap-2 px-4 pt-4 print:hidden">
        <Link href={back} className={buttonQuiet}>
          ← {t("board.minutes.back", "Tillbaka")}
        </Link>
        <span className="flex-1" />
        {access.board && (
          <Link href={full ? here : `${here}?alla=1`} className={buttonQuiet}>
            {full ? t("board.minutes.shared", "Visa kopian som delas") : t("board.minutes.full", "Styrelsens kopia med allt")}
          </Link>
        )}
        <PrintButton label={t("board.minutes.print", "Spara som PDF eller skriv ut")} className={buttonPrimary} />
      </div>
      {left > 0 && (
        <p role="status" className="mx-auto mt-3 max-w-[52rem] rounded-lg bg-[#fff4d6] px-4 py-2 text-sm text-[#6b5310] print:hidden">
          {left === 1
            ? t("board.minutes.blankOne", "1 lucka inom [hakparentes] är inte ifylld. Fyll i den under Möten innan protokollet delas.")
            : `${left} ${t("board.minutes.blanks", "luckor inom [hakparentes] är inte ifyllda. Fyll i dem under Möten innan protokollet delas.")}`}
        </p>
      )}
      <article className="minutes mx-auto my-4 max-w-[52rem] bg-white px-14 py-12 text-[13.5px] leading-relaxed text-[#14171a] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.25)]">
        <header className="border-b border-[#dde1e6] pb-4">
          <h1 className="text-2xl font-semibold">
            {type.protocolTitle} – {club.name}
          </h1>
          {meeting.title !== type.label && <p className="mt-1 font-semibold">{meeting.title}</p>}
          {full && <p className="mt-2 text-xs font-semibold text-[#c62f34]">{t("board.minutes.internal", "Styrelsens kopia: innehåller punkter som bara är för styrelsen.")}</p>}
        </header>
        <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-y-1">
          <dt className="text-[#5a6169]">{t("board.minutes.date", "Datum")}</dt>
          <dd>{longDate(meeting.heldOn)}</dd>
          {meeting.startsAt && (
            <>
              <dt className="text-[#5a6169]">{t("board.minutes.time", "Tid")}</dt>
              <dd>{t("board.minutes.at", "Kl.")} {meeting.startsAt.replace(":", ".")}</dd>
            </>
          )}
          {meeting.place && (
            <>
              <dt className="text-[#5a6169]">{t("board.minutes.place", "Plats")}</dt>
              <dd>{meeting.place}</dd>
            </>
          )}
          {present.length > 0 && (
            <>
              <dt className="text-[#5a6169]">{t("board.minutes.present", "Närvarande")}</dt>
              <dd>{present.join(", ")}</dd>
            </>
          )}
          {away.length > 0 && (
            <>
              <dt className="text-[#5a6169]">{t("board.minutes.absent", "Frånvarande")}</dt>
              <dd>{away.join(", ")}</dd>
            </>
          )}
        </dl>
        <ol className="mt-6 flex flex-col gap-4">
          {items.map((item, i) => {
            const taken = decisions.filter((d) => d.agendaItemId === item.id && (full || !d.boardOnly));
            return (
              <li key={item.id} className="grid grid-cols-[2.5rem_1fr] break-inside-avoid">
                <span className="font-semibold">§ {i + 1}</span>
                <div>
                  <h2 className="font-semibold">{item.title}</h2>
                  {item.notes && <p className="whitespace-pre-line">{item.notes}</p>}
                  {taken.map((d) => decided(d))}
                </div>
              </li>
            );
          })}
        </ol>
        {free && meeting.freeNotes && <p className="mt-6 whitespace-pre-line">{meeting.freeNotes}</p>}
        {loose.length > 0 && (
          <section className="mt-6 break-inside-avoid">
            <h2 className="font-semibold">{t("board.minutes.decisions", "Beslut")}</h2>
            {loose.map((d) => decided(d))}
          </section>
        )}
        <footer className="mt-14 grid grid-cols-2 gap-x-10 gap-y-8 break-inside-avoid">
          <div className="col-span-2 -mb-4 text-xs font-semibold tracking-wide text-[#5a6169] uppercase">{t("board.minutes.byMinutes", "Vid protokollet")}</div>
          {signLine(meeting.secretary, type.secretaryTitle)}
          <div />
          <div className="col-span-2 -mb-4 text-xs font-semibold tracking-wide text-[#5a6169] uppercase">{t("board.minutes.adjusted", "Justeras")}</div>
          {signLine(meeting.chair, type.chairTitle)}
          {(adjusters.length ? adjusters : [""]).map((n, i) => (
            <div key={i}>{signLine(n, t("board.minutes.adjusterTitle", "Justerare"))}</div>
          ))}
        </footer>
      </article>
    </div>
  );
}
