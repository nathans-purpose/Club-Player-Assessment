import Link from "next/link";
import type { ReactNode } from "react";
import { cashByMonth, sponsorYear } from "@/lib/board/finance";
import { biggestDeviations, budgetTotals, expectedShare, kronor, MONTHS_SHORT, shortDate } from "@/lib/board/model";
import { openPayments } from "@/lib/board/plans";
import type { FinanceHome, MarketingHome, MedicalHome, RecruitmentHome } from "@/lib/home/role-data";
import { BLOCK_LABELS, bestPost, blockCounts, loadWatch, paymentsToBook, returning, squadAttendance } from "@/lib/home/roles";
import { t } from "@/lib/i18n";
import { addDays, dayLabel, localDate, localTime, POST_KIND_COPY, whenLabel } from "@/lib/marketing/model";
import { POSITION_GROUP_LABELS } from "@/lib/playing-idea/attributes";
import { AVAILABILITY_LABELS } from "@/lib/staff-tabs/fitness";
import { ASSIGNMENT_KIND_LABELS, isLate, PRIORITY_LABELS, shortDay, STATE_LABELS } from "@/lib/staff-tabs/assignments";
import { SCOUT_STATUS_LABELS } from "@/lib/staff-tabs/scouting";
import { FitList } from "../ekonomi/budget-fold";
import { NewEntry } from "../ekonomi/entry-form";
import { financeHref } from "../ekonomi/finance-nav";
import { Meter, Spark } from "../ekonomi/overview";
import { AvailabilityBoard } from "./availability-board";
import { Big, Card, Empty, TileEmpty } from "./cards";
import { initialName, Mini, MiniBar, MiniHead, MiniList, MiniRow, MiniTags } from "./mini";

// The roles' own cards on Hem (TJ, 2026-12-25). Each is a small version of a
// page the role works with and leads there: Ekonomi for the Ekonom,
// Marknadsföring for the Marknadsansvarig, Träning › Tillgänglighet for the
// Medicinskt ansvarig and Scouting for the recruitment team.

const row =
  "-mx-1.5 flex min-h-9 items-center gap-3 rounded-lg px-1.5 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
const badge = "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold";
const red = `${badge} bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] text-danger`;
const quiet = `${badge} bg-surface-muted text-muted`;
const button =
  "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-primary px-3 text-sm font-semibold text-on-primary hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const tkr = (n: number) => `${n < 0 ? "−" : ""}${Math.round(Math.abs(n) / 1000)} tkr`;

/** A list that shows the rows that fit and scrolls inside the card for the rest. */
function Scroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul
      className="-mx-1 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
      tabIndex={0}
      aria-label={label}
    >
      {children}
    </ul>
  );
}

// ===========================================================================
// Ekonom
// ===========================================================================

function financeFacts(data: FinanceHome, today: string) {
  const { budget, plans, range, year, startMonth } = data;
  const open = openPayments(plans, budget.entries, range);
  const months = cashByMonth(budget.entries, budget.lines, year, startMonth, budget.openingBalance, today, open);
  const cashNow = months.filter((m) => m.balance !== null).at(-1)?.balance ?? budget.openingBalance ?? 0;
  return { open, months, cashNow };
}

export function CashCard({ clubId, data, today }: { clubId: string; data: FinanceHome; today: string }) {
  const { months, cashNow } = financeFacts(data, today);
  const totals = budgetTotals(data.budget.lines);
  const end = months.at(-1)?.projected ?? null;
  const hasBudget = data.budget.lines.length > 0;
  return (
    <Card
      title={t("home.cash.title", "Kassan")}
      href={financeHref(clubId, "kassa", data.year)}
      linkLabel={t("home.cash.link", "Kassan")}
      icon="finance"
      compact={
        <Mini>
          <MiniHead value={tkr(cashNow)} tone={cashNow < 0 ? "text-danger" : "text-primary-ink"} label={t("home.cash.now", "i kassan nu")} />
          {hasBudget && (
            <div className="flex min-h-0 flex-1 flex-col [&>span]:min-h-0 [&_text]:hidden">
              <Spark
                points={months.map((m) => m.balance)}
                labels={months.map((m) => MONTHS_SHORT[m.month - 1].slice(0, 1).toUpperCase())}
                base={0}
                fill
                ahead={months.some((m) => m.planned.length > 0) ? months.map((m) => m.projected) : undefined}
                label={t("home.cash.chart", "Kassan efter varje månad, streckat framåt")}
              />
            </div>
          )}
        </Mini>
      }
    >
      {!hasBudget ? (
        <Empty info={t("home.cash.none.info", "Lägg in den under Ekonomi.")}>{t("home.cash.none.short", "Ingen budget för året ännu.")}</Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
            <Big value={<span className={cashNow < 0 ? "text-danger" : "text-primary-ink"}>{kronor(cashNow)}</span>} label={t("home.cash.now", "i kassan nu")} />
            <Big value={kronor(totals.income)} label={t("home.cash.in", "in hittills i år")} />
            <Big value={kronor(totals.expense)} label={t("home.cash.out", "ut hittills i år")} />
            {end !== null && <Big value={kronor(end)} label={t("home.cash.end", "vid årets slut, om det planerade kommer")} />}
          </div>
          <Spark
            points={months.map((m) => m.balance)}
            labels={months.map((m) => MONTHS_SHORT[m.month - 1])}
            base={0}
            fill
            ahead={months.some((m) => m.planned.length > 0) ? months.map((m) => m.projected) : undefined}
            label={t("home.cash.chart", "Kassan efter varje månad, streckat framåt")}
          />
        </>
      )}
    </Card>
  );
}

export function ToBookCard({ clubId, data, today }: { clubId: string; data: FinanceHome; today: string }) {
  const { open } = financeFacts(data, today);
  const { due, soon } = paymentsToBook(open, today);
  const href = financeHref(clubId, "poster", data.year);
  const item = (p: (typeof due)[number], late: boolean) => (
    <li key={`${p.planId}-${p.index}`}>
      <Link href={href} className={row}>
        <span className={`num w-14 shrink-0 text-xs ${late ? "text-danger" : "text-muted"}`}>{shortDate(p.date, today)}</span>
        <span className="min-w-0 flex-1 truncate">{p.description}</span>
        <span className={`num whitespace-nowrap ${p.kind === "income" ? "text-primary-ink" : ""}`}>{kronor(p.kind === "income" ? p.amount : -p.amount, { sign: true })}</span>
      </Link>
    </li>
  );
  return (
    <Card
      title={t("home.toBook.title", "Att bokföra")}
      href={href}
      linkLabel={t("home.toBook.link", "Poster")}
      icon="finance"
      compact={
        due.length + soon.length === 0 ? (
          <TileEmpty>{t("home.toBook.tileNone", "Inget att bokföra")}</TileEmpty>
        ) : (
          <Mini>
            <MiniHead value={due.length} tone={due.length ? "text-danger" : ""} label={t("home.toBook.tileDue", "har förfallit")} />
            <MiniList label={t("home.toBook.title", "Att bokföra")}>
              {[...due.map((p) => ({ p, late: true })), ...soon.map((p) => ({ p, late: false }))].map(({ p, late }) => (
                <MiniRow key={`${p.planId}-${p.index}`} lead={shortDate(p.date)} end={tkr(p.kind === "income" ? p.amount : -p.amount)} endTone={p.kind === "income" ? "text-primary-ink" : "text-foreground"}>
                  <span className={late ? "text-danger" : ""}>{p.description}</span>
                </MiniRow>
              ))}
            </MiniList>
          </Mini>
        )
      }
    >
      <div className="flex items-baseline gap-4">
        <Big value={<span className={due.length ? "text-danger" : ""}>{due.length}</span>} label={t("home.toBook.due", "har förfallit")} />
        <Big value={soon.length} label={t("home.toBook.soon", "inom två veckor")} />
      </div>
      {due.length + soon.length === 0 ? (
        <Empty>{t("home.toBook.none", "Inga återkommande betalningar att bokföra just nu.")}</Empty>
      ) : (
        <Scroll label={t("home.toBook.title", "Att bokföra")}>
          {due.map((p) => item(p, true))}
          {soon.map((p) => item(p, false))}
        </Scroll>
      )}
    </Card>
  );
}

export function DeviationsCard({ clubId, data }: { clubId: string; data: FinanceHome }) {
  const { budget, startMonth } = data;
  const totals = budgetTotals(budget.lines);
  const expected = expectedShare(budget.actualThrough, startMonth);
  const deviations = biggestDeviations(budget.lines, expected, 5);
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const href = financeHref(clubId, "budget", data.year);
  return (
    <Card
      title={t("home.deviations.title", "Budget mot utfall")}
      shortTitle={t("home.deviations.short", "Budget")}
      href={href}
      linkLabel={t("home.deviations.link", "Budget")}
      icon="finance"
      compact={
        budget.lines.length ? (
          <Mini>
            <MiniMeterRow label={t("board.finance.incomeCap", "Intäkter")} value={pct(totals.income, totals.incomeBudget)} />
            <MiniMeterRow label={t("board.finance.expenseCap", "Kostnader")} value={pct(totals.expense, totals.expenseBudget)} />
            <MiniList label={t("home.deviations.most", "Avviker mest")}>
              {deviations.map((d) => (
                <MiniRow key={d.id} end={`${d.diff >= 0 ? "+" : "−"}${tkr(Math.abs(d.diff))}`} endTone={d.good ? "text-primary-ink" : "text-danger"}>
                  {d.name}
                </MiniRow>
              ))}
            </MiniList>
          </Mini>
        ) : (
          <TileEmpty>{t("home.finance.tileNone", "Ingen budget än")}</TileEmpty>
        )
      }
    >
      {budget.lines.length === 0 ? (
        <Empty>{t("home.deviations.none", "Ingen budget för året ännu.")}</Empty>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Meter label={t("board.finance.incomeCap", "Intäkter")} value={pct(totals.income, totals.incomeBudget)} />
            <Meter label={t("board.finance.expenseCap", "Kostnader")} value={pct(totals.expense, totals.expenseBudget)} />
          </div>
          <p className="text-xs font-medium text-muted">{t("home.deviations.most", "Avviker mest")}</p>
          {deviations.length === 0 ? (
            <p className="text-sm text-muted">{t("home.deviations.calm", "Alla rader följer budgeten.")}</p>
          ) : (
            <Scroll label={t("home.deviations.most", "Avviker mest")}>
              {deviations.map((d) => (
                <li key={d.id}>
                  <Link href={`${financeHref(clubId, "poster", data.year)}&rad=${d.id}`} className={row}>
                    <span className="min-w-0 flex-1 truncate">{d.name}</span>
                    <span className={`num whitespace-nowrap ${d.good ? "text-primary-ink" : "text-danger"}`}>
                      {kronor(Math.abs(d.diff))} {d.diff >= 0 ? t("board.finance.over", "över") : t("board.finance.under", "under")}
                    </span>
                  </Link>
                </li>
              ))}
            </Scroll>
          )}
        </>
      )}
    </Card>
  );
}

/** Intäkter 64 %, with its bar: Ekonomi's meter, small. */
function MiniMeterRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex shrink-0 flex-col gap-0.5">
      <span className="flex justify-between gap-1 text-[11px] leading-tight">
        <span className="text-muted">{label}</span>
        <span className="num">{value} %</span>
      </span>
      <span className="block h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </span>
    </div>
  );
}

export function SponsorsCard({ clubId, data, today }: { clubId: string; data: FinanceHome; today: string }) {
  const years = data.sponsors.map((s) => ({ ...s, y: sponsorYear(s, data.budget.entries, data.year, data.startMonth, today) }));
  const unpaid = years.filter((r) => r.y.left > 0).sort((a, b) => b.y.left - a.y.left);
  const renew = years.filter((r) => r.y.endsSoon);
  const left = unpaid.reduce((s, r) => s + r.y.left, 0);
  const href = financeHref(clubId, "sponsorer", data.year);
  return (
    <Card
      title={t("home.sponsors.title", "Sponsorer")}
      href={href}
      linkLabel={t("home.sponsors.link", "Sponsorer")}
      icon="finance"
      compact={
        data.sponsors.length ? (
          <Mini>
            <MiniHead value={tkr(left)} label={t("home.sponsors.tileLeft", "kvar att få in")} />
            <MiniList label={t("home.sponsors.title", "Sponsorer")}>
              {renew.map((r) => (
                <MiniRow key={`r-${r.id}`} end={t("home.sponsors.renewShort", "Förnya")} endTone="text-danger">
                  {r.name}
                </MiniRow>
              ))}
              {years
                .filter((r) => !r.y.endsSoon)
                .map((r) => (
                  <li key={`u-${r.id}`} className="grid shrink-0 grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-1.5 py-0.5 text-[11px] leading-tight">
                    <span className="truncate">{r.name}</span>
                    <span className="block h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${r.y.agreed > 0 ? Math.min(100, (r.y.paid / r.y.agreed) * 100) : 0}%` }} />
                    </span>
                  </li>
                ))}
            </MiniList>
          </Mini>
        ) : (
          <TileEmpty>{t("home.sponsors.tileNone", "Inga sponsorer än")}</TileEmpty>
        )
      }
    >
      {data.sponsors.length === 0 ? (
        <Empty>{t("home.sponsors.none", "Inga sponsoravtal ännu.")}</Empty>
      ) : (
        <>
          <div className="flex items-baseline gap-4">
            <Big value={kronor(left)} label={t("home.sponsors.left", "obetalt i år")} />
            <Big value={renew.length} label={t("home.sponsors.renew", "avtal att förnya")} />
          </div>
          <Scroll label={t("home.sponsors.title", "Sponsorer")}>
            {renew.map((r) => (
              <li key={`r-${r.id}`}>
                <Link href={href} className={row}>
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className={red}>
                    {t("home.sponsors.renewOn", "Förnya")} {r.endsOn ? shortDate(r.endsOn, today) : ""}
                  </span>
                </Link>
              </li>
            ))}
            {unpaid.map((r) => (
              <li key={`u-${r.id}`}>
                <Link href={href} className={row}>
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="num whitespace-nowrap text-xs text-muted">
                    {kronor(r.y.paid)} {t("board.finance.of", "av")} {kronor(r.y.agreed)}
                  </span>
                </Link>
              </li>
            ))}
          </Scroll>
        </>
      )}
    </Card>
  );
}

export function EntriesCard({ clubId, data, today }: { clubId: string; data: FinanceHome; today: string }) {
  const { budget } = data;
  const kindOf = new Map(budget.lines.map((l) => [l.id, l.kind]));
  const lineName = new Map(budget.lines.map((l) => [l.id, l.name]));
  const href = financeHref(clubId, "poster", data.year);
  return (
    <Card
      title={t("home.entries.title", "Senaste poster")}
      shortTitle={t("home.entries.short", "Poster")}
      href={href}
      linkLabel={t("home.entries.link", "Alla poster")}
      icon="finance"
      compact={
        budget.entries.length ? (
          <MiniList label={t("home.entries.title", "Senaste poster")}>
            {budget.entries.slice(0, 15).map((e) => {
              const value = kindOf.get(e.lineId) === "expense" ? -e.amount : e.amount;
              return (
                <MiniRow key={e.id} lead={shortDate(e.date)} end={tkr(value)} endTone={value < 0 ? "text-foreground" : "text-primary-ink"}>
                  {e.description}
                </MiniRow>
              );
            })}
          </MiniList>
        ) : (
          <TileEmpty>{t("home.entries.none", "Inga poster ännu i år.")}</TileEmpty>
        )
      }
    >
      {budget.lines.length > 0 && (
        <div className="flex">
          <NewEntry
            clubId={clubId}
            year={data.year}
            range={data.range}
            lines={budget.lines.map(({ id, kind, name }) => ({ id, kind, name }))}
            sponsors={data.sponsors.map(({ id, name }) => ({ id, name }))}
          />
        </div>
      )}
      {budget.entries.length === 0 ? (
        <Empty>{t("home.entries.none", "Inga poster ännu i år.")}</Empty>
      ) : (
        <FitList className="flex flex-1 flex-col text-sm">
          {budget.entries.slice(0, 10).map((e) => {
            const value = kindOf.get(e.lineId) === "expense" ? -e.amount : e.amount;
            return (
              <li key={e.id} className="grid shrink-0 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-2 border-t border-border py-1.5 first:border-t-0">
                <span className="num text-xs text-muted">{shortDate(e.date, today)}</span>
                <span className="min-w-0">
                  <span className="block truncate">{e.description}</span>
                  <span className="block truncate text-xs text-muted">{lineName.get(e.lineId)}</span>
                </span>
                <span className={`num whitespace-nowrap ${value < 0 ? "" : "text-primary-ink"}`}>{kronor(value, { sign: true })}</span>
              </li>
            );
          })}
        </FitList>
      )}
    </Card>
  );
}

// ===========================================================================
// Marknadsansvarig
// ===========================================================================

const STATUS_COPY = {
  draft: { label: "Utkast", className: quiet },
  scheduled: { label: "Planerat", className: `${badge} bg-[color-mix(in_srgb,var(--primary)_18%,var(--surface))] text-primary-ink` },
  published: { label: "Publicerat", className: `${badge} bg-[color-mix(in_srgb,var(--scale-high)_30%,var(--surface))] text-primary-ink` },
  failed: { label: "Misslyckades", className: red },
} as const;

const POST_DOT = { draft: "bg-border", scheduled: "bg-primary", published: "bg-scale-high", failed: "bg-scale-low" } as const;

export function PostsCard({ base, data, now }: { base: string; data: MarketingHome; now: Date }) {
  const href = `${base}/marknadsforing`;
  const days = Array.from({ length: 7 }, (_, i) => addDays(data.monday, i));
  const today = localDate(now);
  const dayOf = (p: MarketingHome["week"][number]) => localDate(new Date(p.publishedAt ?? p.scheduledAt ?? p.createdAt));
  const planned = data.week.filter((p) => p.status === "scheduled").length;
  const drafts = data.week.filter((p) => p.status === "draft").length;
  const published = data.week.filter((p) => p.status === "published").length;
  return (
    <Card
      title={t("home.posts.title", "Veckans inlägg")}
      shortTitle={t("home.posts.short", "Inlägg")}
      href={`${href}/planerat`}
      linkLabel={t("home.posts.link", "Planerat")}
      icon="marketing"
      compact={
        <Mini>
          <MiniHead value={data.week.length} label={t("home.posts.tileSplit", "{p} planerade, {d} utkast").replace("{p}", String(planned)).replace("{d}", String(drafts))} />
          <ol className="grid shrink-0 grid-cols-7 gap-0.5" aria-hidden="true">
            {days.map((d) => (
              <li key={d} className={`flex min-h-7 flex-col items-center gap-0.5 rounded-md py-0.5 ${d === today ? "bg-[color-mix(in_srgb,var(--primary)_14%,transparent)]" : "bg-surface-muted"}`}>
                <span className={`text-[9px] leading-none ${d === today ? "font-semibold text-primary-ink" : "text-muted"}`}>{dayLabel(d).slice(0, 1)}</span>
                <span className="flex flex-wrap justify-center gap-px">
                  {data.week
                    .filter((p) => dayOf(p) === d)
                    .map((p) => (
                      <span key={p.id} className={`size-1.5 rounded-full ${POST_DOT[p.status]}`} />
                    ))}
                </span>
              </li>
            ))}
          </ol>
          <MiniList label={t("home.posts.title", "Veckans inlägg")}>
            {data.week.map((p) => (
              <MiniRow key={p.id} lead={dayLabel(dayOf(p)).slice(0, 3)} end={STATUS_COPY[p.status].label} endTone={p.status === "failed" ? "text-danger" : "text-muted"}>
                {p.caption.split("\n")[0] || POST_KIND_COPY[p.kind].label}
              </MiniRow>
            ))}
          </MiniList>
        </Mini>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-baseline gap-5">
          <Big value={published} label={t("home.posts.published", "publicerade")} />
          <Big value={planned} label={t("home.posts.planned", "planerade")} />
          <Big value={drafts} label={t("home.posts.drafts", "utkast")} />
        </div>
        <Link href={href} className={button}>
          <span aria-hidden="true">+</span> {t("home.posts.new", "Nytt inlägg")}
        </Link>
      </div>
      <ol className="grid min-h-0 flex-1 grid-cols-7 gap-1.5" aria-label={t("home.posts.week", "Veckan, måndag till söndag")}>
        {days.map((d) => {
          const posts = data.week.filter((p) => dayOf(p) === d);
          return (
            <li key={d} className={`flex min-h-0 min-w-0 flex-col gap-1 rounded-xl p-1.5 ${d === today ? "bg-[color-mix(in_srgb,var(--primary)_12%,transparent)]" : "bg-surface-muted"}`}>
              <span className={`text-[11px] ${d === today ? "font-semibold text-primary-ink" : "text-muted"}`}>{dayLabel(d)}</span>
              <ul className="flex min-h-0 flex-col gap-1 overflow-hidden">
                {posts.map((p) => {
                  const at = p.publishedAt ?? p.scheduledAt;
                  const thumb = p.media.find((m) => m.type === "image/jpeg" && m.url);
                  return (
                    <li key={p.id}>
                      <Link
                        href={p.status === "draft" ? `${href}?inlagg=${p.id}` : `${href}/planerat`}
                        className="peek flex flex-col gap-1 rounded-lg bg-surface p-1 text-[11px] leading-tight shadow-sm"
                        data-tip={p.caption.slice(0, 80) || POST_KIND_COPY[p.kind].label}
                      >
                        {thumb?.url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- a signed storage link, not a static image
                          <img src={thumb.url} alt="" className="aspect-square w-full rounded-md object-cover max-xl:hidden" />
                        ) : null}
                        <span className="truncate">{p.caption.split("\n")[0] || POST_KIND_COPY[p.kind].label}</span>
                        <span className="flex items-center justify-between gap-1">
                          <span className="num text-muted">{at ? localTime(new Date(at)) : ""}</span>
                          <span className={`${STATUS_COPY[p.status].className} !px-1.5 !py-0 !text-[10px]`}>{STATUS_COPY[p.status].label}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export function CommentsCard({ base, data, now }: { base: string; data: MarketingHome; now: Date }) {
  const href = `${base}/marknadsforing/kommentarer`;
  return (
    <Card
      title={t("home.comments.title", "Kommentarer att svara på")}
      shortTitle={t("home.comments.short", "Kommentarer")}
      href={href}
      linkLabel={t("home.comments.link", "Kommentarer")}
      icon="marketing"
      compact={
        <Mini>
          <MiniHead value={data.openComments} tone={data.openComments ? "text-danger" : ""} label={t("home.comments.tile", "utan svar")} />
          <MiniList label={t("home.comments.short", "Kommentarer")}>
            {data.comments.map((c) => (
              <li key={c.id} className="shrink-0 border-b border-border/60 py-0.5 text-[11px] leading-tight last:border-b-0">
                <span className="block truncate font-medium">@{c.author}</span>
                <span className="block truncate text-muted">{c.body}</span>
              </li>
            ))}
          </MiniList>
        </Mini>
      }
    >
      <Big value={<span className={data.openComments ? "text-danger" : ""}>{data.openComments}</span>} label={t("home.comments.open", "kommentarer utan svar")} />
      {data.comments.length === 0 ? (
        <Empty>{t("home.comments.none", "Alla kommentarer är besvarade.")}</Empty>
      ) : (
        <Scroll label={t("home.comments.short", "Kommentarer")}>
          {data.comments.map((c) => (
            <li key={c.id}>
              <Link href={`${href}?inlagg=${c.postId}`} className={`${row} !items-start py-1`}>
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-xs text-muted">
                    <span className="truncate font-medium text-foreground">@{c.author}</span>
                    <span className="shrink-0">{whenLabel(new Date(c.commentedAt), now)}</span>
                  </span>
                  <span className="line-clamp-2 text-sm">{c.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </Scroll>
      )}
    </Card>
  );
}

export function StatsCard({ base, data, wide }: { base: string; data: MarketingHome; wide: boolean }) {
  const posts = data.stats;
  const hasReach = posts.some((p) => p.reach !== null);
  const sum = (k: "reach" | "likes" | "comments") => posts.reduce((s, p) => s + (p[k] ?? 0), 0);
  const best = bestPost(posts);
  const number = (n: number) => new Intl.NumberFormat("sv-SE").format(n);
  const max = Math.max(1, ...posts.map((p) => (hasReach ? (p.reach ?? 0) : (p.comments ?? 0))));
  return (
    <Card
      title={t("home.stats.title", "Statistik")}
      href={`${base}/marknadsforing`}
      linkLabel={t("home.stats.link", "Marknadsföring")}
      icon="marketing"
      compact={
        <Mini>
          <MiniHead value={hasReach ? number(sum("reach")) : posts.length} label={hasReach ? t("home.stats.tileReach", "nådde") : t("home.stats.tilePosts", "inlägg")} />
          {posts.length > 0 && (
            <ol className="flex min-h-5 flex-1 items-end gap-px" aria-hidden="true">
              {[...posts].reverse().map((p) => (
                <li key={p.id} className="min-w-0.5 flex-1 rounded-t-sm bg-primary" style={{ height: `${Math.max(6, ((hasReach ? (p.reach ?? 0) : (p.comments ?? 0)) / max) * 100)}%` }} />
              ))}
            </ol>
          )}
          {best && <p className="shrink-0 truncate text-[10px] leading-tight text-muted">★ {best.caption.split("\n")[0] || t("home.stats.untitled", "Inlägg utan text")}</p>}
        </Mini>
      }
    >
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
        {hasReach && <Big value={number(sum("reach"))} label={t("home.stats.reach", "nådde")} />}
        {hasReach && <Big value={number(sum("likes"))} label={t("home.stats.likes", "likes")} />}
        <Big value={number(sum("comments"))} label={t("home.stats.comments", "kommentarer")} />
        <Big value={posts.length} label={t("home.stats.posts", "inlägg")} />
      </div>
      <p className="text-xs text-muted">{t("home.stats.period", "De senaste 30 dagarna")}</p>
      {posts.length === 0 ? (
        <Empty>{t("home.stats.none", "Inget publicerat de senaste 30 dagarna.")}</Empty>
      ) : (
        <>
          {(wide || posts.length > 1) && (
            <ol className="flex min-h-12 flex-1 items-end gap-1" aria-label={hasReach ? t("home.stats.chartReach", "Hur många varje inlägg nådde, äldst först") : t("home.stats.chartComments", "Kommentarer per inlägg, äldst först")}>
              {[...posts].reverse().map((p) => {
                const v = hasReach ? (p.reach ?? 0) : (p.comments ?? 0);
                return (
                  <li
                    key={p.id}
                    className="peek min-w-1 flex-1 rounded-t-md bg-primary"
                    style={{ height: `${Math.max(6, (v / max) * 100)}%` }}
                    data-tip={`${p.caption.slice(0, 40) || "Inlägg"}: ${number(v)}`}
                  >
                    <span className="sr-only">
                      {p.caption.slice(0, 40)}: {number(v)}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {best && (
            <div className="mt-auto rounded-xl bg-surface-muted p-2.5 text-sm">
              <p className="text-xs text-muted">{t("home.stats.best", "Bästa inlägget")}</p>
              <p className="truncate font-medium">{best.caption.split("\n")[0] || t("home.stats.untitled", "Inlägg utan text")}</p>
              <p className="num text-xs text-muted">
                {hasReach && best.reach !== null ? `${number(best.reach)} ${t("home.stats.reach", "nådde")} · ` : ""}
                {best.likes !== null ? `${number(best.likes)} likes · ` : ""}
                {number(best.comments ?? 0)} {t("home.stats.comments", "kommentarer")}
              </p>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

export function SponsorNamesCard({ base, data, today }: { base: string; data: MarketingHome; today: string }) {
  const active = data.sponsors.filter((s) => !s.endsOn || s.endsOn >= today);
  return (
    <Card
      title={t("home.sponsorNames.title", "Sponsorer att synas")}
      shortTitle={t("home.sponsorNames.short", "Sponsorer")}
      href={`${base}/marknadsforing`}
      linkLabel={t("home.sponsorNames.link", "Nytt inlägg")}
      icon="marketing"
      compact={
        active.length ? (
          <MiniList label={t("home.sponsorNames.short", "Sponsorer")}>
            {active.map((s) => (
              <MiniRow key={s.id} end={s.level ?? undefined}>
                {s.name}
              </MiniRow>
            ))}
          </MiniList>
        ) : (
          <TileEmpty>{t("home.sponsorNames.none", "Klubben har inga sponsorer inlagda.")}</TileEmpty>
        )
      }
    >
      <Big value={active.length} label={t("home.sponsorNames.count", "sponsorer med avtal nu")} />
      {active.length === 0 ? (
        <Empty>{t("home.sponsorNames.none", "Klubben har inga sponsorer inlagda.")}</Empty>
      ) : (
        <Scroll label={t("home.sponsorNames.short", "Sponsorer")}>
          {active.map((s) => (
            <li key={s.id} className="flex min-h-9 items-center gap-3 border-b border-border text-sm last:border-b-0">
              <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
              {s.level && <span className={quiet}>{s.level}</span>}
            </li>
          ))}
        </Scroll>
      )}
      <p className="text-xs text-muted">{t("home.sponsorNames.note", "Bara namnen. Belopp och avtal finns hos styrelsen.")}</p>
    </Card>
  );
}

// ===========================================================================
// Medicinskt ansvarig
// ===========================================================================

const AVAIL_ORDER = { unavailable: 0, limited: 1, available: 2 } as const;
const AVAIL_CHIP = {
  unavailable: "bg-[color-mix(in_srgb,var(--scale-low)_26%,var(--surface))] text-danger",
  limited: "bg-[color-mix(in_srgb,var(--scale-mid)_30%,var(--surface))]",
  available: "bg-[color-mix(in_srgb,var(--scale-high)_22%,var(--surface))]",
} as const;

export function AvailabilityCard({ base, clubId, data, canEdit }: { base: string; clubId: string; data: MedicalHome; canEdit: boolean }) {
  const unavailable = data.players.filter((p) => p.status === "unavailable").length;
  const available = data.players.filter((p) => p.status === "available").length;
  return (
    <Card
      title={t("home.availability.title", "Tillgänglighet")}
      shortTitle={t("home.availability.short", "Truppen")}
      href={`${base}/fys/tillganglighet`}
      linkLabel={t("home.availability.link", "Tillgänglighet")}
      // TJ, 2026-12-27: Tillgänglighet keeps its corner link; the rest of Hem opens on a press anywhere.
      whole={false}
      icon="training"
      compact={
        <Mini>
          <p className="flex shrink-0 items-center gap-2 text-[10px] leading-none text-muted">
            <span><span className="mr-0.5 inline-block size-1.5 rounded-full bg-scale-high" />{available}</span>
            <span><span className="mr-0.5 inline-block size-1.5 rounded-full bg-scale-mid" />{data.players.length - available - unavailable}</span>
            <span><span className="mr-0.5 inline-block size-1.5 rounded-full bg-scale-low" />{unavailable}</span>
          </p>
          <ul className="relative z-[2] flex min-h-0 flex-1 flex-wrap content-start gap-1 overflow-y-auto overscroll-contain [scrollbar-width:none]">
            {[...data.players]
              .sort((a, b) => AVAIL_ORDER[a.status] - AVAIL_ORDER[b.status])
              .map((p) => (
                <li key={p.id} className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-tight ${AVAIL_CHIP[p.status]}`}>
                  {initialName(p.name)}
                </li>
              ))}
          </ul>
        </Mini>
      }
    >
      <AvailabilityBoard
        clubId={clubId}
        canEdit={canEdit}
        players={data.players.map(({ id, name, block, status, expectedBack }) => ({ id, name, block, status, expectedBack }))}
      />
    </Card>
  );
}

export function MatchdayCard({ base, data }: { base: string; data: MedicalHome }) {
  const counts = blockCounts(data.players);
  const next = data.next;
  const ready = data.players.filter((p) => p.status === "available").length;
  return (
    <Card
      title={t("home.matchday.title", "Nästa match")}
      href={`${base}/fys/tillganglighet`}
      linkLabel={t("home.matchday.link", "Tillgänglighet")}
      icon="match"
      compact={
        <Mini>
          {next && (
            <p className="shrink-0 truncate text-[13px] font-semibold leading-tight">
              {next.opponentName}
              {next.playedOn && <span className="ml-1 text-[10px] font-normal text-muted">{dayLabel(next.playedOn)}</span>}
            </p>
          )}
          <MiniHead value={`${ready}/${data.players.length}`} label={t("home.matchday.tile", "spelbara")} />
          <ul className="flex min-h-0 flex-1 flex-col justify-around" aria-hidden="true">
            {counts.map((c) => (
              <li key={c.block ?? "none"} className="grid shrink-0 grid-cols-[2.75rem_1fr_1.5rem] items-center gap-1 text-[10px] leading-tight">
                <span className="truncate text-muted">{c.block ? BLOCK_LABELS[c.block] : t("home.matchday.noPosition", "Utan pos.")}</span>
                <MiniBar
                  parts={[
                    { n: c.available, color: "var(--scale-high)" },
                    { n: c.limited, color: "var(--scale-mid)" },
                    { n: c.unavailable, color: "var(--scale-low)" },
                  ]}
                />
                <span className="num text-right">
                  {c.available}/{c.total}
                </span>
              </li>
            ))}
          </ul>
        </Mini>
      }
    >
      {next ? (
        <div className="min-w-0">
          <div className="truncate text-lg font-semibold leading-tight">{next.opponentName}</div>
          <div className="text-[13px] text-muted">
            {next.playedOn ? dayLabel(next.playedOn) : t("home.matchday.noDate", "datum ej satt")} · {ready}{" "}
            {t("home.matchday.ready", "spelbara av")} {data.players.length}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">{t("home.matchday.none", "Ingen kommande match inlagd.")}</p>
      )}
      <ul className="flex flex-col gap-1.5" aria-label={t("home.matchday.blocks", "Spelbara per lagdel")}>
        {counts.map((c) => (
          <li key={c.block ?? "none"} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-2 text-sm">
            <span className="truncate">{c.block ? BLOCK_LABELS[c.block] : t("home.matchday.noPosition", "Utan pos.")}</span>
            <span className="flex h-2.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
              {c.total > 0 && (
                <>
                  <span className="h-full bg-scale-high" style={{ width: `${(c.available / c.total) * 100}%` }} />
                  <span className="h-full bg-scale-mid" style={{ width: `${(c.limited / c.total) * 100}%` }} />
                  <span className="h-full bg-scale-low" style={{ width: `${(c.unavailable / c.total) * 100}%` }} />
                </>
              )}
            </span>
            <span className="num text-right">
              {c.available}
              <span className="text-muted">/{c.total}</span>
              <span className="sr-only">
                {" "}
                {t("home.matchday.srLimited", "spelbara, {l} osäkra, {u} borta").replace("{l}", String(c.limited)).replace("{u}", String(c.unavailable))}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ReturningCard({ base, data, today }: { base: string; data: MedicalHome; today: string }) {
  const list = returning(data.players);
  return (
    <Card
      title={t("home.returning.title", "Förväntas tillbaka")}
      shortTitle={t("home.returning.short", "Tillbaka")}
      href={`${base}/fys/tillganglighet`}
      linkLabel={t("home.returning.link", "Tillgänglighet")}
      icon="training"
      compact={
        list.length ? (
          <MiniList label={t("home.returning.title", "Förväntas tillbaka")}>
            {list.map((p) => (
              <MiniRow key={p.id} dot={p.status === "unavailable" ? "var(--scale-low)" : "var(--scale-mid)"} end={p.expectedBack ? shortDate(p.expectedBack) : "?"}>
                {initialName(p.name)}
              </MiniRow>
            ))}
          </MiniList>
        ) : (
          <TileEmpty>{t("home.returning.tileNone", "Alla spelbara")}</TileEmpty>
        )
      }
    >
      {list.length === 0 ? (
        <Empty>{t("home.returning.none", "Alla spelare är spelbara.")}</Empty>
      ) : (
        <Scroll label={t("home.returning.title", "Förväntas tillbaka")}>
          {list.map((p) => (
            <li key={p.id} className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border py-1.5 text-sm last:border-b-0">
              <span className="min-w-0">
                <span className="block truncate">{p.name}</span>
                <span className="block text-xs text-muted">
                  {AVAILABILITY_LABELS[p.status]}
                  {p.since ? ` ${t("home.returning.since", "sedan")} ${shortDate(p.since, today)}` : ""}
                </span>
              </span>
              <span className={p.expectedBack ? `${badge} bg-surface-muted` : quiet}>
                {p.expectedBack ? shortDate(p.expectedBack, today) : t("home.returning.unknown", "Okänt")}
              </span>
            </li>
          ))}
        </Scroll>
      )}
    </Card>
  );
}

export function LoadCard({ base, data, wide }: { base: string; data: MedicalHome; wide: boolean }) {
  const watch = loadWatch(data.players);
  const attendance = squadAttendance(data.players);
  return (
    <Card
      title={t("home.load.title", "Belastning")}
      href={`${base}/fys`}
      linkLabel={t("home.load.link", "Träning")}
      icon="training"
      compact={
        <Mini>
          <MiniHead value={attendance === null ? "–" : `${Math.round(attendance * 100)} %`} label={t("home.load.tile", "närvaro")} />
          {watch.length === 0 ? (
            <TileEmpty>{t("home.load.none.short", "Ingen sticker ut.")}</TileEmpty>
          ) : (
            <MiniList label={t("home.load.watch", "Håll koll på")}>
              {watch.map((p) => (
                <MiniRow
                  key={p.id}
                  dot={p.flag === "high" ? "var(--scale-low)" : "var(--scale-mid)"}
                  end={p.flag === "high" ? t("home.load.highShort", "Mycket") : t("home.load.lowShort", "Låg närvaro")}
                  endTone={p.flag === "high" ? "text-danger" : "text-muted"}
                >
                  {initialName(p.name)}
                </MiniRow>
              ))}
            </MiniList>
          )}
        </Mini>
      }
    >
      <div className="flex items-baseline gap-5">
        <Big value={attendance === null ? "–" : `${Math.round(attendance * 100)} %`} label={t("home.load.attendance", "närvaro, 4 veckor")} />
        <Big value={data.sessions} label={t("home.load.sessions", "pass")} />
        <Big value={<span className={watch.length ? "text-danger" : ""}>{watch.length}</span>} label={t("home.load.watchCount", "att hålla koll på")} />
      </div>
      {watch.length === 0 ? (
        <Empty info={t("home.load.none.info", "Belastningen räknas från närvaron och matchutvärderingarna.")}>{t("home.load.none.short", "Ingen sticker ut.")}</Empty>
      ) : (
        <Scroll label={t("home.load.watch", "Håll koll på")}>
          {watch.map((p) => (
            <li key={p.id} className={`grid shrink-0 items-center gap-2 border-b border-border py-1.5 text-sm last:border-b-0 ${wide ? "grid-cols-[minmax(0,1fr)_7rem_7rem_auto]" : "grid-cols-[minmax(0,1fr)_auto]"}`}>
              <span className="truncate">{p.name}</span>
              {wide && (
                <span className="num text-xs text-muted">
                  {p.matches} {t("home.load.matchesShort", "matcher")}, {p.minutes} min
                </span>
              )}
              {wide && <span className="num text-xs text-muted">{p.attendance === null ? "–" : `${Math.round(p.attendance * 100)} %`} {t("home.load.present", "närvaro")}</span>}
              <span className={p.flag === "high" ? red : `${badge} bg-[color-mix(in_srgb,var(--scale-mid)_30%,var(--surface))]`}>
                {p.flag === "high" ? t("home.load.high", "Spelar mycket") : t("home.load.low", "Låg närvaro")}
              </span>
            </li>
          ))}
        </Scroll>
      )}
    </Card>
  );
}

// ===========================================================================
// Rekryteringsteamet
// ===========================================================================

const STEPS = ["target", "watching", "found"] as const;
const green = `${badge} bg-[color-mix(in_srgb,var(--scale-high)_24%,var(--surface))] text-primary-ink`;

type MyAssignment = RecruitmentHome["myAssignments"]["open"][number];

/** Mina uppdrag (TJ, 2026-12-25 late): what I should do, for whom and by when. */
export function AssignmentsCard({ base, data, today }: { base: string; data: RecruitmentHome; today: string }) {
  const href = `${base}/scouting/uppdrag`;
  const { open, toDistribute, free, done } = data.myAssignments;
  const todo = open.length + toDistribute.length;
  const sections: { key: string; label: string; items: MyAssignment[]; state: string; tone: string }[] = [
    { key: "distribute", label: t("home.assignments.distribute", "Att fördela"), items: toDistribute, state: STATE_LABELS.toDistribute, tone: red },
    { key: "open", label: t("home.assignments.open", "Att göra"), items: open, state: STATE_LABELS.working, tone: quiet },
    { key: "free", label: t("home.assignments.free", "Ledigt att ta"), items: free, state: STATE_LABELS.free, tone: quiet },
    { key: "done", label: t("home.assignments.done", "Klart"), items: done, state: STATE_LABELS.done, tone: green },
  ].filter((section) => section.items.length > 0);
  return (
    <Card
      title={t("home.assignments.title", "Mina uppdrag")}
      shortTitle={t("home.assignments.short", "Uppdrag")}
      href={href}
      linkLabel={t("home.assignments.link", "Uppdrag")}
      icon="scouting"
      compact={
        sections.length ? (
          <Mini>
            <MiniHead value={todo} label={t("home.assignments.tile", "att göra")} />
            <MiniList label={t("home.assignments.title", "Mina uppdrag")}>
              {sections.flatMap((section) =>
                section.items.map((a) => {
                  const late = isLate(a, today);
                  return (
                    <MiniRow
                      key={`${section.key}-${a.id}`}
                      dot={late ? "var(--scale-low)" : section.key === "done" ? "var(--scale-high)" : section.key === "distribute" ? "var(--danger)" : "var(--primary)"}
                      end={a.dueOn ? shortDay(a.dueOn) : undefined}
                      endTone={late ? "text-danger" : "text-muted"}
                    >
                      <span className={section.key === "done" ? "text-muted" : ""}>{a.title}</span>
                    </MiniRow>
                  );
                }),
              )}
            </MiniList>
          </Mini>
        ) : (
          <TileEmpty>{t("home.assignments.tileNone", "Inget att göra")}</TileEmpty>
        )
      }
    >
      {sections.length === 0 ? (
        <Empty info={t("home.assignments.none.info", "Sportchefen skickar dem under Scouting › Uppdrag.")}>{t("home.assignments.none.short", "Du har inga uppdrag just nu.")}</Empty>
      ) : (
        <div
          className="-mx-1 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
          tabIndex={0}
          aria-label={t("home.assignments.title", "Mina uppdrag")}
        >
          {sections.map((section) => (
            <section key={section.key} aria-label={section.label}>
              <p className="sticky top-0 z-[1] bg-surface/90 pt-1.5 pb-0.5 text-xs font-medium text-muted backdrop-blur-sm">{section.label}</p>
              <ul>
                {section.items.map((a) => {
                  const late = isLate(a, today);
                  return (
                    <li key={a.id}>
                      <Link href={href} className={`${row} !items-start py-1.5`}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {a.kind === "player" ? `${ASSIGNMENT_KIND_LABELS.player}: ${a.title}` : a.title}
                          </span>
                          {(a.note || a.delegateNote) && <span className="block line-clamp-2 text-xs text-muted">{a.note || a.delegateNote}</span>}
                          <span className={`block text-xs ${late ? "text-danger" : "text-muted"}`}>
                            {[
                              a.createdByName && t("home.assignments.from", "Från {name}").replace("{name}", a.createdByName),
                              a.dueOn && t("home.assignments.due", "sista dag {day}").replace("{day}", shortDay(a.dueOn)),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        {(late || section.key !== "free") && (
                          <span className={late ? red : section.tone}>{late ? t("home.assignments.late", "Sen") : section.state}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}

/**
 * Prioriteringar: the sporting director's order of positions, with how many
 * are left and how many candidates we have. Until the director has sent a
 * list, the thin positions from Kommande säsonger as before.
 */
export function PrioritiesCard({ base, data }: { base: string; data: RecruitmentHome }) {
  const tone = { short: "bg-scale-low", thin: "bg-scale-mid", ok: "bg-scale-high" } as const;
  const byGroup = new Map(data.gaps.map((g) => [g.group, g]));
  const list = data.priorityList;
  const rows = list
    ? list.priorities.flatMap((p) => {
        const g = byGroup.get(p.group);
        return g ? [{ ...g, level: p.level }] : [];
      })
    : data.gaps
        .filter((g) => g.status !== "ok")
        .sort((a, b) => a.left - a.wanted - (b.left - b.wanted))
        .map((g) => ({ ...g, level: null }));
  return (
    <Card
      title={t("home.priorities.title", "Prioriteringar")}
      shortTitle={t("home.priorities.short", "Prioriteringar")}
      href={list ? `${base}/scouting/uppdrag` : `${base}/scouting/planering`}
      linkLabel={list ? t("home.assignments.link", "Uppdrag") : t("home.needs.link", "Kommande säsonger")}
      icon="scouting"
      compact={
        rows.length ? (
          <MiniList label={t("home.priorities.short", "Prioriteringar")}>
            {rows.map((g, i) => (
              <MiniRow
                key={g.group}
                lead={list ? `${i + 1}.` : undefined}
                narrow
                dot={list ? undefined : g.status === "short" ? "var(--scale-low)" : g.status === "thin" ? "var(--scale-mid)" : "var(--scale-high)"}
                end={`${g.left}/${g.wanted}`}
                endTone={g.level === "urgent" ? "text-danger" : "text-muted"}
              >
                {POSITION_GROUP_LABELS[g.group]}
                {g.level === "urgent" && <span className="ml-1 text-[9px] font-semibold text-danger">{PRIORITY_LABELS.urgent}</span>}
              </MiniRow>
            ))}
          </MiniList>
        ) : (
          <TileEmpty>{t("home.needs.tileNone", "Truppen räcker")}</TileEmpty>
        )
      }
    >
      {list?.note && <p className="line-clamp-2 text-[13px] text-muted">{list.createdByName ? `${list.createdByName}: ` : ""}{list.note}</p>}
      {!list && rows.length > 0 && <p className="text-xs text-muted">{t("home.priorities.fallback", "Ingen lista från sportchefen än. Tunna positioner i truppen:")}</p>}
      {rows.length === 0 ? (
        <Empty>{t("home.needs.none", "Truppen räcker på alla positioner nästa säsong.")}</Empty>
      ) : (
        <Scroll label={t("home.priorities.short", "Prioriteringar")}>
          {rows.map((g, i) => (
            <li key={g.group} className="grid shrink-0 grid-cols-[1.1rem_minmax(0,1fr)_auto] items-center gap-2 border-b border-border py-1.5 text-sm last:border-b-0">
              {list ? (
                <span className="num text-xs text-muted">{i + 1}.</span>
              ) : (
                <span className={`size-2.5 rounded-full ${tone[g.status]}`} aria-hidden="true" />
              )}
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <span className="truncate">{POSITION_GROUP_LABELS[g.group]}</span>
                  {g.level && g.level !== "normal" && (
                    <span className={g.level === "urgent" ? red : quiet}>{PRIORITY_LABELS[g.level]}</span>
                  )}
                </span>
                <span className="block truncate text-xs text-muted">
                  {g.status === "short"
                    ? t("home.needs.short2", "{n} för få").replace("{n}", String(g.wanted - g.left))
                    : g.status === "thin"
                      ? t("home.needs.thin", "{n} äldre kan sluta").replace("{n}", String(g.older))
                      : t("home.priorities.ok", "räcker")}
                  {" · "}
                  {g.candidates} {g.candidates === 1 ? t("home.needs.candidate", "kandidat") : t("home.needs.candidates", "kandidater")}
                </span>
              </span>
              <span className="num text-right">
                {g.left}
                <span className="text-muted">/{g.wanted}</span>
              </span>
            </li>
          ))}
        </Scroll>
      )}
    </Card>
  );
}


/** Spelare vi följer. Standing (no Tabell) it lists the players; in one place it shows the counts and the latest reports. */
export function FollowedCard({ base, data, today, tall }: { base: string; data: RecruitmentHome; today: string; tall: boolean }) {
  const href = `${base}/scouting`;
  const count = (s: (typeof STEPS)[number]) => data.followed.filter((p) => p.status === s).length;
  return (
    <Card
      title={t("home.followed.title", "Spelare vi följer")}
      shortTitle={t("home.followed.short", "Vi följer")}
      href={href}
      linkLabel={t("home.scouting.link", "Scoutingtavlan")}
      icon="scouting"
      compact={
        data.followed.length ? (
          <Mini>
            <MiniTags items={STEPS.map((s) => ({ key: s, label: `${count(s)} ${SCOUT_STATUS_LABELS[s].toLowerCase()}`, tone: s === "target" ? "bg-[color-mix(in_srgb,var(--primary)_18%,var(--surface))] text-primary-ink" : undefined }))} />
            <MiniList label={t("home.followed.title", "Spelare vi följer")}>
              {STEPS.flatMap((s) =>
                data.followed
                  .filter((p) => p.status === s)
                  .map((p) => (
                    <MiniRow key={p.id} dot={s === "target" ? "var(--primary)" : s === "watching" ? "var(--scale-mid)" : "var(--border)"} end={POSITION_GROUP_LABELS[p.group]}>
                      {p.fullName}
                    </MiniRow>
                  )),
              )}
            </MiniList>
          </Mini>
        ) : (
          <TileEmpty>{t("home.followed.none", "Inga spelare på scoutingtavlan än.")}</TileEmpty>
        )
      }
    >
      <div className="flex items-baseline gap-5">
        {STEPS.map((s) => (
          <Big key={s} value={count(s)} label={SCOUT_STATUS_LABELS[s].toLowerCase()} />
        ))}
      </div>
      {!tall && data.followed.length > 0 ? (
        data.latestReports.length === 0 ? (
          <p className="text-sm text-muted">{t("home.scoutReports.none", "Inga scoutrapporter än.")}</p>
        ) : (
          <Scroll label={t("home.scoutReports.title", "Senaste scoutrapporter")}>
            {data.latestReports.slice(0, 3).map((r) => (
              <li key={r.id}>
                <Link href={`${href}/${r.playerId}`} className={`${row} !items-start py-1`}>
                  <span className="num w-14 shrink-0 pt-0.5 text-xs text-muted">{shortDate(r.watchedOn ?? r.createdAt.slice(0, 10), today)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.playerName}</span>
                    <span className="block truncate text-xs text-muted">{[r.authorName, r.summary].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </Scroll>
        )
      ) : data.followed.length === 0 ? (
        <Empty>{t("home.followed.none", "Inga spelare på scoutingtavlan än.")}</Empty>
      ) : (
        <div
          className="-mx-1 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
          tabIndex={0}
          aria-label={t("home.followed.title", "Spelare vi följer")}
        >
          {STEPS.map((s) => {
            const players = data.followed.filter((p) => p.status === s);
            if (players.length === 0) return null;
            return (
              <section key={s} aria-label={SCOUT_STATUS_LABELS[s]}>
                <p className="sticky top-0 z-[1] bg-surface/90 pt-1.5 pb-0.5 text-xs font-medium text-muted backdrop-blur-sm">{SCOUT_STATUS_LABELS[s]}</p>
                <ul>
                  {players.map((p) => (
                    <li key={p.id}>
                      <Link href={`${href}/${p.id}`} className={row}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{p.fullName}</span>
                          <span className="block truncate text-xs text-muted">
                            {[POSITION_GROUP_LABELS[p.group], p.currentClub, p.birthYear].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className={quiet}>
                          {p.reports.length} {p.reports.length === 1 ? t("home.followed.report", "rapport") : t("home.followed.reports", "rapporter")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {data.latestReports.length > 0 && (
            <section aria-label={t("home.scoutReports.title", "Senaste scoutrapporter")}>
              <p className="sticky top-0 z-[1] bg-surface/90 pt-1.5 pb-0.5 text-xs font-medium text-muted backdrop-blur-sm">
                {t("home.scoutReports.title", "Senaste scoutrapporter")}
              </p>
              <ul>
                {data.latestReports.slice(0, 3).map((r) => (
                  <li key={r.id}>
                    <Link href={`${href}/${r.playerId}`} className={`${row} !items-start py-1`}>
                      <span className="num w-14 shrink-0 pt-0.5 text-xs text-muted">{shortDate(r.watchedOn ?? r.createdAt.slice(0, 10), today)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{r.playerName}</span>
                        <span className="block line-clamp-2 text-xs text-muted">{[r.authorName, r.summary].filter(Boolean).join(" · ")}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Card>
  );
}

export function OpponentCard({ base, data, today }: { base: string; data: RecruitmentHome; today: string }) {
  const next = data.next;
  const href = `${base}/matcher/motstandare`;
  return (
    <Card
      title={t("home.opponent.title", "Nästa motståndare")}
      shortTitle={t("home.opponent.short", "Motståndare")}
      href={href}
      linkLabel={t("home.opponent.link", "Motståndare")}
      icon="match"
      compact={
        next ? (
          <Mini>
            <p className="shrink-0 truncate text-[13px] font-semibold leading-tight">{next.opponentName}</p>
            <p className="shrink-0 text-[10px] leading-tight text-muted">
              {next.playedOn ? `${dayLabel(next.playedOn)} ${shortDate(next.playedOn)}` : t("home.matchday.noDate", "datum ej satt")}
              {next.venue ? ` · ${next.venue === "home" ? t("home.opponent.home", "hemma") : t("home.opponent.away", "borta")}` : ""}
            </p>
            {data.opponentReports.length === 0 ? (
              <p className="text-[10px] text-muted">{t("home.opponent.noReportsShort", "Ingen rapport än")}</p>
            ) : (
              <MiniList label={t("home.opponent.reports", "Rapporter")}>
                {data.opponentReports.map((r) => (
                  <MiniRow key={r.id} lead={shortDate(r.playedOn)} end={r.live ? t("home.opponent.live", "Pågår") : undefined} endTone="text-danger">
                    {r.against ? `${t("home.opponent.against", "Mot")} ${r.against}` : t("home.opponent.report", "Rapport")}
                  </MiniRow>
                ))}
              </MiniList>
            )}
          </Mini>
        ) : (
          <TileEmpty>{t("home.opponent.tileNone", "Ingen match inlagd")}</TileEmpty>
        )
      }
    >
      {next ? (
        <>
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold leading-tight">{next.opponentName}</div>
            <div className="text-[13px] text-muted">
              {next.playedOn ? `${dayLabel(next.playedOn)}, ${shortDate(next.playedOn, today)}` : t("home.matchday.noDate", "datum ej satt")}
              {next.venue ? ` · ${next.venue === "home" ? t("home.opponent.home", "hemma") : t("home.opponent.away", "borta")}` : ""}
            </div>
          </div>
          {data.opponentReports.length === 0 ? (
            <p className="text-sm text-muted">{t("home.opponent.noReports", "Ingen har rapporterat om dem än.")}</p>
          ) : (
            <ul className="flex flex-col">
              {data.opponentReports.slice(0, 3).map((r) => (
                <li key={r.id}>
                  <Link href={`${href}/${r.id}`} className={row}>
                    <span className="num w-16 shrink-0 text-xs text-muted">{shortDate(r.playedOn, today)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {r.against ? `${t("home.opponent.against", "Mot")} ${r.against}` : t("home.opponent.report", "Rapport")}
                    </span>
                    {r.live && <span className={red}>{t("home.opponent.live", "Pågår")}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto flex">
            <Link href={`${href}/ny`} className={button}>
              {t("home.opponent.start", "Starta liverapport")}
              <span aria-hidden="true">›</span>
            </Link>
          </div>
        </>
      ) : (
        <Empty info={t("home.opponent.none.info", "Matcherna läggs in under Säsong.")}>{t("home.opponent.none.short", "Ingen kommande match inlagd.")}</Empty>
      )}
    </Card>
  );
}
