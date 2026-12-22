import type { Metadata } from "next";
import { Suspense } from "react";
import { loadMyStatuses, loadPlayers, requireClubMember } from "@/lib/assessment/data";
import { type AssessmentStatus, leaderProgress } from "@/lib/calc";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { t, te } from "@/lib/i18n";
import { loadOverview } from "@/lib/overview-data";
import { TruppTabs } from "../trupp-tabs";
import { overviewCopy } from "./copy";
import { OverviewView } from "./overview-view";

export const metadata: Metadata = { title: `Lagbild – ${APP_NAME}` };

// Lagbild, Trupp's first page: KPIs, the lying team pitch, radar, Fakta and
// "Lag, bäst och svagast" on one screen, and a sortable table on "Data".
// A search box assesses players from here, without going via Bedöm spelare.
// Every leader in the club sees it; only submitted assessments count.
export default function OverviewPage({ params, searchParams }: PageProps<"/klubb/[clubId]/oversikt">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3">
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
  const { supabase, userId, role, club, team, season } = context;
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

  const [overview, players, statusOf] = await Promise.all([
    loadOverview({ ...context, team, season }),
    loadPlayers(supabase, team.id),
    loadMyStatuses(supabase, season.id, userId),
  ]);
  const withStatus = (status: AssessmentStatus) => [...statusOf].filter(([, s]) => s === status).map(([id]) => id);
  const mine = withStatus("submitted");
  const progress = leaderProgress(
    players.map((p) => p.id),
    mine,
    withStatus("skipped"),
  );

  return (
    <OverviewView
      clubId={clubId}
      heading={{ kicker: [club.name, team.name, season.label].join(" · "), title }}
      overview={overview}
      submittedByMe={mine}
      initialTab={flik === "data" ? "data" : "overview"}
      copy={overviewCopy({ screenFriendly: club.screenFriendly })}
      assess={{
        players: players.map((p) => ({
          id: p.id,
          shirtNumber: p.shirtNumber,
          fullName: p.fullName,
          status: statusOf.get(p.id) ?? "none",
        })),
        done: progress.done,
        total: progress.total,
        addHref: role === "admin" ? `/kom-igang/${clubId}/spelare` : null,
      }}
    />
  );
}
