import type { Metadata } from "next";
import { clubLabel } from "@/lib/club/label";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadMatchesWithReports, requireStaffTab } from "@/lib/staff-tabs/data";
import { OPPONENT_TYPE_LABELS, opponentTypes } from "@/lib/staff-tabs/matches";
import { card } from "../spelide/ui";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Matcher – ${APP_NAME}` };

export default function MatchesPage({ params }: PageProps<"/klubb/[clubId]/matcher">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Matches params={params} />
    </Suspense>
  );
}

async function Matches({ params }: Pick<PageProps<"/klubb/[clubId]/matcher">, "params">) {
  const { clubId } = await params;
  return <MatchesKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function MatchesKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const rows = context.season ? await loadMatchesWithReports(context.supabase, context.season.id) : [];
  const done = rows.filter((r) => r.report).length;

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-semibold" {...te("matches.title", "Matcher")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "matches.intro",
                "Utvärdera varje match: vilka som spelade, hur motståndaren spelade och hur ni följde identiteten. Med tiden syns hur spelarna klarar olika sorters motstånd.",
              )}
            />
          </InfoTip>
        </div>
        {!context.access.writeMatches && (
          <p className="mt-2 text-sm text-muted">
            {t("matches.readOnly", "Rekryteringsteamet, tränare och admins fyller i utvärderingarna. Du kan läsa dem.")}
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
                <li key={match.id} className="flex items-center gap-x-3 gap-y-2 py-2 sm:flex-wrap sm:gap-x-4 sm:py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-baseline gap-2 font-semibold sm:block">
                      <span className="min-w-0 truncate sm:whitespace-normal">
                        {match.round !== null && <span className="text-muted">{t("matches.round", "Omg.")} {match.round} · </span>}
                        {/* On a phone only the opponent: the other team is always yours. */}
                        <span className="sm:hidden">{match.opponentName}</span>
                        <span className="max-sm:hidden">
                          {match.venue === "away" ? `${match.opponentName} – ${clubLabel(context.club)}` : `${clubLabel(context.club)} – ${match.opponentName}`}
                        </span>
                      </span>
                      {played && (
                        <span className="shrink-0 tabular-nums sm:ml-2">
                          {match.venue === "away" ? `${match.goalsAgainst}–${match.goalsFor}` : `${match.goalsFor}–${match.goalsAgainst}`}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted sm:whitespace-normal sm:text-sm">
                      {match.playedOn ?? ""}
                      {types.length > 0 && ` · ${types.map((ty) => OPPONENT_TYPE_LABELS[ty]).join(", ")}`}
                    </p>
                  </div>
                  <span
                    className={`flex shrink-0 items-center gap-1.5 rounded-full text-xs font-semibold sm:bg-surface-muted sm:px-2 sm:py-0.5 ${report ? "text-primary-ink" : "text-muted"}`}
                  >
                    <span
                      className={`size-2 rounded-full sm:hidden ${report ? "bg-primary" : "border border-muted"}`}
                      aria-hidden="true"
                    />
                    <span className="max-sm:sr-only">
                      {report ? t("matches.status.done", "Utvärderad") : t("matches.status.todo", "Inte utvärderad")}
                    </span>
                  </span>
                  <Link
                    href={`/klubb/${clubId}/matcher/${match.id}`}
                    className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-border px-3 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink max-sm:px-0"
                  >
                    <span className="max-sm:sr-only">
                      {report || !context.access.writeMatches ? t("matches.open", "Öppna") : t("matches.evaluate", "Utvärdera")}
                    </span>
                    <span className="sm:hidden" aria-hidden="true">
                      ›
                    </span>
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
