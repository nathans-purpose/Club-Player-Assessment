import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadAgenda, loadDecisions, loadMeetings, loadMemberNames, requireBoard } from "@/lib/board/data";
import { longDate } from "@/lib/board/model";
import { MEETING_TYPES } from "@/lib/board/templates";
import { t } from "@/lib/i18n";
import { Writer } from "./writer";

/** Saves itself while one writes, so it is never kept in the browser: coming back always shows the latest (lib/supabase/visited-pages.ts). */
export const unstable_dynamicStaleTime = 0;

export const metadata: Metadata = { title: `Starta mötet – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/styrelse/moten/[meetingId]/skriv">;

// Starta mötet (TJ, 2026-12-25): a screen of its own where whoever keeps the
// minutes writes during the meeting, point by point or as free text, and adds
// decisions as they are taken. Everything is saved as it is typed; decisions
// land in Beslut at once, tied to the meeting.
export default function WriteMinutesPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <WriteMinutes params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function WriteMinutes({ params, searchParams }: Props) {
  const { clubId, meetingId } = await params;
  const query = await searchParams;
  const { supabase, access } = await requireBoard(clubId, { boardOnly: true });
  const meeting = (await loadMeetings(supabase, clubId)).find((m) => m.id === meetingId);
  if (!meeting) notFound();
  const [agenda, decisions, people] = await Promise.all([
    loadAgenda(supabase, meetingId),
    loadDecisions(supabase, clubId, { meetingId }),
    loadMemberNames(supabase, clubId),
  ]);
  if (!access.board) notFound();
  const step = query.steg === "finskriv" ? "review" : query.steg === "klar" ? "end" : "write";
  return (
    <Writer
      clubId={clubId}
      meeting={{
        id: meeting.id,
        title: meeting.title,
        date: longDate(meeting.heldOn),
        mode: meeting.minutesMode,
        freeNotes: meeting.freeNotes ?? "",
        minutesDone: meeting.minutesDone,
        body: MEETING_TYPES[meeting.kind].body,
      }}
      points={agenda.map((i) => ({ id: i.id, title: i.title, notes: i.notes ?? "", guide: i.guide, boardOnly: i.boardOnly }))}
      decisions={decisions.map((d) => ({ id: d.id, itemId: d.agendaItemId, text: d.text, ownerId: d.ownerId, dueOn: d.dueOn }))}
      people={people.map((p) => ({ userId: p.userId, name: p.name }))}
      startStep={step}
    />
  );
}
