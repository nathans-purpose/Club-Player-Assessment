"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { InfoTip } from "@/components/info-tip";
import type { SquadGroup } from "@/lib/players/squad-groups";
import type { PositionCode } from "@/lib/positions";
import { compareByLine, type SquadList, type SquadRow } from "@/lib/squad/list";

export type SquadListCopy = {
  caption: string;
  count: string;
  about: string;
  aboutBody: string;
  matchesFrom: Record<"reports" | "imported", string>;
  trainingFrom: Record<"sessions" | "assessed", string>;
  col: Record<"number" | "name" | "position" | "age" | "matches" | "training" | "status", string>;
  empty: string;
  noPosition: string;
  status: Record<SquadRow["status"], string>;
  positions: Record<PositionCode, string>;
  groups: Record<SquadGroup, string>;
};

type SortKey = "line" | "number" | "name" | "age" | "matches" | "training";

const STATUS_CLASS: Record<SquadRow["status"], string> = {
  none: "border-border bg-surface-muted text-muted",
  draft: "border-scale-mid bg-scale-mid/20",
  submitted: "border-primary/40 bg-primary/10 text-primary-ink",
  skipped: "border-dashed border-border bg-surface text-muted",
};

const numberOf = (n: string | null) => (n && /^\d+$/.test(n) ? Number(n) : null);

function sortRows(rows: SquadRow[], key: SortKey, descending: boolean): SquadRow[] {
  if (key === "line") return [...rows].sort(compareByLine);
  const value = (r: SquadRow): number | string | null =>
    key === "name" ? r.fullName : key === "number" ? numberOf(r.shirtNumber) : r[key];
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    // Players without a value stay at the bottom either way.
    if (va === null || vb === null) return va === vb ? compareByLine(a, b) : va === null ? 1 : -1;
    const order = typeof va === "string" ? va.localeCompare(vb as string, "sv") : va - (vb as number);
    return (descending ? -order : order) || compareByLine(a, b);
  });
}

/**
 * The whole squad as one list, top to bottom. Sorted by line on the pitch
 * (goalkeepers first) until a column heading is pressed.
 */
export function SquadListView({
  clubId,
  list,
  canAssess,
  copy,
  kicker,
  actions,
}: {
  clubId: string;
  list: SquadList;
  canAssess: boolean;
  copy: SquadListCopy;
  /** Club, team and season, in small print beside the count. */
  kicker: string;
  /** Search and add, as icons at the right of the count. */
  actions: ReactNode;
}) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: "line", descending: false });
  const rows = sortRows(list.rows, sort.key, sort.descending);
  const showMatches = list.matchesFrom !== null;
  const showTraining = list.trainingFrom !== null;

  function sortBy(key: SortKey) {
    if (key === sort.key && key !== "line") setSort({ key, descending: !sort.descending });
    else if (key === sort.key) return;
    else setSort({ key, descending: key === "matches" || key === "training" });
  }

  const head = (key: SortKey, label: string, className = "") => {
    const active = sort.key === key;
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
        className={`whitespace-nowrap px-2 text-left align-bottom text-xs font-medium ${active ? "text-primary-ink" : "text-muted"} ${className}`}
      >
        <button
          type="button"
          onClick={() => sortBy(key)}
          className="inline-flex min-h-11 items-center gap-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          {label}
          {active && key !== "line" && <span aria-hidden="true">{sort.descending ? "↓" : "↑"}</span>}
        </button>
      </th>
    );
  };

  const top = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <span className="font-semibold text-foreground">{copy.count.replace("{n}", String(list.rows.length))}</span>
        <span>{kicker}</span>
        <InfoTip label={copy.about}>
          <span className="flex flex-col gap-2">
            <span>{copy.aboutBody}</span>
            {list.matchesFrom && <span>{copy.matchesFrom[list.matchesFrom]}</span>}
            {list.trainingFrom && (
              <span>{copy.trainingFrom[list.trainingFrom].replace("{n}", String(list.sessionCount))}</span>
            )}
          </span>
        </InfoTip>
      </div>
      {actions}
    </div>
  );

  if (list.rows.length === 0) {
    return (
      <>
        {top}
        <p className="rounded-lg border border-border bg-surface p-4">{copy.empty}</p>
      </>
    );
  }

  return (
    <section aria-label={copy.caption} className="flex flex-col gap-2">
      {top}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{copy.caption}</caption>
          <thead>
            <tr className="border-b border-border">
              {head("number", copy.col.number, "w-12")}
              {head("name", copy.col.name)}
              {head("line", copy.col.position)}
              {head("age", copy.col.age, "hidden sm:table-cell")}
              {showMatches && head("matches", copy.col.matches)}
              {showTraining && head("training", copy.col.training)}
              {canAssess && (
                <th scope="col" className="hidden whitespace-nowrap px-2 text-left align-bottom text-xs font-medium text-muted md:table-cell">
                  <span className="inline-flex min-h-11 items-center">{copy.col.status}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface-muted/60 whitespace-nowrap">
                <td className="px-2 py-1 text-muted tabular-nums">{r.shirtNumber ?? "–"}</td>
                <td className="px-2 py-1">
                  {canAssess ? (
                    <Link
                      href={`/klubb/${clubId}/spelare/${r.id}`}
                      className="font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
                    >
                      {r.fullName}
                    </Link>
                  ) : (
                    <span className="font-semibold">{r.fullName}</span>
                  )}
                </td>
                <td className="px-2 py-1">
                  {r.positions.length > 0 ? (
                    <span className="flex flex-wrap gap-1">
                      {r.positions.map((code) => (
                        <abbr
                          key={code}
                          title={copy.positions[code]}
                          className="rounded bg-primary/10 px-1.5 text-xs font-semibold leading-5 text-primary-ink no-underline"
                        >
                          {code}
                        </abbr>
                      ))}
                    </span>
                  ) : r.squadGroup ? (
                    <span className="text-xs">{copy.groups[r.squadGroup]}</span>
                  ) : (
                    <span className="text-xs text-muted">{copy.noPosition}</span>
                  )}
                </td>
                <td className="hidden px-2 py-1 tabular-nums sm:table-cell">{r.age ?? "–"}</td>
                {showMatches && <td className="px-2 py-1 font-semibold tabular-nums">{r.matches ?? "–"}</td>}
                {showTraining && (
                  <td className="px-2 py-1">
                    <TrainingCell percent={r.training} />
                  </td>
                )}
                {canAssess && (
                  <td className="hidden px-2 py-1 md:table-cell">
                    <span className={`inline-block rounded-full border px-2 text-xs font-medium leading-5 ${STATUS_CLASS[r.status]}`}>
                      {copy.status[r.status]}
                    </span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Attendance as a number and a short bar, coloured from low to high. */
function TrainingCell({ percent }: { percent: number | null }) {
  if (percent === null) return <span className="text-muted">–</span>;
  const color = percent >= 80 ? "bg-scale-high" : percent >= 60 ? "bg-scale-mid" : "bg-scale-low";
  return (
    <span className="flex items-center gap-2">
      <span className="w-11 text-right font-semibold tabular-nums">{percent} %</span>
      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-muted sm:block" aria-hidden="true">
        <span className={`block h-full ${color}`} style={{ width: `${percent}%` }} />
      </span>
    </span>
  );
}
