import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadButtons, OPPONENTS_DENIED, requireOpponentScouting } from "@/lib/opponent-scouting/context";
import { loadUpcomingMatches } from "@/lib/opponent-scouting/data";
import { card } from "../../../spelide/ui";
import { LiveReport } from "../live-report";

/** Saves itself on every tap, so it is never kept in the browser: coming back always shows the latest (lib/supabase/visited-pages.ts). */
export const unstable_dynamicStaleTime = 0;

export const metadata: Metadata = { title: `Ny livrapport – ${APP_NAME}` };

export default function NewOpponentReportPage({ params }: PageProps<"/klubb/[clubId]/matcher/motstandare/ny">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <NewReport params={params} />
    </Suspense>
  );
}

async function NewReport({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/motstandare/ny">, "params">) {
  const { clubId } = await params;
  const context = await requireOpponentScouting(clubId);
  if (!context) notFound();
  if (context === "denied") return <p className={card}>{t("opponents.denied", OPPONENTS_DENIED)}</p>;
  const [buttons, upcoming] = await Promise.all([
    loadButtons(context),
    loadUpcomingMatches(context.supabase, context.season?.id ?? null),
  ]);
  return (
    <LiveReport
      clubId={clubId}
      reportId={null}
      initial={null}
      teamButtons={buttons.team}
      playerButtons={buttons.player}
      upcoming={upcoming}
      today={new Date().toISOString().slice(0, 10)}
    />
  );
}
