import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadAvailability, loadMatchesWithReports, loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { MatchReportForm } from "./match-report-form";

export const metadata: Metadata = { title: `Matchutvärdering – ${APP_NAME}` };

export default function MatchReportPage({ params }: PageProps<"/klubb/[clubId]/matcher/[matchId]">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <MatchReport params={params} />
    </Suspense>
  );
}

async function MatchReport({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/[matchId]">, "params">) {
  const { clubId, matchId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context?.season || !isUuid(matchId)) notFound();
  const rows = await loadMatchesWithReports(context.supabase, context.season.id);
  const index = rows.findIndex((r) => r.match.id === matchId);
  if (index < 0) notFound();
  const { match, report } = rows[index];
  // A new evaluation starts from the latest earlier one's line-up.
  const previous = rows
    .slice(0, index)
    .reverse()
    .find((r) => r.report)?.report;
  const squad = await loadSquad(context.supabase, context.team.id, context.season.id);
  const availability = await loadAvailability(context.supabase, squad.map((p) => p.id));
  const home = match.venue !== "away";
  const title = home ? `${context.team.name} – ${match.opponentName}` : `${match.opponentName} – ${context.team.name}`;
  const score =
    match.goalsFor === null || match.goalsAgainst === null
      ? null
      : home
        ? `${match.goalsFor}–${match.goalsAgainst}`
        : `${match.goalsAgainst}–${match.goalsFor}`;

  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/matcher`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline">
          {t("matches.back", "Alla matcher")}
        </Link>
        <h1 className="text-2xl font-semibold">
          {match.round !== null && `${t("matches.roundLong", "Omgång")} ${match.round} · `}
          {title}
          {score && <span className="ml-2 tabular-nums">{score}</span>}
        </h1>
        <p className="mt-1 max-w-prose text-muted">
          {report
            ? t("matches.form.introSaved", "Resultatet kommer från Säsong › Resultat. Ändra och spara när du vill.")
            : previous
              ? t("matches.form.introPrefilled", "Laguppställningen är förifylld från förra utvärderade matchen, så du ändrar bara det som skiljer.")
              : t("matches.form.intro", "Resultatet kommer från Säsong › Resultat. Fyll i det du hann se, allt är valfritt.")}
        </p>
      </div>
      <MatchReportForm
        clubId={clubId}
        matchId={matchId}
        readOnly={!context.access.writeMatches}
        initial={report}
        previousPlayers={report ? null : (previous?.players ?? null)}
        squad={squad.map((p) => ({
          id: p.id,
          name: p.fullName,
          number: p.shirtNumber,
          unavailable: availability.get(p.id) === "unavailable",
          limited: availability.get(p.id) === "limited",
        }))}
      />
    </>
  );
}
