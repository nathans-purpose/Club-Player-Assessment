import type { Metadata } from "next";
import { Suspense } from "react";
import { loadSubmittedPlayerIds, requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { t, te } from "@/lib/i18n";
import { loadOverview } from "@/lib/overview-data";
import { TruppTabs } from "../trupp-tabs";
import { overviewCopy } from "./copy";
import { OverviewView } from "./overview-view";

export const metadata: Metadata = { title: `Lagbild – ${APP_NAME}` };

// Lagbild, under Trupp: KPIs, the team pitch, radar, Fakta and
// "Lag, bäst och svagast" on the first tab, and a sortable table on "Data".
// Every leader in the club sees it; only submitted assessments count.
// (It used to be the start page; Hem now holds a short summary instead.)
export default function OverviewPage({ params, searchParams }: PageProps<"/klubb/[clubId]/oversikt">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <TruppTabs />
      <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Overview params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Overview({ params, searchParams }: PageProps<"/klubb/[clubId]/oversikt">) {
  const { clubId } = await params;
  const { flik } = await searchParams;
  const context = await requireClubMember(clubId);
  const { supabase, userId, club, team, season } = context;
  const title = te("squad.picture.title", "Lagbild");

  if (!team || !season) {
    return (
      <>
        <EditableText as="h1" className="text-2xl font-bold" {...title} />
        <EditableText
          as="p"
          className="rounded-lg border border-border bg-surface p-4"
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
