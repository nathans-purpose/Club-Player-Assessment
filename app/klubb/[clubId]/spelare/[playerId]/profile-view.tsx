"use client";

import Link from "next/link";
import { type CSSProperties, useEffect, useRef, useState, type ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { type FormCategory, type FormState, isAttributeRatingKey, toPayload } from "@/lib/assessment/form";
import { type LeaderScale, scaleTops } from "@/lib/assessment/scale";
import { type AttendanceValue, scaleColor } from "@/lib/calc";
import { formatPercent, formatScore } from "@/lib/format";
import {
  type FormMatch,
  groupFits,
  profileColumns,
  type ProfileRow,
  type StaffStat,
  staffScore,
} from "@/lib/player-profile/profile";
import type { SquadGroup } from "@/lib/players/squad-groups";
import type { PositionGroup } from "@/lib/playing-idea/attributes";
import type { Profile } from "@/lib/playing-idea/fit";
import type { StaffArea } from "@/lib/playing-idea/staff";
import type { PositionCode } from "@/lib/positions";
import { AVAILABILITY_DOT, type Availability } from "@/lib/staff-tabs/fitness";
import { saveFromProfile } from "./actions";
import { PositionPicker, type PositionPickerCopy } from "./assessment-form";

type Copy = PositionPickerCopy &
  Record<
    | "back"
    | "fitTitle"
    | "fitInfo"
    | "you"
    | "total"
    | "yourScore"
    | "edit"
    | "staff"
    | "ratingsInfo"
    | "legendKey"
    | "legendGood"
    | "add"
    | "addInfo"
    | "addSave"
    | "more"
    | "remove"
    | "notRated"
    | "notYours"
    | "teamTop"
    | "availability"
    | "availabilityNone"
    | "form"
    | "formInfo"
    | "formNone"
    | "formAvg"
    | "training"
    | "trainingValue"
    | "trainingNone"
    | "yourEstimate"
    | "unknown"
    | "fitness"
    | "fitnessNone"
    | "season"
    | "seasonMatches"
    | "seasonStarts"
    | "seasonMinutes"
    | "seasonRating"
    | "stepByStep"
    | "combined"
    | "saving"
    | "saved"
    | "saveFailed"
    | "lastPosition",
    string
  > & { attendanceOptions: { value: AttendanceValue; label: string }[] };

type Tiles = {
  availability: string | null;
  availabilityCode: Availability | null;
  matches: { played: number; started: number; minutes: number; avgRating: number | null; form: FormMatch[] } | null;
  attendance: number | null;
  sessions: number;
  fitness: { label: string; rating: number }[] | null;
};

const SAVE_MS = 500;
const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

export function ProfileView({
  clubId,
  playerId,
  player,
  seasonLabel,
  initial,
  form,
  profile,
  groups,
  area,
  others,
  scale,
  positions,
  phases,
  tiles,
  links,
  copy,
}: {
  clubId: string;
  playerId: string;
  player: {
    shirtNumber: string | null;
    name: string;
    squadGroupCode: SquadGroup | null;
  };
  seasonLabel: string;
  initial: FormState;
  form: FormCategory[];
  profile: Profile | null;
  /** Position groups with a requirement profile, the player's own first. */
  groups: { group: PositionGroup; label: string }[];
  area: StaffArea | null;
  /** Other leaders' submitted scores per rating key. */
  others: Record<string, StaffStat>;
  /** The leader's own scores on other players, for "Högst i laget". */
  scale: LeaderScale;
  positions: PositionCode[];
  phases: { id: string; name: string }[];
  tiles: Tiles;
  links: { list: string; card: string; combined: string };
  copy: Copy;
}) {
  const [state, setState] = useState(initial);
  const [group, setGroup] = useState<PositionGroup | null>(groups[0]?.group ?? null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [notice, setNotice] = useState("");
  const latest = useRef(state);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  async function saveNow() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const mine = ++seq.current;
    setSaveState("saving");
    const result = await saveFromProfile(clubId, playerId, toPayload(latest.current, form)).catch(() => ({
      ok: false as const,
      message: "",
    }));
    if (mine !== seq.current) return;
    setSaveState(result.ok ? "saved" : "error");
    if (!result.ok && result.message) setNotice(result.message);
  }

  function update(change: (s: FormState) => FormState, delay = SAVE_MS) {
    setNotice("");
    const next = change(latest.current);
    latest.current = next;
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(saveNow, delay);
  }

  // A pending change is saved when the leader leaves the page.
  const flush = useRef(saveNow);
  useEffect(() => {
    flush.current = saveNow;
  });
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && timer.current) void flush.current();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      if (timer.current) void flush.current();
    };
  }, []);

  // Rows added this visit stay on screen even before they have a score.
  const [added, setAdded] = useState<string[]>([]);
  const scored = new Set([...Object.keys(others), ...Object.keys(state.scores), ...added]);
  const allColumns = profileColumns({ profile, form, group, area, scored });
  // A column with nothing rated yet stays hidden; its attributes are added from the plus menu.
  const columns = allColumns.filter((c) => c.rows.length > 0);
  const fits = groupFits(profile, state.scores, others);
  const statusText =
    saveState === "saving" ? copy.saving : saveState === "saved" ? copy.saved : saveState === "error" ? copy.saveFailed : "";

  const setScore = (key: string, score: number | null) =>
    update((s) => {
      const scores = { ...s.scores };
      if (score === null) delete scores[key];
      else scores[key] = score;
      return { ...s, scores };
    });

  const ratingsPanel = (
    <Panel className="order-3 lg:order-none" title={null}>
      <div className="flex h-full flex-col gap-3">
        <div
          className={`grid flex-1 content-start gap-x-5 gap-y-4 ${
            columns.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : columns.length === 3 ? "md:grid-cols-3" : columns.length === 2 ? "md:grid-cols-2" : ""
          }`}
        >
          {columns.map((column) => (
            <section key={column.id} aria-label={column.title || undefined} className="flex min-w-0 flex-col">
              <h2
                aria-hidden={column.title ? undefined : true}
                className="border-b border-border/70 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted"
              >
                {column.title || "\u00a0"}
              </h2>
              <ul className="flex flex-col">
                {column.rows.map((row) => (
                  <RatingRow
                    key={row.key}
                    row={row}
                    mine={state.scores[row.key]}
                    others={others[row.key]}
                    topTeam={
                      scaleTops(scale[row.key] ?? [], playerId, player.squadGroupCode).team.map((s) => ({
                        name: s.name,
                        score: s.score,
                      }))
                    }
                    onChange={(score) => setScore(row.key, score)}
                    removable={isAttributeRatingKey(row.key) && row.importance === null}
                    copy={copy}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          {profile && (
            <>
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-1 rounded-sm bg-primary" />
                {copy.legendKey}
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-1 rounded-sm bg-primary/40" />
                {copy.legendGood}
              </span>
            </>
          )}
          <InfoTip label={copy.ratingsInfo}>
            <p>{copy.ratingsInfo}</p>
            {profile && <p className="mt-1">{copy.addInfo}</p>}
          </InfoTip>
        </div>
      </div>
    </Panel>
  );

  return (
    <div className="mx-auto flex w-full flex-col gap-3 px-4 py-3 lg:min-h-[calc(100dvh-4.5rem)] [@media(max-height:760px)]:gap-2 [@media(max-height:760px)]:py-2">
      {/* Header: back to the squad, the player's name and number, and the plus menu. */}
      <header className="flex items-center gap-2 card card-glow px-2 py-2 sm:gap-3 sm:px-3">
        <Link
          href={links.list}
          aria-label={copy.back}
          title={copy.back}
          className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-on-primary shadow-[0_8px_22px_-8px_var(--primary)] transition-transform hover:-translate-x-0.5 ${focusRing}`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="flex min-w-0 flex-1 items-baseline gap-2 text-lg font-semibold leading-tight sm:text-xl">
          <span className="truncate">{player.name}</span>
          {player.shirtNumber && <span className="num shrink-0 text-muted">{player.shirtNumber}</span>}
        </h1>
        <p role="status" className={`max-w-48 truncate text-xs empty:hidden ${saveState === "error" ? "text-danger" : "text-muted"}`}>
          {notice || statusText}
        </p>
        <PlusMenu
          addable={allColumns.flatMap((c) => c.addable.map((o) => ({ ...o, group: c.title })))}
          onAdd={(keys) => setAdded((a) => [...a, ...keys])}
          links={links}
          copy={copy}
        />
      </header>

      <div
        className="flex flex-col gap-3 lg:grid lg:flex-1 lg:grid-cols-[var(--pitch-col)_minmax(0,1fr)] [@media(max-height:760px)]:gap-2"
        // The left tile is wide enough to read its text and the pitch fills it
        // (TJ 2026-12-27: the pitch was squeezed). About a quarter of the window.
        // The pitch keeps its height within what the window has left, so the
        // page never scrolls on a laptop (TJ: no scrolling); it is centred in the
        // tile when that makes it narrower than the column.
        style={
          {
            "--pitch-col": "clamp(19rem, 26vw, 26rem)",
            "--pitch-w": `min(100%, max(12rem, calc((100dvh - ${PITCH_RESERVE_REM + (fits.length > 0 ? 2.25 + fits.length * 2 : 0)}rem) * 0.68)))`,
          } as CSSProperties
        }
      >
        {/* Left: positions on the pitch, and how well the player fits each position. */}
        {/* On the phone the pitch comes first, then the ratings. */}
        <Panel className="order-2 lg:order-none" title={null}>
          <PositionPicker
            positions={positions}
            value={state.positions}
            orientation="vertical"
            pitchClassName="mx-auto w-full max-w-80 lg:max-w-[var(--pitch-w)]"
            hideList
            onChange={(code, level) => {
              if (!level && Object.keys(state.positions).length <= 1) {
                setNotice(copy.lastPosition);
                return;
              }
              update((s) => {
                const next = { ...s.positions };
                if (level) next[code] = level;
                else delete next[code];
                return { ...s, positions: next };
              });
            }}
            copy={copy}
          />
          {fits.length > 0 && (
            <fieldset className="mt-3 min-w-0">
              <legend className="flex items-center gap-1 text-xs font-medium text-muted">
                {copy.fitTitle}
                <InfoTip label={copy.fitTitle}>
                  <p>{copy.fitInfo}</p>
                </InfoTip>
              </legend>
              <div className="mt-1 flex flex-col">
                {fits.map((f) => {
                  const label = groups.find((g) => g.group === f.group)?.label ?? f.group;
                  // One total, like the ratings; the split shows on hover (TJ 2026-12-27).
                  return (
                    <label
                      key={f.group}
                      className="group/fit relative flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-1.5 text-sm hover:bg-surface-muted has-[:checked]:bg-primary/10 has-[:checked]:font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-ink"
                    >
                      <input
                        type="radio"
                        name="profile-group"
                        className="accent-[var(--primary)]"
                        checked={group === f.group}
                        onChange={() => setGroup(f.group)}
                      />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <FitBar value={f.staff} />
                      <span className="w-8 text-right font-semibold tabular-nums">
                        {f.staff !== null ? Math.round(f.staff) : "–"}
                      </span>
                      <span className="sr-only">
                        {`${copy.you} ${formatScore(f.mine)}, ${copy.staff} ${formatScore(f.others)}, ${copy.total} ${formatScore(f.staff)}`}
                      </span>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-full right-0 z-20 mb-1 hidden w-36 rounded-lg border border-border bg-surface p-2 font-normal shadow-lg [@media(hover:hover)]:group-hover/fit:block"
                      >
                        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-xs">
                          <dt className="text-muted">{copy.you}</dt>
                          <dd className="text-right font-semibold tabular-nums">{formatScore(f.mine)}</dd>
                          <dt className="text-muted">{copy.staff}</dt>
                          <dd className="text-right font-semibold tabular-nums">{formatScore(f.others)}</dd>
                          <dt className="border-t border-border pt-0.5 text-muted">{copy.total}</dt>
                          <dd className="border-t border-border pt-0.5 text-right font-semibold tabular-nums">{formatScore(f.staff)}</dd>
                        </dl>
                      </div>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
        </Panel>

        {ratingsPanel}

      </div>

      {/* Bottom tiles. */}
      <div className="order-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tile title={copy.availability}>
          <p className="flex items-center gap-2 text-base font-medium">
            {tiles.availabilityCode && (
              <span aria-hidden="true" className={`size-3 rounded-full ${AVAILABILITY_DOT[tiles.availabilityCode]}`} />
            )}
            {tiles.availability ?? <span className="text-base font-normal text-muted">{copy.availabilityNone}</span>}
          </p>
        </Tile>
        {tiles.matches && (
          <Tile title={copy.form} info={copy.formInfo}>
            {tiles.matches.form.length === 0 ? (
              <p className="text-sm text-muted">{copy.formNone}</p>
            ) : (
              <div className="flex items-end gap-3">
                <div className="flex h-14 items-end gap-1" role="img" aria-label={tiles.matches.form.map((m) => `${m.opponent} ${m.rating}`).join(", ")}>
                  {tiles.matches.form.map((m, i) => (
                    <span
                      key={i}
                      title={`${m.opponent}: ${m.rating}`}
                      className="w-4 rounded-t-sm"
                      style={{ height: `${m.rating * 10}%`, background: scaleColor((m.rating - 1) / 9) }}
                    />
                  ))}
                </div>
                <p className="text-sm">
                  <span className="num block text-xl leading-none">{formatScore(tiles.matches.avgRating)}</span>
                  <span className="text-muted">{copy.formAvg.replace("{avg}", "").trim()}</span>
                </p>
              </div>
            )}
          </Tile>
        )}
        {tiles.fitness !== null && (
          <Tile title={copy.training}>
            {tiles.attendance === null ? (
              <p className="text-sm text-muted">{copy.trainingNone}</p>
            ) : (
              <p>
                <span className="num text-xl leading-none">{formatPercent(tiles.attendance)}</span>{" "}
                <span className="text-sm text-muted">{copy.trainingValue.replace("{count}", String(tiles.sessions))}</span>
              </p>
            )}
            {phases.length > 0 && (
              <details className="relative mt-1 text-sm">
                <summary className={`flex min-h-11 cursor-pointer items-center font-medium text-primary-ink hover:underline ${focusRing}`}>
                  {copy.yourEstimate}
                </summary>
                <div className="absolute bottom-full left-0 z-20 mb-1 flex w-60 flex-col gap-2 rounded-xl border border-border bg-surface p-3 shadow-lg">
                  {phases.map((phase) => (
                    <label key={phase.id} className="flex flex-col gap-1">
                      <span className="font-medium">{phase.name}</span>
                      <select
                        value={state.attendance[phase.id] ?? ""}
                        onChange={(e) =>
                          update((s) => {
                            const attendance = { ...s.attendance };
                            if (e.target.value === "") delete attendance[phase.id];
                            else attendance[phase.id] = Number(e.target.value) as AttendanceValue;
                            return { ...s, attendance };
                          })
                        }
                        className="min-h-11 rounded-lg border border-border bg-surface px-2"
                      >
                        {copy.attendanceOptions.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                        <option value="">{copy.unknown}</option>
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            )}
          </Tile>
        )}
        {tiles.fitness !== null && (
          <Tile title={copy.fitness}>
            {tiles.fitness.length === 0 ? (
              <p className="text-sm text-muted">{copy.fitnessNone}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {tiles.fitness.map((f) => (
                  <li key={f.label} className="flex items-center gap-2">
                    <span className="w-20 truncate text-muted">{f.label}</span>
                    <span className="h-2 flex-1 rounded-full bg-surface-muted">
                      <span
                        className="block h-2 rounded-full"
                        style={{ width: `${f.rating * 10}%`, background: scaleColor((f.rating - 1) / 9) }}
                      />
                    </span>
                    <span className="w-5 text-right font-semibold tabular-nums">{f.rating}</span>
                  </li>
                ))}
              </ul>
            )}
          </Tile>
        )}
        {tiles.matches && (
          <Tile title={`${copy.season} ${seasonLabel}`}>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              {(
                [
                  [copy.seasonMatches, String(tiles.matches.played)],
                  [copy.seasonStarts, String(tiles.matches.started)],
                  [copy.seasonMinutes, String(tiles.matches.minutes)],
                  [copy.seasonRating, formatScore(tiles.matches.avgRating)],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="num text-lg leading-tight">{value}</dd>
                </div>
              ))}
            </dl>
          </Tile>
        )}
      </div>
    </div>
  );
}

/** Window height (rem) the profile needs besides the pitch and the fit list:
 * top bar, header, tile padding and the bottom tiles. */
const PITCH_RESERVE_REM = 21;

function Panel({
  title,
  info,
  className,
  children,
}: {
  title: string | null;
  info?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`flex flex-col card p-3 ${className ?? ""}`}>
      {title && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-medium text-muted">{title}</h2>
          {info && (
            <InfoTip label={title} align="right">
              {info}
            </InfoTip>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

function Tile({ title, info, children }: { title: string; info?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1 card p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium text-muted">{title}</h2>
        {info && (
          <InfoTip label={title} align="right">
            <p>{info}</p>
          </InfoTip>
        )}
      </div>
      {children}
    </section>
  );
}

function FitBar({ value }: { value: number | null }) {
  return (
    <span aria-hidden="true" className="hidden h-1.5 w-12 rounded-full bg-surface-muted sm:block">
      {value !== null && (
        <span
          className="block h-1.5 rounded-full"
          style={{ width: `${value * 10}%`, background: scaleColor((value - 1) / 9) }}
        />
      )}
    </span>
  );
}

/**
 * One rating: the name and one summed score, the average of every leader's
 * submitted score with the leader's own included, rounded to a whole number.
 * Hovering shows the split (you, the rest of the staff, the total with a
 * decimal); pressing shows the same and lets the leader change their own score.
 */
function RatingRow({
  row,
  mine,
  others,
  topTeam,
  onChange,
  removable,
  copy,
}: {
  row: ProfileRow;
  mine: number | undefined;
  others: StaffStat | undefined;
  topTeam: { name: string; score: number }[];
  onChange: (score: number | null) => void;
  removable: boolean;
  copy: Copy;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const wrap = useRef<HTMLLIElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLButtonElement>("[role='dialog'] [aria-pressed='true'], [role='dialog'] button")?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) {
        setOpen(false);
        setEditing(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, editing]);

  const close = () => {
    setOpen(false);
    setEditing(false);
    trigger.current?.focus();
  };

  const total = staffScore(others, mine);
  const shown = total ? Math.round(total.avg) : null;
  const othersAvg = others && others.n > 0 ? others.sum / others.n : null;
  const color = shown !== null ? scaleColor((shown - 1) / 9) : null;
  const marker =
    row.importance === 3 ? "bg-primary" : row.importance === 2 ? "bg-primary/40" : "bg-transparent";

  const split = (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-xs">
      <dt className="text-muted">{copy.you}</dt>
      <dd className="text-right font-semibold tabular-nums">{mine ?? "–"}</dd>
      <dt className="text-muted">
        {copy.staff}
        {others && others.n > 0 ? ` (${others.n})` : ""}
      </dt>
      <dd className="text-right font-semibold tabular-nums">{othersAvg !== null ? formatScore(othersAvg) : "–"}</dd>
      <dt className="border-t border-border pt-0.5 text-muted">{copy.total}</dt>
      <dd className="border-t border-border pt-0.5 text-right font-semibold tabular-nums">
        {total ? formatScore(total.avg) : "–"}
      </dd>
    </dl>
  );

  return (
    <li
      ref={wrap}
      className="group relative flex min-h-11 items-center gap-2 border-b border-border/50 last:border-b-0"
    >
      <span aria-hidden="true" className={`h-4 w-0.5 shrink-0 rounded-full ${marker}`} />
      <span className="min-w-0 flex-1 truncate text-[13px] text-foreground/85" title={row.question ?? undefined}>
        {row.name}
      </span>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${row.name}: ${copy.total.toLowerCase()} ${shown ?? copy.notRated}, ${copy.you.toLowerCase()} ${mine ?? copy.notRated}`}
        onClick={() => setOpen(!open)}
        className={`-my-0.5 grid size-11 shrink-0 place-items-center rounded-md ${focusRing}`}
      >
        <span
          className={`grid h-8 w-9 place-items-center rounded-md text-sm font-semibold tabular-nums transition-colors ${
            color ? "text-foreground" : "border border-dashed border-border text-muted"
          }`}
          style={
            color
              ? {
                  background: `color-mix(in srgb, ${color} 22%, transparent)`,
                  boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 55%, transparent)`,
                }
              : undefined
          }
        >
          {shown ?? "–"}
        </span>
      </button>

      {/* Hover: the split, plus the pencil so a mouse user can change their
          score straight from here (TJ 2026-12-27). The box touches the score
          and stays open while the pointer is on it. Keyboard and touch users
          press the score instead, so the pencil here is out of the tab order. */}
      {!open && (
        <div
          aria-hidden="true"
          className="absolute right-11 top-1/2 z-20 hidden w-40 -translate-y-1/2 rounded-lg border border-border bg-surface py-1.5 pl-2 pr-1 shadow-lg [@media(hover:hover)]:group-has-[button:hover]:block [@media(hover:hover)]:hover:block"
        >
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1 pt-0.5">{split}</div>
            {row.editable && (
              <button
                type="button"
                tabIndex={-1}
                title={copy.edit}
                onClick={() => {
                  setOpen(true);
                  setEditing(true);
                }}
                className="grid size-6 shrink-0 place-items-center rounded text-muted hover:bg-foreground/5 hover:text-foreground"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>
            )}
          </div>
        </div>
      )}

      {open && (
        <div
          role="dialog"
          aria-label={row.name}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
          }}
          className={`absolute right-0 top-full z-30 mt-1 flex flex-col gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-2 shadow-lg ${
            editing ? "w-[min(22rem,calc(100vw-2.5rem))]" : "w-48"
          }`}
        >
          {/* No close button (TJ): pressing anywhere outside, or Escape, closes the box. */}
          <div className={`flex items-center justify-between gap-2 ${row.editable && !editing ? "-my-2" : ""}`}>
            <p className="min-w-0 truncate text-xs font-semibold">{row.name}</p>
            {row.editable && !editing && (
              // Discreet on purpose (TJ): only a pencil icon, the word is the accessible name. 44 px touch area.
              <button
                type="button"
                aria-label={copy.edit}
                title={copy.edit}
                onClick={() => setEditing(true)}
                className={`-mr-2 grid min-h-11 min-w-11 shrink-0 place-items-center rounded text-muted hover:text-foreground ${focusRing}`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>
            )}
          </div>
          {split}
          {!row.editable && <p className="text-[11px] text-muted">{copy.notYours}</p>}
          {row.editable && editing && (
            <>
              {/* One row, lowest to highest: one press saves and the profile updates at once. */}
              <div className="flex gap-0.5" role="group" aria-label={copy.yourScore}>
                {SCORES.map((score) => (
                  <button
                    key={score}
                    type="button"
                    aria-pressed={mine === score}
                    onClick={() => {
                      onChange(score);
                      close();
                    }}
                    className={`grid min-h-11 min-w-0 flex-1 place-items-center rounded-md text-sm font-semibold tabular-nums hover:bg-surface-muted aria-pressed:bg-primary aria-pressed:text-on-primary ${focusRing}`}
                    style={mine === score ? undefined : { boxShadow: `inset 0 -3px 0 ${scaleColor((score - 1) / 9)}` }}
                  >
                    {score}
                  </button>
                ))}
              </div>
              <div
                className={`flex items-center justify-between gap-2 text-[11px] text-muted ${
                  removable && mine !== undefined ? "-my-2" : ""
                }`}
              >
                <span>
                  {topTeam.length > 0 && (
                    <>
                      {copy.teamTop}: <span className="font-semibold text-foreground">{topTeam[0].score}</span>{" "}
                      {topTeam
                        .slice(0, 2)
                        .map((s) => s.name.split(" ")[0])
                        .join(", ")}
                    </>
                  )}
                </span>
                {removable && mine !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange(null);
                      close();
                    }}
                    className={`min-h-11 shrink-0 rounded px-1 text-danger hover:underline ${focusRing}`}
                  >
                    {copy.remove}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * The plus in the header's corner: the combined assessment, the step-by-step
 * card, and adding attributes to rate beyond what the position asks.
 */
function PlusMenu({
  addable,
  onAdd,
  links,
  copy,
}: {
  addable: { key: string; name: string; group: string }[];
  onAdd: (keys: string[]) => void;
  links: { card: string; combined: string };
  copy: Copy;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>("[role='menu'] a, [role='menu'] button, [role='dialog'] input")?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, adding]);

  function close(focus = true) {
    setOpen(false);
    setAdding(false);
    setPicked([]);
    if (focus) trigger.current?.focus();
  }

  const groups = [...new Set(addable.map((o) => o.group))];
  const item = `flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-muted ${focusRing}`;

  return (
    <div ref={wrap} className="relative shrink-0" onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          close();
        }
      }}>
      <button
        ref={trigger}
        type="button"
        aria-label={copy.more}
        title={copy.more}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className={`grid size-11 place-items-center rounded-2xl border border-border text-foreground transition-transform hover:bg-surface-muted aria-expanded:rotate-45 ${focusRing}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      {open && !adding && (
        <div
          role="menu"
          aria-label={copy.more}
          className="absolute right-0 top-full z-30 mt-1 flex w-60 flex-col gap-0.5 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
        >
          <Link role="menuitem" href={links.combined} className={item}>
            {copy.combined}
          </Link>
          <Link role="menuitem" href={links.card} className={item}>
            {copy.stepByStep}
          </Link>
          {addable.length > 0 && (
            <button role="menuitem" type="button" onClick={() => setAdding(true)} className={item}>
              {copy.add}
            </button>
          )}
        </div>
      )}
      {open && adding && (
        <div
          role="dialog"
          aria-label={copy.add}
          className="absolute right-0 top-full z-30 mt-1 flex max-h-[70vh] w-72 flex-col gap-2 rounded-xl border border-border bg-surface p-2 shadow-lg"
        >
          <div className="flex items-center gap-1 px-1 text-sm font-semibold">
            {copy.add}
            <InfoTip label={copy.add} align="right">
              <p>{copy.addInfo}</p>
            </InfoTip>
          </div>
          <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
            {groups.map((g) => (
              <fieldset key={g} className="min-w-0">
                {g && <legend className="px-1 text-xs font-medium text-muted">{g}</legend>}
                {addable
                  .filter((o) => o.group === g)
                  .map((o) => (
                    <label
                      key={o.key}
                      className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-1.5 text-sm hover:bg-surface-muted has-[:checked]:bg-primary/10 has-[:checked]:font-semibold"
                    >
                      <input
                        type="checkbox"
                        className="accent-[var(--primary)]"
                        checked={picked.includes(o.key)}
                        onChange={(e) =>
                          setPicked((p) => (e.target.checked ? [...p, o.key] : p.filter((k) => k !== o.key)))
                        }
                      />
                      {o.name}
                    </label>
                  ))}
              </fieldset>
            ))}
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => {
                onAdd(picked);
                close();
              }}
              className={`min-h-11 flex-1 rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary disabled:opacity-50 ${focusRing}`}
            >
              {copy.addSave}
            </button>
            <button
              type="button"
              onClick={() => close()}
              className={`min-h-11 flex-1 rounded-lg px-3 text-sm text-muted hover:bg-surface-muted ${focusRing}`}
            >
              {copy.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
