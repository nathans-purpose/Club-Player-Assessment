"use client";

import { EditableText } from "@/components/text-edit";
import type { EditableCopy } from "@/lib/i18n";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import { formatCount, formatPercent, formatScore } from "@/lib/format";
import { higherIsBetter, type MetricKey, type Overview, type SortKey } from "@/lib/overview";
import type { OverviewCopy } from "./copy";
import { AssessSearch, type AssessPlayer } from "./assess-search";
import { DataTable } from "./data-table";
import { Facts } from "./facts";
import { QuickView, type QuickViewState } from "./quick-view";
import { RadarCard } from "./radar";
import { Rankings } from "./rankings";
import { TeamPitch } from "./team-pitch";

type Tab = "overview" | "data";
const TABS: Tab[] = ["overview", "data"];

export function OverviewView({
  clubId,
  heading,
  overview,
  submittedByMe,
  initialTab,
  copy,
  assess,
}: {
  clubId: string;
  heading: { kicker: string; title: EditableCopy };
  overview: Overview;
  submittedByMe: string[];
  initialTab: Tab;
  copy: OverviewCopy;
  /** The leader's own assessments, for assessing straight from Lagbild. */
  assess: { players: AssessPlayer[]; done: number; total: number; addHref: string | null };
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: "total", descending: true });
  const [quickView, setQuickView] = useState<QuickViewState | null>(null);
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ overview: null, data: null });
  const baseId = useId();

  function selectTab(next: Tab, focus = false) {
    setTab(next);
    if (focus) tabRefs.current[next]?.focus();
    // Keep the tab in the address so a reload or a shared link opens it.
    const url = new URL(window.location.href);
    if (next === "data") url.searchParams.set("flik", "data");
    else url.searchParams.delete("flik");
    window.history.replaceState(window.history.state, "", url);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = TABS.indexOf(tab);
    const next =
      event.key === "ArrowRight"
        ? TABS[(index + 1) % TABS.length]
        : event.key === "ArrowLeft"
          ? TABS[(index - 1 + TABS.length) % TABS.length]
          : event.key === "Home"
            ? TABS[0]
            : event.key === "End"
              ? TABS[TABS.length - 1]
              : null;
    if (!next) return;
    event.preventDefault();
    selectTab(next, true);
  }

  /** "Lag" in the rankings: every player sorted by the metric, best first. */
  function showSorted(metric: MetricKey) {
    setSort({ key: metric, descending: higherIsBetter(metric) });
    selectTab("data");
    window.scrollTo({ top: 0 });
  }

  const openPlayers = (playerIds: string[], metric: MetricKey | null) => setQuickView({ playerIds, metric });
  const { kpis } = overview;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <EditableText as="h1" className="text-2xl font-bold" {...heading.title} />
            <p className="text-sm text-muted">{heading.kicker}</p>
          </div>
          <div role="tablist" aria-label={copy.tabs.label} className="flex gap-0.5 rounded-lg bg-surface-muted p-0.5">
            {TABS.map((id) => (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`${baseId}-panel-${id}`}
                tabIndex={tab === id ? 0 : -1}
                onClick={() => selectTab(id)}
                onKeyDown={onTabKeyDown}
                className={`min-h-11 rounded-md px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary-ink ${
                  tab === id ? "bg-surface text-primary-ink shadow-sm" : "text-muted hover:text-foreground"
                }`}
              >
                {copy.tabs[id]}
              </button>
            ))}
          </div>
        </div>
        <AssessSearch clubId={clubId} {...assess} copy={copy.assess} />
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel-overview`}
        aria-labelledby={`${baseId}-tab-overview`}
        hidden={tab !== "overview"}
        className="flex flex-col gap-3"
      >
        <section aria-label={copy.kpi.label} className="grid grid-cols-3 gap-2 lg:grid-cols-6">
          <Tile label={copy.kpi.teamAverage}>{formatScore(kpis.teamAverage)}</Tile>
          <Tile label={copy.kpi.players}>{kpis.players}</Tile>
          <Tile label={copy.kpi.submitted} hint={copy.kpi.submittedOf.replace("{total}", String(kpis.expected))}>
            {kpis.submitted}
          </Tile>
          <Tile label={copy.kpi.goals}>{formatCount(kpis.goals)}</Tile>
          <Tile label={copy.kpi.attendance}>{formatPercent(kpis.attendance)}</Tile>
          <Tile label={copy.kpi.disagreements} hint={kpis.disagreements > 0 ? copy.kpi.disagreementsHint : undefined}>
            {kpis.disagreements}
          </Tile>
        </section>

        {overview.waiting ? (
          <section className="rounded-lg border border-border bg-surface p-6">
            <h2 className="text-lg font-semibold">
              {copy.waiting.title.replace("{done}", String(kpis.submitted)).replace("{total}", String(kpis.expected))}
            </h2>
            <EditableText as="p" className="mt-2 max-w-prose text-muted" {...copy.editable.waitingBody} />
            <button
              type="button"
              onClick={() => selectTab("data")}
              className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
            >
              {copy.waiting.toData}
            </button>
          </section>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-12">
              <div className="md:col-span-2 xl:col-span-5">
                <TeamPitch overview={overview} copy={copy} onOpenPlayer={(id, metric) => openPlayers([id], metric)} />
              </div>
              <div className="xl:col-span-3">
                <RadarCard overview={overview} copy={copy} />
              </div>
              <div className="xl:col-span-4">
                <Facts overview={overview} copy={copy} />
              </div>
            </div>
            <Rankings overview={overview} copy={copy} onShowSorted={showSorted} onOpenPlayers={openPlayers} />
          </>
        )}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel-data`}
        aria-labelledby={`${baseId}-tab-data`}
        hidden={tab !== "data"}
        className="flex flex-col gap-4"
      >
        <DataTable
          overview={overview}
          copy={copy}
          sort={sort}
          onSort={setSort}
          onOpenPlayer={(id) => openPlayers([id], sort.key === "name" || sort.key === "number" ? null : sort.key)}
        />
      </div>

      <QuickView
        clubId={clubId}
        state={quickView}
        overview={overview}
        submittedByMe={submittedByMe}
        copy={copy}
        onClose={() => setQuickView(null)}
      />
    </>
  );
}

function Tile({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-1.5" title={hint ? `${label}: ${hint}` : undefined}>
      <span className="block truncate text-xs text-muted">{label}</span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-xl font-bold">{children}</span>
        {hint && <span className="hidden truncate text-xs text-muted sm:inline">{hint}</span>}
      </span>
    </div>
  );
}
