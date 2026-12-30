import type { Metadata } from "next";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadTacticsPage } from "@/lib/tactics/data";
import { FeatureGate } from "../feature-gate";
import { tacticsCopy } from "./copy";
import { TacticsView } from "./tactics-view";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Taktik – ${APP_NAME}` };

// Taktik: the lineup on a pitch with a table beside it (position, role, how
// well the player suits the role, status), and a tactics board where runs,
// passes and zones are drawn step by step. Starts from the playing idea.
export default function TacticsPage({ params, searchParams }: PageProps<"/klubb/[clubId]/taktik">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-3 px-4 py-3">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <FeatureGate params={params} feature="tactics">
          <Tactics params={params} searchParams={searchParams} />
        </FeatureGate>
      </Suspense>
    </main>
  );
}

async function Tactics({ params, searchParams }: PageProps<"/klubb/[clubId]/taktik">) {
  const { clubId } = await params;
  return <TacticsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function TacticsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { flik, taktik, situation } = query;
  const context = await requireClubMember(clubId);
  const { team, season } = context;
  const copy = tacticsCopy();
  if (!team || !season) {
    return (
      <>
        <h1 className="text-xl font-bold">{copy.title}</h1>
        <p className="card p-4">
          {t("players.noSeason", "Laget har ingen aktiv säsong ännu.")}
        </p>
      </>
    );
  }
  const data = await loadTacticsPage({ ...context, team, season });
  return (
    <TacticsView
      clubId={clubId}
      {...data}
      initialTab={flik === "tavla" ? "board" : "lineup"}
      initialTacticId={typeof taktik === "string" ? taktik : null}
      initialSituationId={typeof situation === "string" ? situation : null}
      copy={copy}
    />
  );
}
