import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Peek } from "@/components/peek";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import {
  loadAvailability,
  loadFitnessRatings,
  loadMatchesWithReports,
  loadSessions,
  loadSquad,
  requireStaffTab,
  seasonWindow,
} from "@/lib/staff-tabs/data";
import {
  ageIn,
  attendancePercent,
  daysAgo,
  AVAILABILITY_DOT,
  AVAILABILITY_LABELS,
  LOAD_LABELS,
  loads,
  QUALITIES,
  QUALITY_LABELS,
} from "@/lib/staff-tabs/fitness";
import { playingTime } from "@/lib/staff-tabs/matches";
import { card } from "../spelide/ui";

export const metadata: Metadata = { title: `Fys – ${APP_NAME}` };

export default function FitnessPage({
  params,
  searchParams,
}: PageProps<"/klubb/[clubId]/fys">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <Fitness params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Fitness({
  params,
  searchParams,
}: Pick<PageProps<"/klubb/[clubId]/fys">, "params" | "searchParams">) {
  const { clubId } = await params;
  const { period } = await searchParams;
  const recent = period !== "alla";
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const seasonStart = context.season?.startsOn ?? null;
  const range = seasonWindow(context.season, recent ? daysAgo(28) : null);
  const since = range.since;
  const squad = await loadSquad(
    context.supabase,
    context.team.id,
    context.season?.id ?? null,
  );
  const ids = squad.map((p) => p.id);
  const [sessions, ratings, availability, matches] = await Promise.all([
    loadSessions(context.supabase, context.team.id, since, range.until),
    loadFitnessRatings(context.supabase, ids),
    loadAvailability(context.supabase, ids),
    context.season
      ? loadMatchesWithReports(context.supabase, context.season.id)
      : Promise.resolve([]),
  ]);
  const time = playingTime(
    matches.flatMap((m) => (m.report ? [m.report] : [])),
  );
  const load = loads(new Map([...time].map(([id, v]) => [id, v.minutes])), ids);
  const year = new Date().getFullYear();
  const sessionIds = sessions.map((s) => s.id);
  const absentBy = new Map<string, Set<string>>();
  for (const s of sessions)
    for (const p of s.absent)
      absentBy.set(p, (absentBy.get(p) ?? new Set()).add(s.id));
  const attendance = new Map(
    ids.map((id) => [
      id,
      attendancePercent(sessionIds, absentBy.get(id) ?? new Set()),
    ]),
  );
  const known = [...attendance.values()].filter((v): v is number => v !== null);
  const availableNow = ids.filter(
    (id) => (availability.get(id) ?? "available") === "available",
  ).length;
  const high = load
    ? [...load.values()].filter((l) => l === "high").length
    : null;
  const low = load
    ? [...load.values()].filter((l) => l === "low").length
    : null;

  const closeLabel = t("home.tile.close", "Stäng");
  const dayFormat = new Intl.DateTimeFormat("sv-SE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const day = (iso: string) => dayFormat.format(new Date(`${iso}T00:00:00Z`));
  const LINK_ROW =
    "-mx-2 flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
  // Who can't play fully today, for the "Spelbara i dag" box.
  const notAvailable = squad.filter(
    (p) => (availability.get(p.id) ?? "available") !== "available",
  );

  const stat = (label: string, value: string, note?: string) => (
    <div className={`${card} max-sm:p-2`}>
      <p className="text-sm text-muted max-sm:truncate max-sm:text-[11px]">
        {label}
      </p>
      <p className="text-3xl font-bold text-primary-ink tabular-nums max-sm:text-lg">
        {value}
      </p>
      {note && <p className="text-xs text-muted max-sm:hidden">{note}</p>}
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <EditableText
              as="h1"
              className="text-2xl font-semibold"
              {...te("fitness.title", "Fys och tillgänglighet")}
            />
            <InfoTip label={t("common.aboutPage", "Om sidan")}>
              <EditableText
                as="p"
                {...te(
                  "fitness.intro",
                  "Helhetsbilden för varje spelare: om hen kan spela, hur mycket hen tränar och spelar, och den fysiska profilen.",
                )}
              />
              <p className="mt-2">
                {t(
                  "fitness.footnote",
                  "Matcher och minuter kommer från matchutvärderingarna. Snabbhet, uthållighet, styrka och kondition är fystränarens bedömning 1–10. Ålder räknas från födelseåret.",
                )}
              </p>
            </InfoTip>
          </div>
        </div>
        <nav
          aria-label={t("fitness.period", "Period för träningsnärvaro")}
          className="inline-flex overflow-hidden rounded-lg border border-border bg-surface text-sm"
        >
          <Link
            href="?"
            aria-current={recent ? "page" : undefined}
            className="min-h-11 px-3 py-3 aria-[current=page]:bg-primary aria-[current=page]:text-on-primary"
          >
            {t("fitness.period.recent", "Närvaro senaste 4 veckorna")}
          </Link>
          <Link
            href="?period=alla"
            aria-current={!recent ? "page" : undefined}
            className="min-h-11 border-l border-border px-3 py-3 aria-[current=page]:bg-primary aria-[current=page]:text-on-primary"
          >
            {t("fitness.period.all", "All närvaro")}
          </Link>
        </nav>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-4">
        <Peek
          label={`${t("fitness.stat.available", "Spelbara i dag")}: ${availableNow} av ${ids.length}`}
          title={t("fitness.stat.notAvailable", "Inte fullt spelbara i dag")}
          closeLabel={closeLabel}
          className="!rounded-[1.25rem]"
          detail={
            <>
              {notAvailable.length === 0 ? (
                <p className="text-sm text-muted">
                  {t("fitness.stat.allAvailable", "Alla är spelbara.")}
                </p>
              ) : (
                <ul className="flex flex-col">
                  {notAvailable.map((p) => {
                    const av = availability.get(p.id)!;
                    return (
                      <li
                        key={p.id}
                        className="flex min-h-9 items-center gap-2 text-sm"
                      >
                        <span
                          className={`inline-block size-2.5 rounded-full ${AVAILABILITY_DOT[av]}`}
                          aria-hidden
                        />
                        <span className="flex-1 truncate">{p.fullName}</span>
                        <span className="text-xs text-muted">
                          {AVAILABILITY_LABELS[av]}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <Link
                href={`/klubb/${clubId}/fys/tillganglighet`}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 text-sm font-semibold text-on-primary"
              >
                {t("fitness.stat.openAvailability", "Ändra tillgänglighet")}
                <span aria-hidden="true">&nbsp;›</span>
              </Link>
            </>
          }
        >
          {stat(
            t("fitness.stat.available", "Spelbara i dag"),
            `${availableNow} av ${ids.length}`,
          )}
        </Peek>
        {stat(
          t("fitness.stat.attendance", "Snitt träningsnärvaro"),
          known.length
            ? `${Math.round(known.reduce((a, b) => a + b, 0) / known.length)} %`
            : "–",
          t("fitness.stat.sessions", "{n} pass").replace(
            "{n}",
            String(sessions.length),
          ),
        )}
        {stat(
          t("fitness.stat.high", "Spelar mycket"),
          high === null ? "–" : String(high),
          t("fitness.stat.fromMatches", "från matchutvärderingarna"),
        )}
        {stat(
          t("fitness.stat.low", "Spelar lite"),
          low === null ? "–" : String(low),
          t("fitness.stat.fromMatches", "från matchutvärderingarna"),
        )}
      </div>

      <section aria-labelledby="squad" className={`${card} overflow-x-auto`}>
        <h2 id="squad" className="sr-only">
          {t("fitness.table", "Truppen")}
        </h2>
        {squad.length === 0 ? (
          <p>{t("fitness.noPlayers", "Laget har inga spelare än.")}</p>
        ) : (
          <table className="w-full min-w-[60rem] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="p-2">
                  #
                </th>
                <th scope="col" className="p-2">
                  {t("fitness.col.player", "Spelare")}
                </th>
                <th scope="col" className="p-2 text-right">
                  {t("fitness.col.age", "Ålder")}
                </th>
                <th scope="col" className="p-2">
                  {t("fitness.col.availability", "Tillgänglig")}
                </th>
                <th scope="col" className="p-2 text-right">
                  {t("fitness.col.training", "Träning")}
                </th>
                <th scope="col" className="p-2 text-right">
                  {t("fitness.col.matches", "Matcher")}
                </th>
                <th scope="col" className="p-2 text-right">
                  {t("fitness.col.minutes", "Minuter")}
                </th>
                <th scope="col" className="p-2">
                  {t("fitness.col.load", "Belastning")}
                </th>
                {QUALITIES.map((q) => (
                  <th key={q} scope="col" className="p-2 text-right">
                    {t(`fitness.quality.${q}`, QUALITY_LABELS[q])}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {squad.map((p) => {
                const av = availability.get(p.id) ?? "available";
                const att = attendance.get(p.id);
                const tm = time.get(p.id);
                const l = load?.get(p.id);
                const r = ratings.get(p.id) ?? {};
                return (
                  <tr
                    key={p.id}
                    className="whitespace-nowrap border-t border-border"
                  >
                    <td className="p-2 text-muted">{p.shirtNumber ?? ""}</td>
                    <th scope="row" className="p-2 text-left font-semibold">
                      {p.fullName}
                    </th>
                    <td className="p-2 text-right tabular-nums">
                      {ageIn(p.birthYear, year) ?? "–"}
                    </td>
                    <td className="p-2">
                      <span
                        className={`mr-1.5 inline-block size-2.5 rounded-full ${AVAILABILITY_DOT[av]}`}
                        aria-hidden
                      />
                      {AVAILABILITY_LABELS[av]}
                    </td>
                    <td className="p-1 text-right tabular-nums">
                      {att === null || att === undefined ? (
                        <span className="block p-1">–</span>
                      ) : (
                        // Opens the sessions the player missed in the period.
                        <Peek
                          label={`${p.fullName}, ${t("fitness.col.training", "Träning")}: ${att} %`}
                          title={
                            <span>
                              {p.fullName}
                              <span className="block text-xs font-normal text-muted">
                                {t(
                                  "fitness.attendance.of",
                                  "{pct} % av {n} pass",
                                )
                                  .replace("{pct}", String(att))
                                  .replace("{n}", String(sessions.length))}
                              </span>
                            </span>
                          }
                          closeLabel={closeLabel}
                          className="p-1 text-right"
                          detail={(() => {
                            const missed = sessions.filter((x) =>
                              x.absent.includes(p.id),
                            );
                            return (
                              <div>
                                <p className="mb-1 text-xs font-medium text-muted">
                                  {t(
                                    "fitness.attendance.missed",
                                    "Missade pass",
                                  )}
                                </p>
                                {missed.length === 0 ? (
                                  <p className="text-sm text-muted">
                                    {t(
                                      "fitness.attendance.missedNone",
                                      "Inga, hen var med på alla.",
                                    )}
                                  </p>
                                ) : (
                                  <ul className="flex flex-col">
                                    {missed.map((x) => (
                                      <li key={x.id}>
                                        <Link
                                          href={`/klubb/${clubId}/fys/narvaro?pass=${x.id}`}
                                          className={LINK_ROW}
                                        >
                                          <span className="first-letter:uppercase">
                                            {day(x.heldOn)}
                                          </span>
                                          <span
                                            aria-hidden="true"
                                            className="text-muted"
                                          >
                                            ›
                                          </span>
                                        </Link>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            );
                          })()}
                        >
                          {att} %
                          <span
                            className="peek-bar ml-2 inline-block h-1.5 w-12 overflow-hidden rounded bg-surface-muted align-middle"
                            aria-hidden
                          >
                            <span
                              className="block h-full bg-primary"
                              style={{ width: `${att}%` }}
                            />
                          </span>
                        </Peek>
                      )}
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {tm?.matches ?? 0}
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {tm?.minutes ?? 0}
                    </td>
                    <td className="p-2">
                      {l ? (
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs font-bold ${
                            l === "high"
                              ? "bg-scale-low/25"
                              : l === "low"
                                ? "bg-surface-muted"
                                : "bg-scale-high/25"
                          }`}
                        >
                          {LOAD_LABELS[l]}
                        </span>
                      ) : (
                        "–"
                      )}
                    </td>
                    {QUALITIES.map((q) => (
                      <td
                        key={q}
                        className="p-2 text-right tabular-nums"
                        title={r[q]?.testResult ?? undefined}
                      >
                        {/* A test from before this season is shown greyed until the player is tested again. */}
                        {r[q] && seasonStart && r[q].ratedOn < seasonStart ? (
                          <span
                            className="text-muted"
                            title={`Från ${r[q].ratedOn.slice(0, 4)}`}
                          >
                            {r[q].rating}
                            <span className="sr-only">
                              {" "}
                              (från {r[q].ratedOn.slice(0, 4)})
                            </span>
                          </span>
                        ) : (
                          (r[q]?.rating ?? "–")
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
