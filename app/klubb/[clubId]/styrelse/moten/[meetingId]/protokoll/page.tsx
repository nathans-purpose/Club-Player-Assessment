import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadAgenda, loadDecisions, loadMeetings, loadMemberNames, requireBoard } from "@/lib/board/data";
import { longDate, names, shortDate } from "@/lib/board/model";
import { t } from "@/lib/i18n";
import { buttonPrimary, buttonQuiet } from "../../../ui";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: `Protokoll – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/styrelse/moten/[meetingId]/protokoll">;

// The minutes of one meeting as a plain document, printed or saved as a PDF
// from the browser. Points and decisions marked board-only are left out of
// the copy that is shared, unless the board asks for its own full copy.
export default function MinutesPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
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
    loadDecisions(supabase, clubId, meetingId),
    loadMemberNames(supabase, clubId),
  ]);
  const items = agenda.filter((i) => full || !i.boardOnly);
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  const back = `/klubb/${clubId}/styrelse?mote=${meetingId}`;
  const here = `/klubb/${clubId}/styrelse/moten/${meetingId}/protokoll`;
  const today = new Date().toISOString().slice(0, 10);
  const present = names(meeting.attendees);
  const away = names(meeting.absent);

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
      <article className="minutes mx-auto my-4 max-w-[52rem] bg-white px-14 py-12 text-[13.5px] leading-relaxed text-[#14171a] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.25)]">
        <header className="border-b border-[#dde1e6] pb-4">
          <p className="text-xs tracking-wide text-[#5a6169] uppercase">{club.name}</p>
          <h1 className="mt-1 text-2xl font-semibold">
            {t("board.minutes.title", "Protokoll")}: {meeting.title}
          </h1>
          <p className="mt-1 text-[#5a6169]">
            {[longDate(meeting.heldOn), meeting.startsAt, meeting.place].filter(Boolean).join(" · ")}
          </p>
          {full && <p className="mt-2 text-xs font-semibold text-[#c62f34]">{t("board.minutes.internal", "Styrelsens kopia: innehåller punkter som bara är för styrelsen.")}</p>}
        </header>
        <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-y-1">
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
              <li key={item.id} className="grid grid-cols-[2rem_1fr] break-inside-avoid">
                <span className="font-semibold">§{i + 1}</span>
                <div>
                  <h2 className="font-semibold">{item.title}</h2>
                  {item.notes && <p className="whitespace-pre-line">{item.notes}</p>}
                  {taken.map((d) => (
                    <p key={d.id} className="mt-1">
                      <strong>{t("board.minutes.decided", "Styrelsen beslutade")}</strong> {d.text.replace(/\.?$/, ".")}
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
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
        <footer className="mt-14 grid grid-cols-2 gap-10 break-inside-avoid">
          {(names(meeting.adjusters).length ? names(meeting.adjusters).map((n) => n.replace(/^och\s+/i, "")) : ["", ""]).flatMap((n) => n.split(/\s+och\s+/i)).slice(0, 4).map((n, i) => (
            <div key={i}>
              <div className="h-10 border-b border-[#14171a]" />
              <p className="mt-1 text-xs text-[#5a6169]">{n ? `${t("board.minutes.adjuster", "Justeras")}: ${n}` : t("board.minutes.adjuster", "Justeras")}</p>
            </div>
          ))}
        </footer>
      </article>
    </div>
  );
}
