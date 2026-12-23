"use client";

import { InfoTip } from "@/components/info-tip";
import { EditableText } from "@/components/text-edit";
import { useState } from "react";
import type { Extreme } from "@/lib/calc";
import type { MetricKey, Overview } from "@/lib/overview";
import type { OverviewCopy } from "./copy";
import { formatMetric, metricKind, metricLabel } from "./metrics";

const FIRST_SHOWN = 9;

// .peek: lights up under the mouse like the bars on Hem.
const CHIP =
  "peek flex min-h-11 min-w-0 items-baseline gap-1 rounded-md border px-1 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/**
 * "Lag, bäst och svagast" (rule 11), one compact row per metric. Lag opens
 * the Data tab sorted by the metric; Bäst and Svagast open the players,
 * every tied one included.
 */
export function Rankings({
  overview,
  copy,
  onShowSorted,
  onOpenPlayers,
}: {
  overview: Overview;
  copy: OverviewCopy;
  onShowSorted: (metric: MetricKey) => void;
  onOpenPlayers: (playerIds: string[], metric: MetricKey) => void;
}) {
  const playersById = new Map(overview.players.map((p) => [p.id, p]));
  // Three rows on a wide screen; the rest (attendance and match stats) behind "Visa alla".
  const [all, setAll] = useState(false);
  const rows = all ? overview.rankings : overview.rankings.slice(0, FIRST_SHOWN);

  /** "Melvin Strand" → "Melvin S.", so the compact rows have room for it. */
  function short(fullName: string) {
    const [first, ...rest] = fullName.trim().split(/\s+/);
    return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
  }

  function whoShort(extreme: Extreme) {
    return extreme.playerIds.length === 1
      ? short(playersById.get(extreme.playerIds[0])!.fullName)
      : copy.rankings.players.replace("{n}", String(extreme.playerIds.length));
  }

  function who(extreme: Extreme) {
    return extreme.playerIds.length === 1
      ? playersById.get(extreme.playerIds[0])!.fullName
      : copy.rankings.players.replace("{n}", String(extreme.playerIds.length));
  }

  function extremeChip(kind: "best" | "worst", metric: MetricKey, extreme: Extreme | null) {
    const label = copy.rankings[kind];
    if (!extreme) {
      return (
        <div className={`${CHIP.replace("peek ", "")} items-center border-transparent text-muted`}>
          <span aria-hidden="true">{kind === "best" ? "▲" : "▼"}</span>
          <span className="sr-only">{label}</span>
          <span>–</span>
        </div>
      );
    }
    const value = formatMetric(metric, extreme.value);
    // The row's label already says "per match", so the chip shows the number alone.
    const shown = formatMetric(metric, extreme.value, true);
    const name = who(extreme);
    // Rule 12: ratings resting on few assessments are muted.
    const muted =
      metricKind(metric) === "score" && extreme.playerIds.every((id) => playersById.get(id)!.fewAssessments);
    return (
      <button
        type="button"
        onClick={() => onOpenPlayers(extreme.playerIds, metric)}
        aria-label={copy.rankings.extremeLabel
          .replace("{kind}", label)
          .replace("{metric}", metricLabel(metric, copy, overview))
          .replace("{value}", value)
          .replace("{who}", name + (muted ? ` (${copy.player.few})` : ""))}
        title={`${label}: ${value}, ${name}`}
        className={`${CHIP} items-center hover:bg-surface-muted ${muted ? "border-dashed border-muted bg-surface-muted" : "border-transparent"}`}
      >
        <span aria-hidden="true" className={`text-[10px] ${kind === "best" ? "text-primary-ink" : "text-muted"}`}>
          {kind === "best" ? "▲" : "▼"}
        </span>
        <span className="shrink-0 font-semibold tabular-nums">{shown}</span>
        <span className="min-w-0 truncate text-xs text-muted">{whoShort(extreme)}</span>
      </button>
    );
  }

  return (
    <section aria-labelledby="rankings-heading" className="flex flex-col gap-2 card p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-1.5">
          <EditableText as="h2" id="rankings-heading" className="text-sm font-semibold" {...copy.editable.rankings} />
          <InfoTip label={copy.rankings.about}>
            <p>
              {copy.rankings.team} · ▲ {copy.rankings.best} · ▼ {copy.rankings.worst}
            </p>
            <EditableText as="p" className="mt-1" {...copy.editable.rankingsHint} />
            <p className="mt-1 text-muted">{copy.rankings.rateNote}</p>
          </InfoTip>
        </div>
      </div>
      <ul className="grid gap-x-5 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => {
          const label = metricLabel(r.metric, copy, overview);
          const team = formatMetric(r.metric, r.team);
          const teamShort = formatMetric(r.metric, r.team, true);
          return (
            <li
              key={r.metric}
              className="grid grid-cols-[minmax(0,7.25rem)_3.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1 border-b border-border last:border-0 sm:[&:nth-last-child(-n+2)]:border-0 xl:[&:nth-last-child(-n+3)]:border-0"
            >
              <h3 className="truncate text-sm font-medium" title={label}>
                {label}
              </h3>
              <button
                type="button"
                onClick={() => onShowSorted(r.metric)}
                aria-label={copy.rankings.teamLabel.replace("{metric}", label).replace("{value}", team)}
                title={`${copy.rankings.team}: ${team}`}
                className={`${CHIP} items-center justify-center border-primary/30 bg-primary/10 font-semibold tabular-nums hover:bg-primary/20`}
              >
                {teamShort}
              </button>
              {extremeChip("best", r.metric, r.best)}
              {extremeChip("worst", r.metric, r.worst)}
            </li>
          );
        })}
      </ul>
      {overview.rankings.length > FIRST_SHOWN && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((a) => !a)}
          className="inline-flex min-h-11 items-center self-start rounded-lg px-2 text-sm font-semibold text-primary-ink hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          {all ? copy.rankings.showFewer : copy.rankings.showAll.replace("{n}", String(overview.rankings.length))}
        </button>
      )}
    </section>
  );
}
