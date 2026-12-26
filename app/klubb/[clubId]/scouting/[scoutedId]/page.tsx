import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { ATTRIBUTES, IMPORTANCE_LABELS, POSITION_GROUP_LABELS } from "@/lib/playing-idea/attributes";
import { loadProfileOrDefault, loadScouted, requireStaffTab } from "@/lib/staff-tabs/data";
import { loadReportSide } from "@/lib/staff-tabs/report-view";
import { averageRatings, comingYears, fitPercent, FOOT_LABELS, profileAttributes } from "@/lib/staff-tabs/scouting";
import { card, tag } from "../../spelide/ui";
import { DeleteReportButton } from "./delete-report-button";
import { ReportForm } from "./report-form";
import { ScoutedEditor } from "./scouted-editor";
import { ScoutedSummary } from "./summary";

export const metadata: Metadata = { title: `Scoutad spelare – ${APP_NAME}` };

export default function ScoutedPage({ params, searchParams }: PageProps<"/klubb/[clubId]/scouting/[scoutedId]">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Scouted params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const METHOD_LABELS = { live: "På plats", video: "Video" } as const;
const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace(".", ","));

async function Scouted({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/scouting/[scoutedId]">, "params" | "searchParams">) {
  const { clubId, scoutedId } = await params;
  const { rapport } = await searchParams;
  const context = await requireStaffTab(clubId);
  if (!context?.access.scouting || !isUuid(scoutedId)) notFound();
  const [[player], profile, send] = await Promise.all([
    loadScouted(context.supabase, context.team.id, scoutedId),
    loadProfileOrDefault(context.supabase, context.team.id),
    loadReportSide(context.supabase, clubId, context.userId),
  ]);
  if (!player) notFound();
  const attrs = profileAttributes(profile[player.group]);
  const averages = averageRatings(player.reports.map((r) => r.ratings));
  const fit = fitPercent(averages, profile[player.group]);
  // The form opens your own latest report, ready to change. Reports are
  // sorted newest first; "?rapport=ny" starts a report from another match.
  // Only your own reports can be opened for editing (RLS agrees).
  const own = player.reports.filter((r) => r.authorId === context.userId);
  const editing =
    rapport === "ny" ? undefined : typeof rapport === "string" ? own.find((r) => r.id === rapport) ?? own[0] : own[0];
  const age = player.birthYear ? new Date().getFullYear() - player.birthYear : null;

  // Pressing a card shows a read-only summary on one screen; "Ändra" (any
  // ?rapport=…) opens the form.
  if (rapport === undefined) {
    return <ScoutedSummary clubId={clubId} player={player} attrs={attrs} averages={averages} fit={fit} userId={context.userId} canSend={send.side === "team"} />;
  }

  return (
    <>
      <div>
        <Link href="?" className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline">
          {t("scouting.backToSummary", "Tillbaka till sammanställningen")}
        </Link>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
          {player.fullName}
          {age !== null && age < 18 && <span className="rounded bg-scale-mid/30 px-1.5 text-sm font-bold">U18</span>}
        </h1>
        <p className="text-muted">
          {[POSITION_GROUP_LABELS[player.group], player.birthYear && `född ${player.birthYear}`, player.currentClub, player.foot && FOOT_LABELS[player.foot]]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {age !== null && age < 18 && (
          <p className="mt-2 max-w-prose rounded-lg bg-scale-mid/20 p-2 text-sm">
            {t("scouting.minor", "Spelaren är under 18. Kontakt tas via spelarens klubb och vårdnadshavare, aldrig direkt med spelaren.")}
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-6">
          <ReportForm
            key={editing?.id ?? "new"}
            clubId={clubId}
            scoutedId={player.id}
            positionLabel={POSITION_GROUP_LABELS[player.group].toLowerCase()}
            attributes={attrs.map((a) => ({ key: a.key, name: ATTRIBUTES[a.key].name, question: ATTRIBUTES[a.key].question, important: a.importance === 3 }))}
            initial={editing ?? null}
            hasOwnReports={own.length > 0}
          />
          <section aria-labelledby="reports" className={card}>
            <h2 id="reports" className="text-lg font-semibold">
              {t("scouting.reportsTitle", "Rapporter")} ({player.reports.length})
            </h2>
            {player.reports.length === 0 ? (
              <p className="text-sm text-muted">{t("scouting.noReports", "Inga rapporter än.")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {player.reports.map((r) => (
                  <li key={r.id} className="py-3 text-sm">
                    <p>
                      <b>{r.authorName}</b>
                      {[r.watchedOn, r.matchLabel, r.method && METHOD_LABELS[r.method]].filter(Boolean).map((x) => ` · ${x}`)}
                    </p>
                    {Object.keys(r.ratings).length > 0 && (
                      <p className="mt-1 text-muted">
                        {Object.entries(r.ratings)
                          .map(([k, v]) => `${ATTRIBUTES[k as keyof typeof ATTRIBUTES]?.name ?? k} ${v}`)
                          .join(" · ")}
                      </p>
                    )}
                    {r.summary && <p className="mt-1">”{r.summary}”</p>}
                    {(r.authorId === context.userId || context.role === "admin") && (
                      <div className="mt-1 flex gap-3">
                        {r.authorId === context.userId && r.id !== editing?.id && (
                          <Link href={`?rapport=${r.id}`} className="inline-flex min-h-11 items-center font-medium text-primary-ink underline">
                            {t("common.edit", "Ändra")}
                          </Link>
                        )}
                        <DeleteReportButton clubId={clubId} reportId={r.id} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="fit" className={card}>
            <h2 id="fit" className="text-lg font-semibold">
              {t("scouting.fitTitle", "Passar identiteten")}
            </h2>
            <p className="text-4xl font-extrabold text-primary-ink">{fit === null ? "–" : `${fit} %`}</p>
            <p className="text-sm text-muted">
              {player.reports.length === 1
                ? t("scouting.fitFromOne", "Från 1 rapport. Viktigt räknas dubbelt.")
                : player.reports.length
                ? t("scouting.fitFrom", "Snitt av {n} rapporter. Viktigt räknas dubbelt.").replace("{n}", String(player.reports.length))
                : t("scouting.fitNone", "Visas när någon har bedömt spelaren.")}
            </p>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="py-1">{t("scouting.attribute", "Egenskap")}</th>
                  <th scope="col" className="py-1 text-right">{t("scouting.average", "Snitt")}</th>
                </tr>
              </thead>
              <tbody>
                {attrs.map((a) => (
                  <tr key={a.key} className="border-t border-border">
                    <td className="py-1.5">
                      {ATTRIBUTES[a.key].name} <span className={tag}>{IMPORTANCE_LABELS[a.importance]}</span>
                    </td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{averages[a.key] === undefined ? "–" : fmt(averages[a.key]!)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">
              {t("scouting.profileFrom", "Egenskaperna kommer från kravprofilen i Identitet.")}{" "}
              <Link href={`/klubb/${clubId}/spelide/kravprofil`} className="underline">
                {t("scouting.profileLink", "Kravprofil")}
              </Link>
            </p>
          </section>
          <ScoutedEditor
            clubId={clubId}
            player={player}
            years={comingYears(context.season?.label ?? null)}
          />
        </div>
      </div>
    </>
  );
}
