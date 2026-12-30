import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadSponsors } from "@/lib/board/data";
import { sponsorYear, type SponsorStatus } from "@/lib/board/finance";
import { kronor, shortDate } from "@/lib/board/model";
import { InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { NewEntry } from "../entry-form";
import { SponsorButton } from "../finance-forms";
import { FinanceNav, loadFinanceYear } from "../finance-nav";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Sponsorer – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/ekonomi/sponsorer">;

const STATUS: Record<Exclude<SponsorStatus, "outside">, { label: string; className: string }> = {
  paid: { label: "Betalt", className: "bg-[color-mix(in_srgb,var(--scale-high)_30%,var(--surface))] text-primary-ink" },
  partly: { label: "Delvis betalt", className: "bg-[color-mix(in_srgb,var(--scale-mid)_32%,var(--surface))] text-[#6b5310] dark:text-[#f1d48a]" },
  unpaid: { label: "Inte betalt", className: "bg-surface-muted text-muted" },
};

const primaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

// Sponsorer (TJ, 2026-12-25): the club's sponsor agreements, what each has
// paid this year and what is still to come, and which agreements end soon.
// A payment is an entry that names its sponsor.
export default function SponsorsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Sponsors params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Sponsors({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <SponsorsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function SponsorsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const f = await loadFinanceYear(clubId, query.ar);
  const { budget, year, startMonth, today } = f;
  const sponsors = await loadSponsors(f.supabase, clubId);
  const rows = sponsors
    .map((s) => ({ ...s, y: sponsorYear(s, budget.entries, year, startMonth, today) }))
    .sort((a, b) => Number(b.y.status !== "outside") - Number(a.y.status !== "outside") || b.y.agreed - a.y.agreed || a.name.localeCompare(b.name, "sv"));
  const agreed = rows.reduce((s, r) => s + r.y.agreed, 0);
  const paid = rows.reduce((s, r) => s + r.y.paid, 0);
  const left = rows.reduce((s, r) => s + r.y.left, 0);
  const ending = rows.filter((r) => r.y.endsSoon);
  const entryLines = budget.lines.map(({ id, kind, name }) => ({ id, kind, name }));
  const sponsorLine = budget.lines.find((l) => l.kind === "income" && /sponsor/i.test(l.name))?.id ?? "";
  const options = sponsors.map(({ id, name }) => ({ id, name }));

  return (
    <section
      aria-label={`${t("board.finance.viewSponsors", "Sponsorer")} ${f.yearLabel}`}
      className="card finance-fit flex min-h-0 flex-1 flex-col gap-4 p-5 pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FinanceNav
          clubId={clubId}
          year={year}
          years={f.years}
          startMonth={startMonth}
          current="sponsorer"
          entryCount={budget.entries.length}
          hasBudget={budget.lines.length > 0}
        />
        <SponsorButton clubId={clubId} className={primaryButton}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          {t("board.finance.newSponsor", "Ny sponsor")}
        </SponsorButton>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Stat label={`${t("board.finance.agreed", "Avtalat")} ${f.yearLabel}`} value={kronor(agreed)} big />
        <Stat label={t("board.finance.paid", "Betalt")} value={kronor(paid)} tone="text-primary-ink" />
        <Stat label={t("board.finance.left", "Kvar att få in")} value={kronor(left)} />
        <Stat
          label={t("board.finance.endingSoon", "Avtal som går ut snart")}
          value={String(ending.length)}
          tone={ending.length ? "text-danger" : ""}
          extra={ending.length ? <span className="truncate font-sans text-xs text-muted">{ending.map((r) => r.name).join(", ")}</span> : null}
        />
      </dl>

      {rows.length === 0 ? (
        <InfoLine
          className="rounded-xl bg-surface-muted p-4 text-sm text-muted"
          text={t("board.finance.noSponsors.short", "Inga sponsorer ännu.")}
          info={t("board.finance.noSponsors.info", "Lägg till föreningens sponsoravtal med belopp per år och hur länge de gäller. Betalningar läggs sedan in som poster, så syns vad som är betalt och vad som är kvar.")}
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 bg-surface/95">
              <tr className="text-xs text-muted">
                <th scope="col" className="px-2 pb-2 text-left font-medium">
                  {t("board.finance.sponsor", "Sponsor")}
                </th>
                <th scope="col" className="px-2 pb-2 text-right font-medium">
                  {t("board.finance.perYear", "Per år")}
                </th>
                <th scope="col" className="w-[26%] px-2 pb-2 text-left font-medium max-md:hidden">
                  {t("board.finance.paidThisYear", "Betalt i år")}
                </th>
                <th scope="col" className="px-2 pb-2 text-right font-medium max-sm:hidden">
                  {t("board.finance.left", "Kvar att få in")}
                </th>
                <th scope="col" className="px-2 pb-2 text-left font-medium max-sm:hidden">
                  {t("board.finance.agreementEnds", "Avtalet gäller till")}
                </th>
                <th scope="col" className="px-2 pb-2">
                  <span className="sr-only">{t("board.finance.payment", "Betalning")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const share = r.y.agreed > 0 ? Math.min(1, r.y.paid / r.y.agreed) : r.y.paid > 0 ? 1 : 0;
                return (
                  <tr key={r.id} className={`border-t border-border ${r.y.status === "outside" ? "text-muted" : ""}`}>
                    <td className="px-2 py-2.5">
                      <SponsorButton
                        clubId={clubId}
                        sponsor={r}
                        className="group flex flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-primary-ink"
                      >
                        <span className="font-semibold group-hover:text-primary-ink group-hover:underline">{r.name}</span>
                        <span className="text-xs text-muted">
                          {[r.level, r.y.status === "outside" ? t("board.finance.notThisYear", "inget avtal i år") : null].filter(Boolean).join(" · ")}
                        </span>
                      </SponsorButton>
                      {/* Phone: what is paid, and its state, under the name. */}
                      {r.y.status !== "outside" && (
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs sm:hidden">
                          <span className="num text-muted">
                            {kronor(r.y.paid)} {t("board.finance.of", "av")} {kronor(r.y.agreed)}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS[r.y.status].className}`}>{STATUS[r.y.status].label}</span>
                          {r.y.endsSoon && (
                            <span className="rounded-full bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] px-2 py-0.5 font-semibold text-danger">
                              {t("board.finance.renew", "Förnya")}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="num px-2 py-2.5 text-right whitespace-nowrap max-sm:hidden">{kronor(r.yearlyAmount).replace(" kr", "")}</td>
                    <td className="px-2 py-2.5 max-md:hidden">
                      <div className="flex items-center gap-2">
                        <span className="relative h-2.5 flex-1 rounded-full bg-surface-muted" aria-hidden="true">
                          <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: "var(--scale-high)" }} />
                        </span>
                        <span className="num w-20 text-right whitespace-nowrap">{kronor(r.y.paid).replace(" kr", "")}</span>
                      </div>
                    </td>
                    <td className="num px-2 py-2.5 text-right whitespace-nowrap max-sm:hidden">{r.y.left ? kronor(r.y.left).replace(" kr", "") : "–"}</td>
                    <td className="px-2 py-2.5 whitespace-nowrap max-sm:hidden">
                      <span className="flex items-center gap-2">
                        {r.endsOn ? shortDate(r.endsOn, `${r.endsOn.slice(0, 4)}-01-01`) : t("board.finance.untilFurther", "tills vidare")}
                        {r.y.endsSoon && (
                          <span className="rounded-full bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] px-2 py-0.5 text-xs font-semibold text-danger">
                            {t("board.finance.renew", "Förnya")}
                          </span>
                        )}
                        {r.y.status !== "outside" && (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[r.y.status].className}`}>{STATUS[r.y.status].label}</span>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      {budget.lines.length > 0 && r.y.left > 0 && (
                        <NewEntry
                          clubId={clubId}
                          year={year}
                          lines={entryLines}
                          range={f.range}
                          sponsors={options}
                          startSponsor={r.id}
                          startLine={sponsorLine}
                          buttonLabel={t("board.finance.payment", "Betalning")}
                          quietButton
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone = "", big = false, extra }: { label: string; value: string; tone?: string; big?: boolean; extra?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num mt-0.5 flex min-w-0 items-baseline gap-2 whitespace-nowrap ${big ? "text-3xl leading-none" : "text-xl"} ${tone}`}>
        {value}
        {extra}
      </dd>
    </div>
  );
}
