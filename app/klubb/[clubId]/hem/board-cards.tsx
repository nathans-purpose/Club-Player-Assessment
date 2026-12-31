import Link from "next/link";
import { Peek } from "@/components/peek";
import {
  type BudgetLine,
  budgetTotals,
  CALENDAR_KIND_COLORS,
  CALENDAR_KIND_LABELS,
  type CalendarKind,
  daysLabel,
  daysUntil,
  type FinancePart,
  financeParts,
  kronor,
  monthName,
  MONTHS_SHORT,
  shortDate,
  expectedShare,
  type WheelEntry,
} from "@/lib/board/model";
import { t } from "@/lib/i18n";
import { Big, Card, Empty, Legend, TileEmpty } from "./cards";
import { Mini, MiniBar, MiniHead, MiniList, MiniRow } from "./mini";

// The board's cards on Hem (TJ, 2026-12-24): small versions of Möten, Beslut,
// Årshjul and Ekonomi, and the coming dates in a wide card. Nothing new is
// shown here; each card opens its own page.

const row =
  "-mx-1.5 flex min-h-9 items-center gap-3 rounded-lg px-1.5 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/** When an entry is: the day if known, else the month. */
function when(e: Pick<WheelEntry, "date" | "exact">, today: string): string {
  return e.exact ? shortDate(e.date, today) : monthName(Number(e.date.slice(5, 7)));
}

// ---------------------------------------------------------------------------
// Möten
// ---------------------------------------------------------------------------

export type HomeMeeting = { id: string; title: string; heldOn: string; startsAt: string | null; place: string | null; minutesDone: boolean };

export function MeetingsCard({
  base,
  today,
  upcoming,
  latest,
}: {
  base: string;
  today: string;
  /** Coming meetings, nearest first. */
  upcoming: HomeMeeting[];
  /** The latest meeting held, for its minutes. */
  latest: HomeMeeting | null;
}) {
  const next = upcoming[0] ?? null;
  const href = `${base}/styrelse`;
  const line = (m: HomeMeeting) => [m.startsAt, m.place].filter(Boolean).join(" · ");
  return (
    <Card
      title={t("home.meetings.title", "Möten")}
      href={href}
      linkLabel={t("home.meetings.link", "Alla möten")}
      icon="board"
      compact={
        next || latest ? (
          <Mini>
            {next && <MiniHead value={shortDate(next.heldOn)} label={daysLabel(daysUntil(next.heldOn, today))} />}
            <MiniList label={t("home.meetings.title", "Möten")}>
              {upcoming.map((m) => (
                <MiniRow key={m.id} lead={shortDate(m.heldOn)}>
                  {m.title}
                </MiniRow>
              ))}
              {latest && (
                <MiniRow
                  lead={shortDate(latest.heldOn)}
                  end={latest.minutesDone ? t("home.meetings.minutesShort", "Prot. klart") : t("home.meetings.minutesOpenShort", "Prot. ej klart")}
                  endTone={latest.minutesDone ? "text-primary-ink" : "text-danger"}
                >
                  <span className="text-muted">{latest.title}</span>
                </MiniRow>
              )}
            </MiniList>
          </Mini>
        ) : (
          <TileEmpty>{t("home.meetings.tileNone", "Inget möte inlagt")}</TileEmpty>
        )
      }
    >
      {next ? (
        <Big
          value={shortDate(next.heldOn, today)}
          label={`${t("home.meetings.next", "nästa möte")}, ${daysLabel(daysUntil(next.heldOn, today))}`}
          hint={[next.title, line(next)].filter(Boolean).join(" · ")}
        />
      ) : (
        <Empty>{t("home.meetings.none", "Inget kommande möte inlagt.")}</Empty>
      )}
      <ul className="flex flex-col">
        {upcoming.slice(1, 3).map((m) => (
          <li key={m.id}>
            <Link href={`${href}?mote=${m.id}`} className={row}>
              <span className="num w-20 shrink-0 whitespace-nowrap">{shortDate(m.heldOn, today)}</span>
              <span className="min-w-0 flex-1 truncate">{m.title}</span>
            </Link>
          </li>
        ))}
        {latest && (
          <li>
            <Link href={`${href}?mote=${latest.id}`} className={row}>
              <span className="num w-20 shrink-0 whitespace-nowrap text-muted">{shortDate(latest.heldOn, today)}</span>
              <span className="min-w-0 flex-1 truncate">{latest.title}</span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                  latest.minutesDone ? "bg-[color-mix(in_srgb,var(--scale-high)_30%,var(--surface))] text-primary-ink" : "bg-surface-muted text-muted"
                }`}
              >
                {latest.minutesDone ? t("home.meetings.minutesDone", "Protokoll klart") : t("home.meetings.minutesOpen", "Protokoll ej klart")}
              </span>
            </Link>
          </li>
        )}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Beslut
// ---------------------------------------------------------------------------

export function DecisionsCard({
  base,
  today,
  counts,
  open,
}: {
  base: string;
  today: string;
  counts: { open: number; late: number; done: number; inProgress: number; notStarted: number };
  /** The open decisions, nearest date first. */
  open: { id: string; text: string; dueOn: string | null; late: boolean }[];
}) {
  const segments = [
    { n: counts.done, color: "var(--scale-high)", label: t("home.board.done", "klara i år") },
    { n: counts.inProgress, color: "var(--scale-mid)", label: t("home.board.inProgress", "pågår") },
    { n: counts.notStarted, color: "var(--border)", label: t("home.board.notStarted", "ej påbörjade") },
    { n: counts.late, color: "var(--scale-low)", label: t("home.board.late", "försenade") },
  ].filter((x) => x.n > 0);
  const href = `${base}/styrelse/beslut`;
  return (
    <Card
      title={t("home.decisions.title", "Beslut")}
      href={href}
      linkLabel={t("home.decisions.link", "Alla beslut")}
      icon="board"
      compact={
        <Mini>
          <MiniHead
            value={counts.open}
            label={
              counts.late > 0 ? (
                <span className="text-danger">{t("home.board.lateCount", "{n} försenade").replace("{n}", String(counts.late))}</span>
              ) : (
                t("home.board.openShort", "öppna beslut")
              )
            }
          />
          <MiniBar parts={segments} />
          {open.length === 0 ? (
            <TileEmpty>{t("home.decisions.none", "Inga öppna beslut.")}</TileEmpty>
          ) : (
            <MiniList label={t("home.decisions.title", "Beslut")}>
              {open.map((d) => (
                <MiniRow key={d.id} end={d.dueOn ? shortDate(d.dueOn) : "–"} endTone={d.late ? "text-danger" : "text-muted"} dot={d.late ? "var(--scale-low)" : "var(--scale-mid)"}>
                  {d.text}
                </MiniRow>
              ))}
            </MiniList>
          )}
        </Mini>
      }
    >
      <Big
        value={counts.open}
        label={t("home.board.open", "öppna beslut")}
        hint={counts.late > 0 ? <span className="text-danger">{t("home.board.lateCount", "{n} försenade").replace("{n}", String(counts.late))}</span> : undefined}
      />
      {segments.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
            {segments.map((x) => (
              <div key={x.label} style={{ flex: x.n, background: x.color }} />
            ))}
          </div>
          <Legend items={segments.map((x) => ({ color: x.color, label: `${x.n} ${x.label}` }))} />
        </div>
      )}
      {open.length === 0 ? (
        <Empty>{t("home.decisions.none", "Inga öppna beslut.")}</Empty>
      ) : (
        <ul className="flex flex-col">
          {open.slice(0, 3).map((d) => (
            <li key={d.id}>
              <Link href={href} className={row} title={d.text}>
                <span className="min-w-0 flex-1 truncate">{d.text}</span>
                <span className={`num shrink-0 ${d.late ? "text-danger" : "text-muted"}`}>{d.dueOn ? shortDate(d.dueOn, today) : "–"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Årshjul
// ---------------------------------------------------------------------------

export function WheelCard({ base, today, entries }: { base: string; today: string; entries: WheelEntry[] }) {
  const kinds = (Object.keys(CALENDAR_KIND_LABELS) as CalendarKind[]).filter((k) => entries.some((e) => e.kind === k));
  const soon = entries.filter((e) => daysUntil(e.date, today) <= 30).length;
  return (
    <Card
      title={t("home.wheel.title", "Årshjul")}
      href={`${base}/styrelse/arshjul`}
      linkLabel={t("home.wheel.link", "Årshjulet")}
      icon="board"
      compact={
        <Mini className="items-center justify-center">
          <div className="relative min-h-0 w-full flex-1">
            <MiniWheel entries={entries} today={today} className="absolute inset-0 size-full" />
          </div>
          <p className="shrink-0 text-[10px] leading-none text-muted">
            <span className="num font-semibold text-foreground">{soon}</span> {t("home.wheel.soonShort", "inom 30 dagar")}
          </p>
        </Mini>
      }
    >
      {entries.length === 0 ? (
        <Empty>{t("home.wheel.none", "Inget inlagt i årshjulet än.")}</Empty>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 items-center gap-4">
            <MiniWheel entries={entries} today={today} />
            <Big
              value={soon}
              label={t("home.wheel.soon", "punkter inom 30 dagar")}
              hint={t("home.wheel.year", "{n} det kommande året").replace("{n}", String(entries.length))}
            />
          </div>
          <Legend items={kinds.map((k) => ({ color: CALENDAR_KIND_COLORS[k], label: CALENDAR_KIND_LABELS[k] }))} />
        </>
      )}
    </Card>
  );
}

/** The year as a small ring of months, this month marked, a dot for each entry. No names: those are on Årshjul. */
function MiniWheel({ entries, today, className = "aspect-square h-auto w-[min(13rem,55%)] shrink-0" }: { entries: WheelEntry[]; today: string; className?: string }) {
  const size = 200;
  const c = size / 2;
  const month = Number(today.slice(5, 7)) - 1;
  const ang = (m: number, d: number) => ((m + (d - 1) / 30.5) / 12) * 2 * Math.PI - Math.PI / 2;
  const pt = (a: number, r: number) => [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
  const arc = (a0: number, a1: number, r0: number, r1: number) => {
    const [x0, y0] = pt(a0, r1);
    const [x1, y1] = pt(a1, r1);
    const [x2, y2] = pt(a1, r0);
    const [x3, y3] = pt(a0, r0);
    return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
  };
  const todayAngle = ang(month, Number(today.slice(8, 10)));
  const [t0x, t0y] = pt(todayAngle, 44);
  const [t1x, t1y] = pt(todayAngle, 76);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={t("home.wheel.label", "Årshjulet: årets punkter månad för månad")}
      className={className}
    >
      {MONTHS_SHORT.map((name, m) => {
        const [x, y] = pt(ang(m, 16), 62);
        return (
          <g key={name}>
            <path
              d={arc(ang(m, 1) + 0.012, ang(m + 1, 1) - 0.012, 48, 76)}
              fill={m === month ? "var(--tile)" : "var(--surface)"}
              stroke="var(--border)"
              strokeWidth="1"
            />
            <text x={x} y={y + 3.5} textAnchor="middle" fontSize="9.5" fontWeight={m === month ? 650 : 500} fill={m === month ? "var(--primary-ink)" : "var(--muted)"}>
              {name.slice(0, 1).toUpperCase()}
            </text>
          </g>
        );
      })}
      <line x1={t0x} y1={t0y} x2={t1x} y2={t1y} stroke="var(--foreground)" strokeWidth="2" />
      {entries.map((e) => {
        const [x, y] = pt(ang(Number(e.date.slice(5, 7)) - 1, e.exact ? Number(e.date.slice(8, 10)) : 16), 86);
        return <circle key={e.key} cx={x} cy={y} r="5" fill={CALENDAR_KIND_COLORS[e.kind]} stroke="var(--surface)" strokeWidth="1.5" />;
      })}
      <text x={c} y={c + 6} textAnchor="middle" fontSize="17" fontWeight="600" className="num" fill="var(--foreground)">
        {shortDate(today)}
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Ekonomi
// ---------------------------------------------------------------------------

export function FinanceCard({
  base,
  year,
  lines,
  actualThrough,
  startMonth = 1,
}: {
  base: string;
  year: number;
  lines: BudgetLine[];
  actualThrough: number | null;
  /** The month the board's year starts. */
  startMonth?: number;
}) {
  const totals = budgetTotals(lines);
  const hasBudget = lines.length > 0;
  const expected = expectedShare(actualThrough, startMonth);
  const MAX = 1.15;
  const pos = (share: number) => `${(Math.min(share, MAX) / MAX) * 100}%`;
  const other = t("home.finance.other", "Övrigt");
  const rows = [
    { key: "income" as const, label: t("home.finance.income", "Intäkter"), actual: totals.income, budget: totals.incomeBudget },
    { key: "expense" as const, label: t("home.finance.expenses", "Kostnader"), actual: totals.expense, budget: totals.expenseBudget },
  ];
  return (
    <Card
      title={t("home.finance.title", "Ekonomi")}
      href={`${base}/ekonomi`}
      linkLabel={t("home.finance.link", "Budget och utfall")}
      icon="finance"
      compact={
        hasBudget ? (
          <Mini className="gap-1.5">
            <MiniHead
              value={`${totals.result > 0 ? "+" : totals.result < 0 ? "−" : ""}${Math.round(Math.abs(totals.result) / 1000)} tkr`}
              tone={totals.result >= 0 ? "text-primary-ink" : "text-danger"}
              label={t("home.finance.resultShort", "resultat hittills")}
            />
            {rows.map((r) => {
              const share = r.budget > 0 ? r.actual / r.budget : 0;
              const parts = financeParts(lines, r.key, other);
              return (
                <div key={r.key} className="flex shrink-0 flex-col gap-0.5">
                  <span className="flex justify-between gap-1 text-[11px] leading-tight">
                    <span className="text-muted">{r.label}</span>
                    <span className="num">{Math.round(r.actual / 1000)} tkr</span>
                  </span>
                  <span className="relative block h-2 rounded-full bg-surface-muted" aria-hidden="true">
                    <span className="flex h-full gap-px overflow-hidden rounded-full" style={{ width: pos(share) }}>
                      {parts.map((p) => (
                        <span key={p.key} className="h-full" style={{ flex: `${p.actual} 1 0`, background: p.color }} />
                      ))}
                    </span>
                    <span className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded bg-foreground" style={{ left: pos(1) }} />
                  </span>
                </div>
              );
            })}
          </Mini>
        ) : (
          <TileEmpty>{t("home.finance.tileNone", "Ingen budget än")}</TileEmpty>
        )
      }
    >
      {!hasBudget ? (
        <Empty>{t("home.finance.none", "Ingen budget för {year} ännu.").replace("{year}", String(year))}</Empty>
      ) : (
        <>
          <div className="min-w-0">
            <div className={`num text-2xl leading-none whitespace-nowrap ${totals.result >= 0 ? "text-primary-ink" : "text-danger"}`}>
              {kronor(totals.result, { sign: true })}
            </div>
            <div className="mt-1 text-[13px] text-muted">
              {t("home.finance.result", "resultat hittills")} ({t("home.finance.budget", "budget")} {kronor(totals.resultBudget, { sign: true })})
            </div>
          </div>
          <ul className="flex flex-col gap-1">
            {rows.map((r) => {
              const share = r.budget > 0 ? r.actual / r.budget : null;
              const over = r.key === "expense" ? share !== null && share > 1 : share !== null && expected !== null && share < expected * 0.8;
              const parts = financeParts(lines, r.key, other);
              const of = r.key === "income" ? t("home.finance.ofIncome", "av intäkterna") : t("home.finance.ofExpenses", "av kostnaderna");
              const tip = (p: FinancePart) => `${p.name}: ${kronor(p.actual)} · ${percent(p.ofTotal)} ${of}`;
              return (
                <li key={r.key} className="flex flex-col">
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{r.label}</span>
                    <span className="num">
                      {kronor(r.actual)}
                      {share !== null && <span className={`ml-1.5 ${over ? "text-danger" : "text-muted"}`}>{Math.round(share * 100)} %</span>}
                    </span>
                  </div>
                  <Peek
                    label={`${r.label}: ${t("home.finance.partsLabel", "visa vad som ingår")}`}
                    title={`${r.label} ${year}`}
                    closeLabel={t("home.tile.close", "Stäng")}
                    className="grid h-6 content-center"
                    detail={<PartsList parts={parts} total={r.actual} budget={r.budget} of={of} />}
                  >
                    <span className="finance-track relative block h-3 rounded-full bg-surface-muted">
                      {share !== null && parts.length > 0 && (
                        // Each row's part of the bar, as big as its share; the whole fill is still the share of the budget.
                        <span className="flex h-full gap-0.5" style={{ width: pos(share) }}>
                          {parts.map((p) => (
                            <span
                              key={p.key}
                              data-tip={tip(p)}
                              className="part h-full first:rounded-l-full last:rounded-r-full"
                              style={{ flex: `${p.actual} 1 0`, minWidth: 2, background: p.color }}
                            />
                          ))}
                        </span>
                      )}
                      {expected !== null && expected < 1 && (
                        <span className="pointer-events-none absolute -top-0.5 -bottom-0.5 w-px bg-muted" style={{ left: pos(expected) }} />
                      )}
                      <span className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 rounded bg-foreground" style={{ left: pos(1) }} />
                    </span>
                  </Peek>
                </li>
              );
            })}
          </ul>
          {actualThrough && (
            <p className="text-xs text-muted">
              {t("home.finance.through", "Utfall till och med")} {monthName(actualThrough)} {year}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

const percent = (share: number) => `${Math.round(share * 100)} %`;

/** What a bar holds, row by row, when it is pressed: the table behind the colours. */
function PartsList({ parts, total, budget, of }: { parts: FinancePart[]; total: number; budget: number; of: string }) {
  if (parts.length === 0) return <p className="text-sm text-muted">{t("home.finance.nothingYet", "Inget utfall ifyllt ännu.")}</p>;
  return (
    <>
      <ul className="flex flex-col">
        {parts.map((p) => (
          <li key={p.key} className="border-b border-border py-1.5 last:border-b-0">
            <div className="grid grid-cols-[0.75rem_1fr_auto_3rem] items-center gap-2 text-sm">
              <span className="size-2.5 rounded-full" style={{ background: p.color }} aria-hidden="true" />
              <span className="min-w-0 truncate">{p.name}</span>
              <span className="num whitespace-nowrap">{kronor(p.actual)}</span>
              <span className="num text-right text-muted">{percent(p.ofTotal)}</span>
            </div>
            {p.rows.length > 0 && (
              <ul className="mt-0.5 pl-5 text-xs text-muted">
                {p.rows.map((row) => (
                  <li key={row.name} className="flex justify-between gap-2">
                    <span className="truncate">{row.name}</span>
                    <span className="num whitespace-nowrap">{kronor(row.actual)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        {t("home.finance.partsNote", "Procent {of}. Totalt {total} av budgeterade {budget}.")
          .replace("{of}", of)
          .replace("{total}", kronor(total))
          .replace("{budget}", kronor(budget))}
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Närmaste
// ---------------------------------------------------------------------------

export function UpcomingCard({ base, today, entries }: { base: string; today: string; entries: WheelEntry[] }) {
  const first = entries[0];
  const shown = entries.slice(0, 10);
  return (
    <Card
      title={t("home.upcoming.title", "Närmaste")}
      href={`${base}/styrelse/arshjul`}
      linkLabel={t("home.upcoming.link", "Årshjulet")}
      icon="board"
      compact={
        first ? (
          <MiniList label={t("home.upcoming.title", "Närmaste")}>
            {shown.map((e) => (
              <MiniRow key={e.key} lead={e.exact ? shortDate(e.date) : when(e, today)} dot={CALENDAR_KIND_COLORS[e.kind]}>
                {e.title}
              </MiniRow>
            ))}
          </MiniList>
        ) : (
          <TileEmpty>{t("home.upcoming.tileNone", "Inget inlagt")}</TileEmpty>
        )
      }
    >
      {shown.length === 0 ? (
        <Empty>{t("home.upcoming.none", "Inget inlagt för det kommande året.")}</Empty>
      ) : (
        // One column, standing over both rows on the right.
        // Scrolls inside the card when the list doesn't fit (TJ, 2026-12-25), so it is focusable for the keyboard.
        <ol
          className="-mx-1 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
          tabIndex={0}
          aria-label={t("home.upcoming.title", "Närmaste")}
        >
          {shown.map((e, i) => (
            <li key={e.key} className="grid shrink-0 grid-cols-[5.5rem_1fr_auto] items-center gap-3 border-b border-border py-1.5 last:border-b-0">
              <span className="num text-sm leading-tight">
                {when(e, today)}
                {i === 0 && <span className="block font-sans text-[11px] font-normal text-muted">{daysLabel(daysUntil(e.date, today))}</span>}
              </span>
              <span className="min-w-0 text-sm">
                <span className="block truncate">{e.title}</span>
                {e.kind === "season" && <span className="block text-xs text-muted">{t("board.year.fromSeason", "Från Säsong")}</span>}
              </span>
              <span className="size-2 rounded-full" style={{ background: CALENDAR_KIND_COLORS[e.kind] }} aria-label={CALENDAR_KIND_LABELS[e.kind]} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
