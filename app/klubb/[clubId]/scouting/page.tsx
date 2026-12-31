import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { isUuid } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { POSITION_GROUP_LABELS, POSITION_GROUPS, isPositionGroup } from "@/lib/playing-idea/attributes";
import { loadProfileOrDefault, loadScouted, requireStaffTab } from "@/lib/staff-tabs/data";
import {
  averageRatings,
  fitPercent,
  FOOT_LABELS,
  isArchived,
  SCOUT_ARCHIVE_AFTER_MONTHS,
  SCOUT_STATUS_LABELS,
  SCOUT_STATUSES,
} from "@/lib/staff-tabs/scouting";
import { NewScoutedForm } from "./new-scouted-form";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Scouting – ${APP_NAME}` };

export default function ScoutingPage({ params, searchParams }: PageProps<"/klubb/[clubId]/scouting">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Scouting params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const U18_AGE = 18;

async function Scouting({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/scouting">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <ScoutingKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function ScoutingKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { position, sparad, uppdrag } = query;
  const context = await requireStaffTab(clubId);
  if (!context?.access.scouting) notFound();
  await context.supabase.rpc("purge_closed_scouted_players", { p_team_id: context.team.id });
  const [all, profile, { data: club }, { data: forAssignment }] = await Promise.all([
    loadScouted(context.supabase, context.team.id),
    loadProfileOrDefault(context.supabase, context.team.id),
    context.supabase.from("clubs").select("scout_keep_months").eq("id", clubId).maybeSingle(),
    // "Föreslå spelare" from a player-type assignment.
    typeof uppdrag === "string" && isUuid(uppdrag)
      ? context.supabase
          .from("scout_assignments")
          .select("id, title, position_group")
          .eq("id", uppdrag)
          .eq("team_id", context.team.id)
          .eq("kind", "profile")
          .in("status", ["new", "active"])
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const scoutKeepMonths = (club?.scout_keep_months as number | null) ?? 24;
  const filter = isPositionGroup(position) ? position : null;
  const now = new Date();
  const shown = filter ? all.filter((p) => p.group === filter) : all;
  // Closed a year ago or more: kept in the archive, off the board.
  const archived = shown.filter((p) => isArchived(p, now));
  const players = shown.filter((p) => !isArchived(p, now));
  const year = now.getFullYear();
  const saved = typeof sparad === "string" ? all.find((p) => p.id === sparad) : undefined;
  const keepYears = (scoutKeepMonths / 12).toLocaleString("sv-SE", { maximumFractionDigits: 1 });

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-semibold" {...te("scouting.title", "Scouting")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "scouting.intro",
                "Spelare utanför truppen som ni har sett under säsongen. Varje spelare jämförs med kravprofilen för sin position, så det syns vem som passar identiteten.",
              )}
            />
            <p className="mt-2">
              {t(
                "scouting.privacy",
                "Bara det som behövs sparas: namn, födelseår, klubb, position och fot. Inga kontaktuppgifter, personnummer eller bilder. Spelare under 18 märks U18: kontakt tas alltid via klubben och vårdnadshavare, aldrig direkt med spelaren.",
              )}
            </p>
          </InfoTip>
        </div>
      </div>

      {saved && (
        <p role="status" className="card border-primary p-3 text-sm font-medium" data-testid="scouting-saved">
          {t("scouting.saved", "Sparat: {name}").replace("{name}", saved.fullName)}
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3 max-sm:gap-2">
        {/* One row that scrolls sideways on a phone, instead of three rows of chips. */}
        <nav
          aria-label={t("scouting.filter", "Filtrera på position")}
          className="flex flex-wrap gap-1 max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-4 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-2.25rem),transparent)] max-sm:[scrollbar-width:none]"
        >
          {[null, ...POSITION_GROUPS].map((g) => (
            <Link
              key={g ?? "all"}
              href={g ? `?position=${g}` : "?"}
              aria-current={filter === g ? "page" : undefined}
              className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-border bg-surface px-3 text-sm aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-on-primary"
            >
              {g ? POSITION_GROUP_LABELS[g] : t("scouting.filter.all", "Alla positioner")}
            </Link>
          ))}
        </nav>
        <NewScoutedForm
          key={forAssignment?.id ?? "new"}
          clubId={clubId}
          assignment={
            forAssignment
              ? {
                  id: forAssignment.id as string,
                  title: forAssignment.title as string,
                  group: isPositionGroup(forAssignment.position_group) ? forAssignment.position_group : null,
                }
              : null
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {SCOUT_STATUSES.map((status) => {
          const column = players.filter((p) => p.status === status);
          return (
            <section key={status} aria-labelledby={`col-${status}`} className="min-w-0 rounded-xl bg-surface-muted p-2">
              <h2 id={`col-${status}`} className="flex justify-between px-2 py-1 text-xs font-medium text-muted">
                <span>{SCOUT_STATUS_LABELS[status]}</span>
                <span>{column.length}</span>
              </h2>
              <ul className="flex flex-col gap-2">
                {column.map((p) => {
                  const fit = fitPercent(averageRatings(p.reports.map((r) => r.ratings)), profile[p.group]);
                  const age = p.birthYear ? year - p.birthYear : null;
                  // Newest report with a comment: shown on the card itself.
                  const comment = p.reports.find((r) => r.summary);
                  return (
                    <li key={p.id}>
                      <Link
                        href={`/klubb/${clubId}/scouting/${p.id}`}
                        className={`block card p-3 text-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary-ink ${p.id === saved?.id ? "border-primary" : ""}`}
                      >
                        <span className="flex items-center gap-2 font-semibold">
                          {p.fullName}
                          {age !== null && age < U18_AGE && (
                            <span className="rounded bg-scale-mid/30 px-1.5 text-xs font-bold">U18</span>
                          )}
                        </span>
                        <span className="block text-muted max-sm:truncate">
                          {[
                            POSITION_GROUP_LABELS[p.group],
                            p.birthYear && `${t("scouting.born", "född")} ${p.birthYear}`,
                            p.currentClub,
                            p.foot && FOOT_LABELS[p.foot].toLowerCase(),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <span className="mt-2 flex items-center gap-2 text-xs text-muted">
                          {t("scouting.fit", "Passar identiteten")}
                          <span className="h-1.5 flex-1 overflow-hidden rounded bg-surface-muted" aria-hidden>
                            <span className="block h-full bg-primary" style={{ width: `${fit ?? 0}%` }} />
                          </span>
                          <b className="text-primary-ink">{fit === null ? "–" : `${fit} %`}</b>
                        </span>
                        <span className="mt-1 block text-xs text-muted">
                          {p.reports.length === 1
                            ? t("scouting.oneReport", "1 rapport")
                            : t("scouting.reports", "{n} rapporter").replace("{n}", String(p.reports.length))}
                          {p.targetYear && ` · ${t("scouting.targetFor", "mål")} ${p.targetYear}`}
                          {p.status === "closed" && p.closedReason && ` · ${p.closedReason}`}
                        </span>
                        {comment && (
                          <span className="mt-2 block border-t border-border pt-2 text-xs">
                            <span className="line-clamp-3">”{comment.summary}”</span>
                            <span className="mt-0.5 block text-muted">{comment.authorName}</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {status === "closed" && (
                <p className="px-2 py-2 text-xs text-muted">
                  {t(
                    "scouting.archiveNote",
                    "Efter {months} månader flyttas avslutade spelare till arkivet.",
                  ).replace("{months}", String(SCOUT_ARCHIVE_AFTER_MONTHS))}
                </p>
              )}
            </section>
          );
        })}
      </div>

      {archived.length > 0 && (
        <details className="card p-3 text-sm" data-testid="scouting-archive">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold">
            <span>
              {t("scouting.archive", "Arkiv")} <span className="font-normal text-muted">{archived.length}</span>
            </span>
            <span className="text-xs font-normal text-muted">
              {t("scouting.archiveKeep", "Sparas i {years} år efter att spelaren avslutades").replace("{years}", keepYears)}
            </span>
          </summary>
          <ul className="mt-2 divide-y divide-border">
            {archived.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/klubb/${clubId}/scouting/${p.id}`}
                  className="flex min-h-11 flex-wrap items-center gap-x-3 py-1 hover:text-primary-ink"
                >
                  <span className="font-medium">{p.fullName}</span>
                  <span className="text-muted">
                    {[
                      POSITION_GROUP_LABELS[p.group],
                      p.currentClub,
                      p.closedAt && `${t("scouting.closedOn", "avslutad")} ${p.closedAt.slice(0, 7)}`,
                      p.closedReason,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

    </>
  );
}
