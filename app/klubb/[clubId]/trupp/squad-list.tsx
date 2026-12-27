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
  tile: Record<
    "matches" | "trainings" | "attendance" | "of" | "profile",
    string
  >;
  sort: { label: string } & Record<SortKey, string>;
  empty: string;
  noPosition: string;
  status: Record<SquadRow["status"], string>;
  positions: Record<PositionCode, string>;
  groups: Record<SquadGroup, string>;
};

type SortKey = "line" | "number" | "name" | "matches" | "training";
const SORT_KEYS: readonly SortKey[] = [
  "line",
  "number",
  "name",
  "matches",
  "training",
];

// Only what still needs doing shows on a tile: a submitted (or skipped) player
// carries no mark at all.
const STATUS_CLASS: Partial<Record<SquadRow["status"], string>> = {
  none: "border-border bg-surface-muted text-muted",
  draft: "border-scale-mid bg-scale-mid/20",
};

const numberOf = (n: string | null) =>
  n && /^\d+$/.test(n) ? Number(n) : null;

function sortRows(rows: SquadRow[], key: SortKey): SquadRow[] {
  if (key === "line") return [...rows].sort(compareByLine);
  // Most matches and most training first; names and numbers from the top.
  const descending = key === "matches" || key === "training";
  const value = (r: SquadRow): number | string | null =>
    key === "name"
      ? r.fullName
      : key === "number"
        ? numberOf(r.shirtNumber)
        : r[key];
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    // Players without a value stay at the bottom either way.
    if (va === null || vb === null)
      return va === vb ? compareByLine(a, b) : va === null ? 1 : -1;
    const order =
      typeof va === "string"
        ? va.localeCompare(vb as string, "sv")
        : va - (vb as number);
    return (descending ? -order : order) || compareByLine(a, b);
  });
}

/**
 * The whole squad as small tiles, five or so to a row on a computer, from
 * goalkeepers to forwards until another order is chosen in the filter.
 * A press opens the player: the assessment card until the leader's own
 * assessment is sent in, the profile after; the small person icon opens the
 * profile before that.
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
  const [sort, setSort] = useState<SortKey>("line");
  const [filter, setFilter] = useState<SquadFilter>(EMPTY_FILTER);
  const rows = sortRows(filterSquad(list.rows, filter), sort);
  const active = activeFilterCount(filter);
  const showMatches = list.matchesFrom !== null;
  const showTraining = list.trainingFrom !== null;

  const top = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <span className="font-semibold text-foreground" aria-live="polite">
          {active > 0
            ? copy.countFiltered
                .replace("{n}", String(rows.length))
                .replace("{total}", String(list.rows.length))
            : copy.count.replace("{n}", String(list.rows.length))}
        </span>
        <span>{kicker}</span>
        <InfoTip label={copy.about}>
          <span className="flex flex-col gap-2">
            <span>{copy.aboutBody}</span>
            {list.matchesFrom && (
              <span>{copy.matchesFrom[list.matchesFrom]}</span>
            )}
            {list.trainingFrom && (
              <span>
                {copy.trainingFrom[list.trainingFrom].replace(
                  "{n}",
                  String(list.sessionCount),
                )}
              </span>
            )}
          </span>
        </InfoTip>
      </div>
      <div className="flex items-center gap-1">
        {list.rows.length > 0 && (
          <FilterMenu
            filter={filter}
            onChange={setFilter}
            sort={sort}
            onSort={setSort}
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
      {rows.length === 0 ? (
        <p className="card p-4 text-center text-muted">
          {copy.filter.noMatch}{" "}
          <button
            type="button"
            onClick={() => setFilter(EMPTY_FILTER)}
            className="inline-flex min-h-11 items-center px-1 font-semibold text-primary-ink underline"
          >
            {copy.filter.clear}
          </button>
        </p>
      ) : (
        <ul
          aria-label={copy.caption}
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        >
          {rows.map((r) => (
            <PlayerTile
              key={r.id}
              row={r}
              clubId={clubId}
              canAssess={canAssess}
              showMatches={showMatches}
              showTraining={showTraining}
              trainingFrom={list.trainingFrom}
              sessionCount={list.sessionCount}
              copy={copy}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** One player: number, positions, name, matches and training, and what is left to do. */
function PlayerTile({
  row: r,
  clubId,
  canAssess,
  showMatches,
  showTraining,
  trainingFrom,
  sessionCount,
  copy,
}: {
  row: SquadRow;
  clubId: string;
  canAssess: boolean;
  showMatches: boolean;
  showTraining: boolean;
  trainingFrom: SquadList["trainingFrom"];
  sessionCount: number;
  copy: SquadListCopy;
}) {
  const href = `/klubb/${clubId}/spelare/${r.id}`;
  const statusClass = canAssess ? STATUS_CLASS[r.status] : undefined;
  const training =
    r.trainingAttended !== null
      ? {
          value: String(r.trainingAttended),
          of: copy.tile.of.replace("{n}", String(sessionCount)),
        }
      : r.training !== null
        ? { value: `${r.training} %`, of: null }
        : null;
  const trainingColor =
    r.training === null
      ? ""
      : r.training >= 80
        ? "bg-scale-high"
        : r.training >= 60
          ? "bg-scale-mid"
          : "bg-scale-low";

  const showProfile = canAssess && r.status !== "submitted";
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="font-number text-xl font-bold leading-none tabular-nums text-primary-ink">
          {r.shirtNumber ?? "–"}
        </span>
        {r.positions.length > 0 ? (
          <span className="flex min-w-0 flex-wrap justify-end gap-1">
            {r.positions.slice(0, 3).map((code) => (
              <abbr
                key={code}
                title={copy.positions[code]}
                className="rounded bg-primary/10 px-1.5 text-xs font-semibold leading-5 text-primary-ink no-underline"
              >
                {code}
              </abbr>
            ))}
          </span>
        ) : (
          <span className="truncate text-xs leading-5 text-muted">
            {r.squadGroup ? copy.groups[r.squadGroup] : copy.noPosition}
          </span>
        )}
      </div>
      <span className="truncate font-semibold" title={r.fullName}>
        {r.fullName}
      </span>
      {(showMatches || showTraining) && (
        <dl className="grid grid-cols-2 gap-2 text-xs">
          {showMatches && (
            <div className="min-w-0">
              <dt className="text-muted">{copy.tile.matches}</dt>
              <dd className="text-base font-semibold leading-tight tabular-nums">
                {r.matches ?? "–"}
              </dd>
            </div>
          )}
          {showTraining && (
            <div className="min-w-0">
              <dt className="text-muted">
                {trainingFrom === "sessions"
                  ? copy.tile.trainings
                  : copy.tile.attendance}
              </dt>
              <dd className="leading-tight tabular-nums">
                <span className="text-base font-semibold">
                  {training?.value ?? "–"}
                </span>
                {training?.of && (
                  <span className="ml-1 text-muted">{training.of}</span>
                )}
              </dd>
              {r.training !== null && (
                <span
                  className="mt-1 block h-1 overflow-hidden rounded-full bg-surface-muted"
                  aria-hidden="true"
                >
                  <span
                    className={`block h-full ${trainingColor}`}
                    style={{ width: `${r.training}%` }}
                  />
                </span>
              )}
            </div>
          )}
        </dl>
      )}
      {/* Tiles in a row share the same height (the grid stretches them), so this line sits at the bottom. */}
      {(statusClass || showProfile) && (
        <span
          className={`mt-auto flex min-h-6 items-center ${showProfile ? "pr-8" : ""}`}
        >
          {statusClass && (
            <span
              className={`inline-block truncate rounded-full border px-2 text-xs font-medium leading-5 ${statusClass}`}
            >
              {copy.status[r.status]}
            </span>
          )}
        </span>
      )}
    </>
  );
  const inner =
    "flex h-full min-w-0 flex-col gap-1 rounded-[1.25rem] px-3 py-2.5";

  return (
    <li className="card card-glow relative min-w-0 outline-primary/45 transition-[translate,outline-color] duration-150 hover:-translate-y-0.5 hover:outline-1 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-primary-ink">
      {canAssess ? (
        <Link href={href} className={`${inner} focus-visible:outline-none`}>
          {content}
        </Link>
      ) : (
        <div className={inner}>{content}</div>
      )}
      {showProfile && (
        <Link
          href={`${href}?vy=profil`}
          aria-label={`${copy.tile.profile}: ${r.fullName}`}
          title={copy.tile.profile}
          className="absolute bottom-0.5 right-0.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-4.5 w-4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
          </svg>
        </Link>
      )}
    </li>
  );
}

const FIELD =
  "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const TRAINING_STEPS = [60, 75, 90] as const;

const toNumber = (value: string) =>
  value.trim() === "" || Number.isNaN(Number(value)) ? null : Number(value);

/** The funnel icon and its pop-up: name or number, position, age, matches and training. */
function FilterMenu({
  filter,
  onChange,
  sort,
  onSort,
  active,
  showMatches,
  showTraining,
  copy,
}: {
  filter: SquadFilter;
  onChange: (f: SquadFilter) => void;
  sort: SortKey;
  onSort: (key: SortKey) => void;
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
  const set = (patch: Partial<SquadFilter>) =>
    onChange({ ...filter, ...patch });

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

  const label =
    active > 0 ? `${copy.filter.button} (${active})` : copy.filter.button;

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
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
        </svg>
        {active > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-on-primary"
          >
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
            <span className="text-xs font-medium text-muted">
              {copy.sort.label}
            </span>
            <select
              value={sort}
              onChange={(e) => onSort(e.target.value as SortKey)}
              className={FIELD}
            >
              {SORT_KEYS.filter(
                (k) =>
                  (k !== "matches" || showMatches) &&
                  (k !== "training" || showTraining),
              ).map((k) => (
                <option key={k} value={k}>
                  {copy.sort[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">
              {copy.filter.text}
            </span>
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
            <span className="text-xs font-medium text-muted">
              {copy.filter.position}
            </span>
            <select
              value={filter.position ?? ""}
              onChange={(e) =>
                set({
                  position: (e.target.value || null) as PositionFilter | null,
                })
              }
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
            <legend className="mb-1 text-xs font-medium text-muted">
              {copy.filter.age}
            </legend>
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
              <span className="text-xs font-medium text-muted">
                {copy.filter.matchesMin}
              </span>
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
              <legend className="mb-1 text-xs font-medium text-muted">
                {copy.filter.trainingMin}
              </legend>
              <div className="flex flex-wrap gap-1">
                {[null, ...TRAINING_STEPS].map((step) => (
                  <button
                    key={step ?? "any"}
                    type="button"
                    aria-pressed={filter.trainingMin === step}
                    onClick={() => set({ trainingMin: step })}
                    className={`min-h-11 rounded-full border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
                      filter.trainingMin === step
                        ? "border-primary bg-primary/10 text-primary-ink"
                        : "border-border hover:bg-surface-muted"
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
