"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { SQUAD_GROUPS, type SquadGroup } from "@/lib/players/squad-groups";
import { POSITION_CODES, type PositionCode } from "@/lib/positions";
import {
  activeFilterCount,
  compareByLine,
  EMPTY_FILTER,
  filterSquad,
  type PositionFilter,
  type SquadFilter,
  type SquadList,
  type SquadRow,
} from "@/lib/squad/list";

export type SquadListCopy = {
  caption: string;
  /** "träningsnärvaro, se i Fys" on the attendance link. */
  trainingLink: string;
  count: string;
  countFiltered: string;
  about: string;
  filter: {
    button: string;
    title: string;
    text: string;
    textPlaceholder: string;
    position: string;
    allPositions: string;
    lines: string;
    exact: string;
    age: string;
    from: string;
    to: string;
    matchesMin: string;
    trainingMin: string;
    any: string;
    clear: string;
    noMatch: string;
  };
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
  const [filter, setFilter] = useState<SquadFilter>(EMPTY_FILTER);
  const rows = sortRows(filterSquad(list.rows, filter), sort.key, sort.descending);
  const active = activeFilterCount(filter);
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
        <span className="font-semibold text-foreground" aria-live="polite">
          {active > 0
            ? copy.countFiltered.replace("{n}", String(rows.length)).replace("{total}", String(list.rows.length))
            : copy.count.replace("{n}", String(list.rows.length))}
        </span>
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
      <div className="flex items-center gap-1">
        {list.rows.length > 0 && (
          <FilterMenu
            filter={filter}
            onChange={setFilter}
            active={active}
            showMatches={showMatches}
            showTraining={showTraining}
            copy={copy}
          />
        )}
        {actions}
      </div>
    </div>
  );

  if (list.rows.length === 0) {
    return (
      <>
        {top}
        <p className="card p-4">{copy.empty}</p>
      </>
    );
  }

  return (
    <section aria-label={copy.caption} className="flex flex-col gap-2">
      {top}
      <div className="overflow-x-auto card-inset">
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
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-2 py-4 text-center text-muted">
                  {copy.filter.noMatch}{" "}
                  <button
                    type="button"
                    onClick={() => setFilter(EMPTY_FILTER)}
                    className="inline-flex min-h-11 items-center px-1 font-semibold text-primary-ink underline"
                  >
                    {copy.filter.clear}
                  </button>
                </td>
              </tr>
            )}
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
                    <TrainingCell percent={r.training} href={`/klubb/${clubId}/fys`} label={`${r.fullName}: ${copy.trainingLink}`} />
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

/**
 * Attendance as a number and a short bar, coloured from low to high. It
 * lights up like the bars on Hem and leads to Fys, where each player's
 * missed sessions open.
 */
function TrainingCell({ percent, href, label }: { percent: number | null; href: string; label: string }) {
  if (percent === null) return <span className="text-muted">–</span>;
  const color = percent >= 80 ? "bg-scale-high" : percent >= 60 ? "bg-scale-mid" : "bg-scale-low";
  return (
    <Link href={href} aria-label={`${label} ${percent} %`} className="peek flex min-h-6 items-center gap-2 px-1">
      <span className="w-11 text-right font-semibold tabular-nums">{percent} %</span>
      <span className="peek-bar hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-muted sm:block" aria-hidden="true">
        <span className={`block h-full ${color}`} style={{ width: `${percent}%` }} />
      </span>
    </Link>
  );
}

const FIELD =
  "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const TRAINING_STEPS = [60, 75, 90] as const;

const toNumber = (value: string) => (value.trim() === "" || Number.isNaN(Number(value)) ? null : Number(value));

/** The funnel icon and its pop-up: name or number, position, age, matches and training. */
function FilterMenu({
  filter,
  onChange,
  active,
  showMatches,
  showTraining,
  copy,
}: {
  filter: SquadFilter;
  onChange: (f: SquadFilter) => void;
  active: number;
  showMatches: boolean;
  showTraining: boolean;
  copy: SquadListCopy;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const set = (patch: Partial<SquadFilter>) => onChange({ ...filter, ...patch });

  // Esc or a tap outside closes the pop-up.
  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const label = active > 0 ? `${copy.filter.button} (${active})` : copy.filter.button;

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        title={copy.filter.button}
        onClick={() => setOpen((o) => !o)}
        className={`glass relative inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-primary-ink ${
          open || active > 0 ? "text-primary-ink" : "text-foreground"
        }`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
        </svg>
        {active > 0 && (
          <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-on-primary">
            {active}
          </span>
        )}
      </button>
      <div
        id={id}
        role="group"
        aria-label={copy.filter.title}
        hidden={!open}
        className="absolute left-0 top-full z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] sm:left-auto sm:right-0 rounded-lg border border-border bg-surface p-3 shadow-lg"
      >
        <div className="flex flex-col gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">{copy.filter.text}</span>
            <input
              ref={firstRef}
              type="search"
              value={filter.text}
              placeholder={copy.filter.textPlaceholder}
              onChange={(e) => set({ text: e.target.value })}
              className={FIELD}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">{copy.filter.position}</span>
            <select
              value={filter.position ?? ""}
              onChange={(e) => set({ position: (e.target.value || null) as PositionFilter | null })}
              className={FIELD}
            >
              <option value="">{copy.filter.allPositions}</option>
              <optgroup label={copy.filter.lines}>
                {SQUAD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {copy.groups[g]}
                  </option>
                ))}
              </optgroup>
              <optgroup label={copy.filter.exact}>
                {POSITION_CODES.map((c) => (
                  <option key={c} value={c}>
                    {c} · {copy.positions[c]}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-xs font-medium text-muted">{copy.filter.age}</legend>
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                aria-label={`${copy.filter.age} ${copy.filter.from}`}
                placeholder={copy.filter.from}
                value={filter.ageMin ?? ""}
                onChange={(e) => set({ ageMin: toNumber(e.target.value) })}
                className={FIELD}
              />
              <span aria-hidden="true">–</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                aria-label={`${copy.filter.age} ${copy.filter.to}`}
                placeholder={copy.filter.to}
                value={filter.ageMax ?? ""}
                onChange={(e) => set({ ageMax: toNumber(e.target.value) })}
                className={FIELD}
              />
            </div>
          </fieldset>
          {showMatches && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted">{copy.filter.matchesMin}</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={filter.matchesMin ?? ""}
                onChange={(e) => set({ matchesMin: toNumber(e.target.value) })}
                className={FIELD}
              />
            </label>
          )}
          {showTraining && (
            <fieldset>
              <legend className="mb-1 text-xs font-medium text-muted">{copy.filter.trainingMin}</legend>
              <div className="flex flex-wrap gap-1">
                {[null, ...TRAINING_STEPS].map((step) => (
                  <button
                    key={step ?? "any"}
                    type="button"
                    aria-pressed={filter.trainingMin === step}
                    onClick={() => set({ trainingMin: step })}
                    className={`min-h-11 rounded-full border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
                      filter.trainingMin === step ? "border-primary bg-primary/10 text-primary-ink" : "border-border hover:bg-surface-muted"
                    }`}
                  >
                    {step === null ? copy.filter.any : `${step} %`}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {active > 0 && (
            <button
              type="button"
              onClick={() => onChange(EMPTY_FILTER)}
              className="min-h-11 self-start rounded-lg px-2 font-semibold text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
            >
              {copy.filter.clear}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
