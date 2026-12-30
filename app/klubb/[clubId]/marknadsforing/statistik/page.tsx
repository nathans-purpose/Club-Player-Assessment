import Link from "next/link";
import { Suspense } from "react";
import { InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { loadPublishedSince, refreshStats, requireMarketing } from "@/lib/marketing/data";
import { POST_KIND_COPY, whenLabel } from "@/lib/marketing/model";
import { engagementRate, interactions, PERIODS, periodOf, periodStart, STAT_HINTS, STAT_KEYS, STAT_LABELS, type StatKey, totals } from "@/lib/marketing/stats";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

type Props = PageProps<"/klubb/[clubId]/marknadsforing/statistik">;

// Statistik (TJ, 2026-12-25): likes, comments, shares and saves in one
// place, for the last 7, 30 or 90 days, and post by post with a bar for
// what people did with each. In test mode the numbers are made up.
export default function StatsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Stats params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const fmt = (n: number | null) => (n === null ? "–" : n.toLocaleString("sv-SE"));

function firstLine(text: string): string {
  const line = text.split("\n")[0].replace(/#[\p{L}\p{N}_]+/gu, "").trim() || "Utan text";
  return line.length > 44 ? `${line.slice(0, 42).trimEnd()} …` : line;
}

async function Stats({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <StatsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function StatsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { supabase } = await requireMarketing(clubId);
  const period = periodOf(query.dagar);
  await refreshStats(supabase, clubId);
  const posts = await loadPublishedSince(supabase, clubId, periodStart(period));
  const sum = totals(posts.map((p) => p.stats));
  const anyTest = posts.some((p) => p.test);
  const most = Math.max(1, ...posts.map((p) => interactions(p.stats)));
  const base = `/klubb/${clubId}/marknadsforing`;
  const columns: StatKey[] = ["likes", "comments", "shares", "saves", "reach"];

  return (
    <section className="card flex min-h-0 flex-1 flex-col gap-4 p-4 @4xl:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label={t("marketing.stats.period", "Period")} className="inline-flex gap-1 rounded-full bg-surface-muted p-1">
          {PERIODS.map((d) => (
            <Link
              key={d}
              href={`${base}/statistik${d === 30 ? "" : `?dagar=${d}`}`}
              aria-current={d === period ? "page" : undefined}
              className={`inline-flex min-h-9 items-center rounded-full px-3 text-sm font-semibold ${
                d === period ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground"
              }`}
            >
              {t("marketing.stats.days", "{n} dagar").replace("{n}", String(d))}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted">
          {t("marketing.stats.count", "{n} publicerade inlägg").replace("{n}", String(posts.length))}
        </p>
        {anyTest && (
          <span className="ml-auto inline-flex min-h-8 items-center rounded-full bg-[color-mix(in_srgb,var(--scale-mid)_22%,var(--surface))] px-3 text-xs font-semibold">
            {t("marketing.stats.test", "Testsiffror: påhittade tills Instagram är kopplat")}
          </span>
        )}
      </div>

      <ul aria-label={t("marketing.stats.totals", "Totalt under perioden")} className="grid auto-rows-fr grid-cols-2 gap-3 @xl:grid-cols-3 @5xl:grid-cols-6">
        {STAT_KEYS.map((k) => (
          <li key={k} className="flex flex-col justify-between gap-1 rounded-xl border border-border bg-surface px-4 py-3" title={STAT_HINTS[k]}>
            <span className="text-xs font-semibold tracking-wide text-muted uppercase">{STAT_LABELS[k]}</span>
            <span className="text-2xl font-bold tabular-nums">{fmt(sum[k])}</span>
          </li>
        ))}
      </ul>

      {posts.length === 0 ? (
        <InfoLine
          className="text-sm text-muted"
          text={t("marketing.stats.none.short", "Inga publicerade inlägg under perioden.")}
          info={t("marketing.stats.none.info", "Siffrorna kommer när något är publicerat.")}
        />
      ) : (
        <div className="min-h-0 flex-1">
          <table className="w-full table-fixed border-separate border-spacing-y-1 text-sm">
            <caption className="sr-only">{t("marketing.stats.perPost", "Inlägg för inlägg")}</caption>
            <thead>
              <tr className="text-left text-xs font-semibold text-muted">
                <th scope="col" className="w-[34%] px-2 py-1 font-semibold @max-3xl:w-[55%]">
                  {t("marketing.stats.post", "Inlägg")}
                </th>
                <th scope="col" className="px-2 py-1 font-semibold">
                  {t("marketing.stats.interactions", "Interaktioner")}
                </th>
                {columns.map((k) => (
                  <th key={k} scope="col" className={`w-[9%] px-2 py-1 text-right font-semibold @max-3xl:hidden`}>
                    {STAT_LABELS[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => {
                const total = interactions(p.stats);
                const rate = engagementRate(p.stats);
                return (
                  <tr key={p.id} className="bg-surface">
                    <th scope="row" className="rounded-l-lg px-2 py-1.5 text-left font-normal">
                      <Link href={`${base}/kommentarer?inlagg=${p.id}`} className="flex min-w-0 items-center gap-2 hover:underline">
                        <span className="size-9 shrink-0 overflow-hidden rounded-md bg-surface-muted">
                          {p.media[0]?.url && p.media[0].type === "image/jpeg" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.media[0].url} alt="" className="size-full object-cover" />
                          ) : null}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{firstLine(p.caption)}</span>
                          <span className="block truncate text-xs text-muted">
                            {POST_KIND_COPY[p.kind].label} · {p.publishedAt ? whenLabel(new Date(p.publishedAt)) : ""}
                          </span>
                        </span>
                      </Link>
                    </th>
                    <td className="px-2 py-1.5 @max-3xl:rounded-r-lg">
                      <div
                        className="flex items-center gap-2"
                        title={`${total.toLocaleString("sv-SE")} interaktioner${rate !== null ? `, ${rate.toLocaleString("sv-SE")} % av dem som nåddes` : ""}`}
                      >
                        <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                          <span className="block h-full rounded-full bg-primary" style={{ width: `${(total / most) * 100}%` }} />
                        </span>
                        <span className="w-12 text-right font-semibold tabular-nums">{total.toLocaleString("sv-SE")}</span>
                      </div>
                    </td>
                    {columns.map((k, i) => (
                      <td
                        key={k}
                        className={`px-2 py-1.5 text-right tabular-nums ${i === columns.length - 1 ? "rounded-r-lg" : ""} @max-3xl:hidden`}
                      >
                        {fmt(p.stats?.[k] ?? null)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-auto text-xs text-muted">
        {t(
          "marketing.stats.note",
          "Interaktioner är likes, kommentarer, delningar och sparade tillsammans. Siffrorna hämtas från Instagram när sidan öppnas, högst varje halvtimme. En story har bara siffror under sina 24 timmar.",
        )}
      </p>
    </section>
  );
}
