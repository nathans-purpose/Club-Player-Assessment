import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { TruppTabs } from "../../../trupp-tabs";
import { PlayerAbsenceHistory } from "../content";

export const metadata: Metadata = { title: `Frånvarohistorik – ${APP_NAME}` };

// One player's absence history under Trupp; the page is in ../content.tsx.
export default function PlayerAbsenceHistoryPage({ params }: PageProps<"/klubb/[clubId]/trupp/franvarohistorik/[playerId]">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-4 px-4 py-6">
      <TruppTabs />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/klubb/[clubId]/trupp/franvarohistorik/[playerId]">, "params">) {
  const { clubId, playerId } = await params;
  return <PlayerAbsenceHistory clubId={clubId} playerId={playerId} base="trupp/franvarohistorik" />;
}
