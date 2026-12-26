import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadPlayers, requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { nextSeason } from "@/lib/season/chapter";
import { isStale } from "@/lib/staff-tabs/scouting";
import { loadScouted } from "@/lib/staff-tabs/data";
import { StartSeasonWizard } from "./wizard";

export const metadata: Metadata = { title: `Starta ny säsong – ${APP_NAME}` };

// Starta säsong: closes the current season as a chapter of its own and starts
// the next. Three short steps: what starts over and what carries over, who
// follows along (and scouted players nobody has looked at for a year), and
// the dates, which come along from this season a year later.
export default function StartSeasonPage({ params }: PageProps<"/klubb/[clubId]/ny-sasong">) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <StartSeason params={params} />
      </Suspense>
    </main>
  );
}

async function StartSeason({ params }: Pick<PageProps<"/klubb/[clubId]/ny-sasong">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  const { supabase, team, activeSeason, club } = context;
  if (!team || !activeSeason) notFound();
  const { data: allowed } =
    context.role === "admin"
      ? { data: true }
      : await supabase.rpc("has_club_permission", { p_club_id: club.id, p_permission: "start_season" });
  if (allowed !== true) notFound();

  const endsOn = activeSeason.endsOn ?? `${new Date().getFullYear()}-12-31`;
  const next = nextSeason(club.seasonFormat, club.seasonStartMonth, endsOn);
  const [players, scouted] = await Promise.all([loadPlayers(supabase, team.id), loadScouted(supabase, team.id)]);
  const now = new Date();
  const stale = scouted.filter((p) => isStale(p, now));
  const lastActivity = (p: (typeof stale)[number]) =>
    [p.updatedAt, ...p.reports.map((r) => r.createdAt)].sort().at(-1)?.slice(0, 7) ?? null;

  return (
    <StartSeasonWizard
      clubId={clubId}
      current={activeSeason.label}
      next={next.label}
      players={players.map((p) => ({ id: p.id, number: p.shirtNumber, name: p.fullName, group: p.squadGroup }))}
      stale={stale.map((p) => ({ id: p.id, name: p.fullName, group: p.group, lastSeen: lastActivity(p) }))}
      otherScouted={scouted.filter((p) => p.status !== "closed").length - stale.length}
    />
  );
}
