import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadMatchesWithReports, requireStaffTab } from "@/lib/staff-tabs/data";
import { OPPONENT_TYPE_LABELS, opponentTypes } from "@/lib/staff-tabs/matches";
import { card } from "../spelide/ui";

export const metadata: Metadata = { title: `Matcher – ${APP_NAME}` };

export default function MatchesPage({ params }: PageProps<"/klubb/[clubId]/matcher">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Matches params={params} />
    </Suspense>
  );
}

async function Matches({ params }: Pick<PageProps<"/klubb/[clubId]/matcher">, "params">) {
  const { clubId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const rows = context.season ? await loadMatchesWithReports(context.supabase, context.season.id) : [];
  const done = rows.filter((r) => r.report).length;

  return (
    <>
      <div>
        <EditableText as="h1" className="text-2xl font-semibold" {...te("matches.title", "Matcher")} />
        <EditableText
          as="p"
          className="mt-1 max-w-prose text-muted"
          {...te(
            "matches.intro",
            "Utvärdera varje match: vilka som spelade, hur motståndaren spelade och hur ni följde spelidén. Med tiden syns hur spelarna klarar olika sorters motstånd.",
          )}
        />
        {!context.access.writeMatches && (
          <p className="mt-2 text-sm text-muted">
            {t("matches.readOnly", "Analytiker, tränare och admins fyller i utvärderingarna. Du kan läsa dem.")}
          </p>
        )}
      </div>

      {rows.length === 0 ? (
        <div className={card}>
          <p>{t("matches.empty", "Det finns inga matcher den här säsongen än.")}</p>
          {context.season && (
            <Link className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary-ink underline" href={`/klubb/${clubId}/sasong/${context.season.id}/resultat`}>
              {t("matches.addInSeason", "Lägg in matcherna under Säsong › Resultat")}
            </Link>
          )}
        </div>
      ) : (
        <section aria-labelledby="match-list" className={card}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="match-list" className="text-lg font-semibold">
              {context.season?.label}
            </h2>
            <p className="text-sm text-muted">
              {t("matches.progress", "{done} av {total} utvärderade")
                .replace("{done}", String(done))
                .replace("{total}", String(rows.length))}
            </p>
          </div>
          <ul className="divide-y divide-border">
            {rows.map(({ match, report }) => {
              const played = match.goalsFor !== null && match.goalsAgainst !== null;
              const types = report ? opponentTypes(report.opponent) : [];
              return (
                <li key={match.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {match.round !== null && <span className="text-muted">{t("matches.round", "Omg.")} {match.round} · </span>}
                      {match.venue === "away" ? `${match.opponentName} – ${context.team.name}` : `${context.team.name} – ${match.opponentName}`}
                      {played && (
                        <span className="ml-2 tabular-nums">
                          {match.venue === "away" ? `${match.goalsAgainst}–${match.goalsFor}` : `${match.goalsFor}–${match.goalsAgainst}`}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-muted">
                      {match.playedOn ?? ""}
                      {types.length > 0 && ` · ${types.map((ty) => OPPONENT_TYPE_LABELS[ty]).join(", ")}`}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${report ? "bg-surface-muted text-primary-ink" : "bg-surface-muted text-muted"}`}
                  >
                    {report ? t("matches.status.done", "Utvärderad") : t("matches.status.todo", "Inte utvärderad")}
                  </span>
                  <Link
                    href={`/klubb/${clubId}/matcher/${match.id}`}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
                  >
                    {report || !context.access.writeMatches ? t("matches.open", "Öppna") : t("matches.evaluate", "Utvärdera")}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
