import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadButtons, OPPONENTS_DENIED, requireOpponentScouting } from "@/lib/opponent-scouting/context";
import { loadReport, loadUpcomingMatches } from "@/lib/opponent-scouting/data";
import { card } from "../../../../spelide/ui";
import { LiveReport } from "../../live-report";

/** Saves itself on every tap, so it is never kept in the browser: coming back always shows the latest (lib/supabase/visited-pages.ts). */
export const unstable_dynamicStaleTime = 0;

export const metadata: Metadata = { title: `Livrapport – ${APP_NAME}` };

export default function LiveOpponentReportPage({ params }: PageProps<"/klubb/[clubId]/matcher/motstandare/[reportId]/live">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Live params={params} />
    </Suspense>
  );
}

async function Live({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/motstandare/[reportId]/live">, "params">) {
  const { clubId, reportId } = await params;
  if (!isUuid(reportId)) notFound();
  const context = await requireOpponentScouting(clubId);
  if (!context) notFound();
  if (context === "denied") return <p className={card}>{t("opponents.denied", OPPONENTS_DENIED)}</p>;
  const [report, buttons, upcoming] = await Promise.all([
    loadReport(context.supabase, context.team.id, reportId),
    loadButtons(context),
    loadUpcomingMatches(context.supabase, context.season?.id ?? null),
  ]);
  // A report that has not reached the server yet is still on the phone: the
  // component picks it up from there.
  return (
    <LiveReport
      clubId={clubId}
      reportId={reportId}
      initial={report}
      teamButtons={buttons.team}
      playerButtons={buttons.player}
      upcoming={upcoming}
      today={new Date().toISOString().slice(0, 10)}
    />
  );
}
