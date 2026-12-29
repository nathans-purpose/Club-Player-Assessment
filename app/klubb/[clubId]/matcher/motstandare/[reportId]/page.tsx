import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { OPPONENTS_DENIED, requireOpponentScouting } from "@/lib/opponent-scouting/context";
import { loadReport } from "@/lib/opponent-scouting/data";
import { isMenuItemOff } from "@/lib/settings/features";
import { requireStaffTab } from "@/lib/staff-tabs/data";
import { loadReportSide } from "@/lib/staff-tabs/report-view";
import { card } from "../../../spelide/ui";
import { ReportView } from "./report-view";
import { SendInMessage } from "../../../meddelanden/send-link";

/** Saves itself on every tap, so it is never kept in the browser: coming back always shows the latest (lib/supabase/visited-pages.ts). */
export const unstable_dynamicStaleTime = 0;

export const metadata: Metadata = { title: `Motståndarrapport – ${APP_NAME}` };

export default function OpponentReportPage({ params }: PageProps<"/klubb/[clubId]/matcher/motstandare/[reportId]">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/motstandare/[reportId]">, "params">) {
  const { clubId, reportId } = await params;
  if (!isUuid(reportId)) notFound();
  const context = await requireOpponentScouting(clubId);
  if (!context) notFound();
  if (context === "denied") return <p className={card}>{t("opponents.denied", OPPONENTS_DENIED)}</p>;
  const report = await loadReport(context.supabase, context.team.id, reportId);
  if (!report) notFound();
  // The recruitment team sends a finished report on to the sporting director (Scouting › Rapporter).
  const staff = await requireStaffTab(clubId);
  const send = staff ? await loadReportSide(context.supabase, clubId, staff.userId) : null;
  const sendHref =
    staff?.access.scouting && send?.side === "team" && !isMenuItemOff("scouting", context.club.features)
      ? `/klubb/${clubId}/scouting/rapporter?typ=opponent&motstandare=${reportId}`
      : null;
  const linked = report.head.matchId
    ? (await context.supabase.from("season_matches").select("id, round").eq("id", report.head.matchId).maybeSingle()).data
    : null;
  return (
    <>
      <div className="-mb-3 flex justify-end">
        <SendInMessage clubId={clubId} attach={`opponent:${reportId}`} />
      </div>
      <ReportView clubId={clubId} head={report.head} events={report.events} linked={linked} sendHref={sendHref} />
    </>
  );
}
