"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { type FormCategory, type FormState, isAttributeRatingKey, MAX_COMMENT_LENGTH, toPayload } from "@/lib/assessment/form";
import { type LeaderScale, scaleTops } from "@/lib/assessment/scale";
import { type AttendanceValue, scaleColor } from "@/lib/calc";
import { formatPercent, formatScore } from "@/lib/format";
import {
  averageOf,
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
import type { PositionCode, PositionLevel } from "@/lib/positions";
import { AVAILABILITY_DOT, type Availability } from "@/lib/staff-tabs/fitness";
import { saveFromProfile } from "./actions";
import { PositionPicker, type PositionPickerCopy } from "./assessment-form";

type Copy = PositionPickerCopy &
  Record<
    | "back"
    | "positions"
    | "positionsInfo"
    | "fitTitle"
    | "fitInfo"
    | "you"
    | "staff"
    | "ratingsInfo"
    | "legendKey"
    | "legendGood"
    | "add"
    | "addInfo"
    | "remove"
    | "notRated"
    | "notYours"
    | "teamTop"
    | "ageValue"
    | "contract"
    | "assessedByValue"
    | "yourComment"
    | "commentPlaceholder"
    | "staffComments"
    | "noComments"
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
    | "average"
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
  staffCount,
  scale,
  positions,
  phases,
  comments,
  tiles,
  links,
  copy,
}: {
  clubId: string;
  playerId: string;
  player: {
    shirtNumber: string | null;
    name: string;
    squadGroup: string | null;
    squadGroupCode: SquadGroup | null;
    age: number | null;
    birthYear: number | null;
    contractUntil: number | null;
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
  staffCount: number;
  /** The leader's own scores on other players, for "Högst i laget". */
  scale: LeaderScale;
  positions: PositionCode[];
  phases: { id: string; name: string }[];
  comments: { by: string | null; text: string }[];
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
  const columns = profileColumns({ profile, form, group, area, scored });
  const rows = columns.flatMap((c) => c.rows);
  const fits = groupFits(profile, state.scores, others);
  const fit = fits.find((f) => f.group === group) ?? null;
  const myAverage = averageOf(rows.map((r) => state.scores[r.key]));
  const staffAverage = averageOf(rows.map((r) => staffScore(others[r.key], state.scores[r.key])?.avg));

  const positionLine = (Object.entries(state.positions) as [PositionCode, PositionLevel][])
    .sort((a, b) => b[1] - a[1])
    .filter(([, level], _, all) => level === all[0][1])
    .map(([code]) => copy.positionLabels[code])
    .join(" / ");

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
    <Panel className="order-2 lg:order-none" title={null}>
      <div className="flex h-full flex-col gap-3">
        <div
          className={`grid flex-1 content-start gap-x-5 gap-y-4 ${
            columns.length >= 3 ? "md:grid-cols-3" : columns.length === 2 ? "md:grid-cols-2" : ""
          }`}
        >
          {columns.map((column) => (
            <section key={column.id} aria-label={column.title || undefined} className="flex min-w-0 flex-col">
              <div className="flex items-end justify-between gap-2 border-b border-border pb-1 text-xs text-muted">
                <h2 className="font-semibold uppercase tracking-wide">{column.title}</h2>
                <span className="flex shrink-0 gap-1" aria-hidden="true">
                  <span className="w-11 text-center">{copy.you}</span>
                  <span className="w-11 text-center">{copy.staff}</span>
                </span>
              </div>
              <ul className="flex flex-col">
                {column.rows.map((row) => (
                  <RatingRow
                    key={row.key}
                    row={row}
                    mine={state.scores[row.key]}
                    staff={staffScore(others[row.key], state.scores[row.key])}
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
              {column.addable.length > 0 && (
                <AddAttribute
                  options={column.addable}
                  label={copy.add}
                  onAdd={(key) => setAdded((a) => [...a, key])}
                />
              )}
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
        <div className="grid gap-x-5 gap-y-3 border-t border-border pt-3 md:grid-cols-2">
          <div>
            <label htmlFor="profile-comment" className="block text-xs font-semibold uppercase tracking-wide text-muted">
              {copy.yourComment}
            </label>
            <textarea
              id="profile-comment"
              value={state.comment}
              maxLength={MAX_COMMENT_LENGTH}
              rows={3}
              placeholder={copy.commentPlaceholder}
              onChange={(e) => update((s) => ({ ...s, comment: e.target.value }), 1200)}
              onBlur={() => {
                if (timer.current) void saveNow();
              }}
              className={`mt-1 w-full resize-none rounded-lg border border-border bg-surface p-2 text-sm ${focusRing}`}
            />
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{copy.staffComments}</h2>
            {comments.length === 0 ? (
              <p className="mt-1 text-sm text-muted">{copy.noComments}</p>
            ) : (
              <ul className="mt-1 flex flex-col gap-1.5 text-sm">
                {comments.slice(0, 3).map((c, i) => (
                  <li key={i} className="line-clamp-2" title={c.text}>
                    {c.by && <span className="font-semibold">{c.by}: </span>}
                    {c.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );

  return (
    <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-3 px-4 py-3">
      {/* Header: who the player is, and the headline numbers. */}
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-surface px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {player.shirtNumber && (
            <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-primary text-xl font-bold text-on-primary">
              {player.shirtNumber}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold leading-tight">{player.name}</h1>
            <p className="text-sm text-muted">
              {[
                positionLine || player.squadGroup,
                player.age !== null && player.birthYear !== null
                  ? copy.ageValue.replace("{age}", String(player.age)).replace("{year}", String(player.birthYear))
                  : null,
                player.contractUntil !== null ? `${copy.contract} ${player.contractUntil}` : null,
                copy.assessedByValue.replace("{count}", String(staffCount)),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {fit && (
            <Headline
              label={`${copy.fitTitle} · ${groups.find((g) => g.group === group)?.label ?? ""}`}
              mine={fit.mine}
              staff={fit.staff}
              copy={copy}
            />
          )}
          <Headline label={copy.average} mine={myAverage} staff={staffAverage} copy={copy} />
          <div className="flex flex-col items-end gap-1">
            <div className="flex flex-wrap justify-end gap-2">
              <Link
                href={links.list}
                className={`inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted ${focusRing}`}
              >
                {copy.back}
              </Link>
              <Link
                href={links.card}
                className={`inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted ${focusRing}`}
              >
                {copy.stepByStep}
              </Link>
              <Link
                href={links.combined}
                className={`inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted ${focusRing}`}
              >
                {copy.combined}
              </Link>
            </div>
            <p role="status" className={`min-h-4 text-xs ${saveState === "error" ? "text-danger" : "text-muted"}`}>
              {notice || statusText}
            </p>
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[19rem_minmax(0,1fr)]">
        {/* Left: positions on the pitch, and how well the player fits each position. */}
        <Panel
          className="order-3 lg:order-none"
          title={copy.positions}
          info={<p>{copy.positionsInfo}</p>}
        >
          <PositionPicker
            positions={positions}
            value={state.positions}
            orientation="horizontal"
            pitchClassName="w-full"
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
              <legend className="flex w-full items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                <span className="flex items-center gap-1">
                  {copy.fitTitle}
                  <InfoTip label={copy.fitTitle}>
                    <p>{copy.fitInfo}</p>
                  </InfoTip>
                </span>
                <span className="flex items-center gap-0 normal-case">
                  <span className="w-9 text-center">{copy.you}</span>
                  <span className="w-12 text-center">{copy.staff}</span>
                </span>
              </legend>
              <div className="mt-1 flex flex-col">
                {fits.map((f) => {
                  const label = groups.find((g) => g.group === f.group)?.label ?? f.group;
                  return (
                    <label
                      key={f.group}
                      className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 text-sm hover:bg-surface-muted has-[:checked]:bg-primary/10 has-[:checked]:font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-ink"
                    >
                      <input
                        type="radio"
                        name="profile-group"
                        className="accent-[var(--primary)]"
                        checked={group === f.group}
                        onChange={() => setGroup(f.group)}
                      />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <FitBar value={f.mine} />
                      <span className="w-9 text-center font-semibold tabular-nums">{formatScore(f.mine)}</span>
                      <span className="w-12 text-center text-muted tabular-nums">{formatScore(f.staff)}</span>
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
          <p className="flex items-center gap-2 text-lg font-semibold">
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
                  <span className="block text-2xl font-bold">{formatScore(tiles.matches.avgRating)}</span>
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
                <span className="text-2xl font-bold">{formatPercent(tiles.attendance)}</span>{" "}
                <span className="text-sm text-muted">{copy.trainingValue.replace("{count}", String(tiles.sessions))}</span>
              </p>
            )}
            {phases.length > 0 && (
              <details className="relative mt-1 text-sm">
                <summary className={`flex min-h-11 cursor-pointer items-center underline ${focusRing}`}>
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
                  <dd className="text-lg font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </Tile>
        )}
      </div>
    </div>
  );
}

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
    <section className={`flex flex-col rounded-xl border border-border bg-surface p-3 ${className ?? ""}`}>
      {title && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h2>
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
    <section className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h2>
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

function Headline({
  label,
  mine,
  staff,
  copy,
}: {
  label: string;
  mine: number | null;
  staff: number | null;
  copy: Pick<Copy, "you" | "staff">;
}) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-muted">{label}</span>
      <span className="flex items-baseline gap-3">
        <span>
          <span className="text-2xl font-bold tabular-nums">{formatScore(mine)}</span>{" "}
          <span className="text-xs text-muted">{copy.you}</span>
        </span>
        <span>
          <span className="text-lg font-semibold tabular-nums text-muted">{formatScore(staff)}</span>{" "}
          <span className="text-xs text-muted">{copy.staff}</span>
        </span>
      </span>
    </div>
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

/** One rating: name, the leader's own score (press to change) and the staff's average. */
function RatingRow({
  row,
  mine,
  staff,
  topTeam,
  onChange,
  removable,
  copy,
}: {
  row: ProfileRow;
  mine: number | undefined;
  staff: ReturnType<typeof staffScore>;
  topTeam: { name: string; score: number }[];
  onChange: (score: number | null) => void;
  removable: boolean;
  copy: Copy;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLLIElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLButtonElement>("[aria-pressed='true'], [role='dialog'] button")?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const tint =
    row.importance === 3
      ? "border-l-primary bg-primary/10"
      : row.importance === 2
        ? "border-l-primary/40 bg-primary/5"
        : "border-l-transparent";

  return (
    <li ref={wrap} className={`relative flex items-center gap-2 border-b border-l-4 border-b-border/60 pl-2 ${tint}`}>
      <span className="min-w-0 flex-1 truncate text-sm" title={row.question ?? undefined}>
        {row.name}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {row.editable ? (
          <button
            ref={trigger}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={`${row.name}: ${mine ?? copy.notRated}`}
            onClick={() => setOpen(!open)}
            className={`grid size-11 place-items-center rounded-md text-base font-bold tabular-nums ${
              mine === undefined ? "border border-dashed border-border text-muted" : "text-foreground"
            } ${focusRing}`}
            style={mine !== undefined ? { background: scaleColor((mine - 1) / 9) } : undefined}
          >
            {mine ?? "–"}
          </button>
        ) : (
          <span
            title={copy.notYours}
            className="grid size-11 place-items-center text-base font-bold text-muted tabular-nums"
          >
            {mine ?? "–"}
          </span>
        )}
        <span
          className="w-11 text-center text-sm text-muted tabular-nums"
          title={staff ? `${staff.n} · ${staff.min}–${staff.max}` : undefined}
        >
          {staff ? formatScore(staff.avg) : "–"}
        </span>
      </span>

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
          className="absolute right-0 top-full z-30 mt-1 flex w-64 flex-col gap-2 rounded-xl border border-border bg-surface p-2 shadow-lg"
        >
          <p className="px-1 text-sm font-semibold">{row.name}</p>
          {row.question && <p className="px-1 text-xs text-muted">{row.question}</p>}
          <div className="grid grid-cols-5 gap-1">
            {SCORES.map((score) => (
              <button
                key={score}
                type="button"
                aria-pressed={mine === score}
                onClick={() => {
                  onChange(score);
                  close();
                }}
                className={`grid min-h-11 place-items-center rounded-lg border border-border font-semibold hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary ${focusRing}`}
              >
                {score}
              </button>
            ))}
          </div>
          {topTeam.length > 0 && (
            <p className="px-1 text-xs text-muted">
              {copy.teamTop}: <span className="font-semibold text-foreground">{topTeam[0].score}</span>{" "}
              {topTeam
                .slice(0, 2)
                .map((s) => s.name.split(" ")[0])
                .join(", ")}
            </p>
          )}
          <div className="flex gap-1">
            {removable && mine !== undefined && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  close();
                }}
                className={`min-h-11 flex-1 rounded-lg px-2 text-left text-sm text-danger hover:bg-surface-muted ${focusRing}`}
              >
                {copy.remove}
              </button>
            )}
            <button
              type="button"
              onClick={close}
              className={`min-h-11 flex-1 rounded-lg px-2 text-left text-sm text-muted hover:bg-surface-muted ${focusRing}`}
            >
              {copy.close}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function AddAttribute({
  options,
  label,
  onAdd,
}: {
  options: { key: string; name: string }[];
  label: string;
  onAdd: (key: string) => void;
}) {
  return (
    <label className="mt-1 flex items-center gap-2 text-sm text-muted">
      <span className="sr-only">{label}</span>
      <select
        value=""
        onChange={(e) => {
          if (e.target.value) onAdd(e.target.value);
        }}
        className={`min-h-11 w-full rounded-lg border border-dashed border-border bg-transparent px-2 ${focusRing}`}
      >
        <option value="">+ {label}</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}
