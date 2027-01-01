import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { PlayerAbsenceHistory } from "../../../trupp/franvarohistorik/content";

export const metadata: Metadata = { title: `Frånvarohistorik – ${APP_NAME}` };

// One player's absence history under Träning.
export default function FitnessPlayerAbsenceHistoryPage({ params }: PageProps<"/klubb/[clubId]/fys/franvarohistorik/[playerId]">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/klubb/[clubId]/fys/franvarohistorik/[playerId]">, "params">) {
  const { clubId, playerId } = await params;
  return <PlayerAbsenceHistory clubId={clubId} playerId={playerId} base="fys/franvarohistorik" />;
}
