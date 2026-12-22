import type { Metadata } from "next";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadTacticsPage } from "@/lib/tactics/data";
import { FeatureGate } from "../feature-gate";
import { tacticsCopy } from "./copy";
import { TacticsView } from "./tactics-view";

export const metadata: Metadata = { title: `Taktik – ${APP_NAME}` };

// Taktik: the lineup on a pitch with a table beside it (position, role, how
// well the player suits the role, status), and a tactics board where runs,
// passes and zones are drawn step by step. Starts from the playing idea.
export default function TacticsPage({ params }: PageProps<"/klubb/[clubId]/taktik">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3">
      <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
        <FeatureGate params={params} feature="tactics">
          <Tactics params={params} />
        </FeatureGate>
      </Suspense>
    </main>
  );
}

async function Tactics({ params }: Pick<PageProps<"/klubb/[clubId]/taktik">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  const { team, season } = context;
  const copy = tacticsCopy();
  if (!team || !season) {
    return (
      <>
        <h1 className="text-xl font-bold">{copy.title}</h1>
        <p className="rounded-lg border border-border bg-surface p-4">
          {t("players.noSeason", "Laget har ingen aktiv säsong ännu.")}
        </p>
      </>
    );
  }
  const data = await loadTacticsPage({ ...context, team, season });
  return <TacticsView clubId={clubId} {...data} copy={copy} />;
}
