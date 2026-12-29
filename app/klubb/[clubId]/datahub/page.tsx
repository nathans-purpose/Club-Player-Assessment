import type { Metadata } from "next";
import { Suspense } from "react";
import { loadSubmittedPlayerIds, requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { t, te } from "@/lib/i18n";
import { loadOverview } from "@/lib/overview-data";
import { overviewCopy } from "./copy";
import { OverviewView } from "./overview-view";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Datahub – ${APP_NAME}` };

// Datahub, its own item in the side menu: everything the club's data says
// about the team in one place. KPIs, the lying team pitch, radar, Fakta and
// "Lag, bäst och svagast" on one screen, and a sortable table on "Data".
// (It used to be Trupp › Lagbild; /oversikt redirects here.)
// Every leader in the club sees it; only submitted assessments count.
export default function DatahubPage({ params, searchParams }: PageProps<"/klubb/[clubId]/datahub">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-3 px-4 py-3">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Overview params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Overview({ params, searchParams }: PageProps<"/klubb/[clubId]/datahub">) {
  const { clubId } = await params;
  return <OverviewKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function OverviewKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { flik } = query;
  const context = await requireClubMember(clubId);
  const { supabase, userId, club, team, season } = context;
  const title = te("datahub.title", "Datahub");

  if (!team || !season) {
    return (
      <>
        <EditableText as="h1" className="text-2xl font-bold" {...title} />
        <EditableText
          as="p"
          className="card p-4"
          {...te("players.noSeason", "Laget har ingen aktiv säsong ännu.")}
        />
      </>
    );
  }

  const [overview, mine] = await Promise.all([
    loadOverview({ ...context, team, season }),
    loadSubmittedPlayerIds(supabase, season.id, userId),
  ]);

  return (
    <OverviewView
      clubId={clubId}
      heading={{ kicker: [club.name, team.name, season.label].join(" · "), title }}
      overview={overview}
      submittedByMe={mine}
      initialTab={flik === "data" ? "data" : "overview"}
      copy={overviewCopy({ screenFriendly: club.screenFriendly })}
    />
  );
}
