"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { levelBackground } from "@/components/pitch";
import { type FormCategory, type FormState, MAX_COMMENT_LENGTH, toPayload } from "@/lib/assessment/form";
import {
  answeredCount,
  nextPositionLevel,
  parseScoreInput,
  ratingColumns,
  type RatingColumn,
  type RowStatus,
  rowStatus,
} from "@/lib/assessment/quick";
import type { AssessmentStatus, AttendanceValue } from "@/lib/calc";
import type { SquadGroup } from "@/lib/players/squad-groups";
import type { PositionCode, PositionLevel } from "@/lib/positions";
import { saveDraft, submitAssessments } from "../[playerId]/actions";
import { choiceClass, RatingScale } from "../[playerId]/assessment-form";

export type QuickPlayer = {
  id: string;
  shirtNumber: string | null;
  fullName: string;
  squadGroup: SquadGroup | null;
  saved: "none" | AssessmentStatus;
  initial: FormState;
};

type Copy = Record<
  | "viewTable"
  | "viewStep"
  | "viewLabel"
  | "question"
  | "previous"
  | "next"
  | "stepOf"
  | "player"
  | "positions"
  | "positionsHint"
  | "noPositions"
  | "positionNone"
  | "attendance"
  | "attendanceHint"
  | "unknown"
  | "comment"
  | "commentHint"
  | "more"
  | "moreLabel"
  | "done"
  | "scoreLabel"
  | "scoreHint"
  | "ratingsHint"
  | "answered"
  | "skippedHint"
  | "submittedHint"
  | "readyCount"
  | "noneReady"
  | "submit"
  | "submitting"
  | "submittedCount"
  | "failedCount"
  | "saving"
  | "saved"
  | "saveFailed"
  | "openCard",
  string
> & {
  status: Record<RowStatus, string>;
  levels: Record<PositionLevel, string>;
  positionLabels: Record<PositionCode, string>;
  attendanceOptions: { value: AttendanceValue; label: string }[];
  groups: Record<SquadGroup, string>;
};

type Step =
  | { kind: "rating"; column: RatingColumn }
  | { kind: "positions" }
  | { kind: "attendance"; phase: { id: string; name: string } }
  | { kind: "comment" };

type View = "table" | "step";

const AUTOSAVE_MS = 800;
const WIDE_SCREEN = "(min-width: 1024px)";

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE_SCREEN);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const isWide = () => window.matchMedia(WIDE_SCREEN).matches;

const STATUS_CLASS: Record<RowStatus, string> = {
  none: "border-border bg-surface-muted text-muted",
  draft: "border-scale-mid bg-scale-mid/20",
  ready: "border-primary bg-surface font-semibold",
  submitted: "border-primary/40 bg-primary/10 text-primary-ink",
  skipped: "border-dashed border-border bg-surface text-muted",
};

const fill = (template: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);

const buttonClass =
  "min-h-11 rounded-lg border border-border bg-surface px-3 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink disabled:opacity-60";

export function QuickTable({
  clubId,
  players,
  categories,
  phases,
  positions,
  copy,
}: {
  clubId: string;
  players: QuickPlayer[];
  categories: FormCategory[];
  phases: { id: string; name: string }[];
  positions: PositionCode[];
  copy: Copy;
}) {
  const columns = ratingColumns(categories);
  const steps: Step[] = [
    ...columns.map((column) => ({ kind: "rating" as const, column })),
    { kind: "positions" as const },
    ...phases.map((phase) => ({ kind: "attendance" as const, phase })),
    { kind: "comment" as const },
  ];

  const [answers, setAnswers] = useState<Record<string, FormState>>(() =>
    Object.fromEntries(players.map((p) => [p.id, p.initial])),
  );
  const [saved, setSaved] = useState<Record<string, QuickPlayer["saved"]>>(() =>
    Object.fromEntries(players.map((p) => [p.id, p.saved])),
  );
  const [changed, setChanged] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  // Until the leader picks a view, wide screens show the table and phones go
  // one question at a time. The server renders the phone view.
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false);
  const [picked, setView] = useState<View | null>(null);
  const view: View = picked ?? (wide ? "table" : "step");
  const [stepIndex, setStepIndex] = useState(0);
  const [details, setDetails] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, startSubmit] = useTransition();

  const latest = useRef(answers);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const seq = useRef(new Map<string, number>());

  const statusOf = (id: string) => rowStatus(answers[id], categories, saved[id], changed.has(id));

  async function saveNow(playerId: string) {
    const timer = timers.current.get(playerId);
    if (timer) clearTimeout(timer);
    timers.current.delete(playerId);
    const n = (seq.current.get(playerId) ?? 0) + 1;
    seq.current.set(playerId, n);
    setSaving((s) => new Set(s).add(playerId));
    const res = await saveDraft(clubId, playerId, toPayload(latest.current[playerId], categories)).catch(() => ({
      ok: false as const,
      message: "",
    }));
    if (seq.current.get(playerId) !== n) return;
    setSaving((s) => {
      const next = new Set(s);
      next.delete(playerId);
      return next;
    });
    setFailed((s) => {
      const next = new Set(s);
      if (res.ok) next.delete(playerId);
      else next.add(playerId);
      return next;
    });
    if (res.ok) setSaved((s) => (s[playerId] === "none" ? { ...s, [playerId]: "draft" } : s));
  }

  function update(playerId: string, change: (s: FormState) => FormState) {
    if (saved[playerId] === "skipped") return;
    setResult(null);
    const next = {
      ...latest.current,
      [playerId]: change(latest.current[playerId]),
    };
    latest.current = next;
    setAnswers(next);
    if (saved[playerId] === "submitted") {
      // A submitted assessment changes only when it is submitted again.
      setChanged((s) => new Set(s).add(playerId));
      return;
    }
    const timer = timers.current.get(playerId);
    if (timer) clearTimeout(timer);
    setSaving((s) => new Set(s).add(playerId));
    timers.current.set(
      playerId,
      setTimeout(() => void saveNow(playerId), AUTOSAVE_MS),
    );
  }

  const setScore = (playerId: string, key: string, score: number | null) =>
    update(playerId, (s) => {
      const scores = { ...s.scores };
      if (score === null) delete scores[key];
      else scores[key] = score;
      return { ...s, scores };
    });

  const cyclePosition = (playerId: string, code: PositionCode) =>
    update(playerId, (s) => {
      const level = nextPositionLevel(s.positions[code]);
      const next = { ...s.positions };
      if (level) next[code] = level;
      else delete next[code];
      return { ...s, positions: next };
    });

  const setAttendance = (playerId: string, phaseId: string, value: AttendanceValue | null) =>
    update(playerId, (s) => {
      const attendance = { ...s.attendance };
      if (value === null) delete attendance[phaseId];
      else attendance[phaseId] = value;
      return { ...s, attendance };
    });

  const setComment = (playerId: string, comment: string) => update(playerId, (s) => ({ ...s, comment }));

  // Save pending drafts when the leader leaves the tab or the page, and warn
  // before closing it with unsaved or unsubmitted changes.
  const flushAll = useRef(() => {});
  useEffect(() => {
    flushAll.current = () => {
      for (const id of [...timers.current.keys()]) void saveNow(id);
    };
  });
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flushAll.current();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (timers.current.size > 0 || changed.size > 0) e.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [changed]);
  useEffect(() => () => flushAll.current(), []);

  const ready = players.filter((p) => statusOf(p.id) === "ready");

  function handleSubmit() {
    if (ready.length === 0) return;
    const ids = ready.map((p) => p.id);
    // Submitting saves the answers, so pending draft saves are not needed.
    for (const id of ids) {
      const timer = timers.current.get(id);
      if (timer) clearTimeout(timer);
      timers.current.delete(id);
      seq.current.set(id, (seq.current.get(id) ?? 0) + 1);
    }
    setSaving((s) => new Set([...s].filter((id) => !ids.includes(id))));
    startSubmit(async () => {
      const res = await submitAssessments(
        clubId,
        ids.map((playerId) => ({
          playerId,
          input: toPayload(latest.current[playerId], categories),
        })),
      ).catch(() => ({ ok: false as const, message: copy.saveFailed }));
      if (!res.ok) {
        setResult({ text: res.message, error: true });
        return;
      }
      const okIds = ids.filter((id) => res.results[id]?.ok);
      const failedIds = ids.filter((id) => !res.results[id]?.ok);
      setSaved((s) => ({
        ...s,
        ...Object.fromEntries(okIds.map((id) => [id, "submitted" as const])),
      }));
      setChanged((s) => new Set([...s].filter((id) => !okIds.includes(id))));
      const names = failedIds.map((id) => players.find((p) => p.id === id)?.fullName ?? "").join(", ");
      setResult({
        text: [
          okIds.length > 0 ? fill(copy.submittedCount, { count: okIds.length }) : "",
          failedIds.length > 0 ? fill(copy.failedCount, { count: failedIds.length, names }) : "",
        ]
          .filter(Boolean)
          .join(" "),
        error: failedIds.length > 0,
      });
    });
  }

  const saveText = failed.size > 0 ? copy.saveFailed : saving.size > 0 ? copy.saving : copy.saved;
  const anySaveActivity = failed.size > 0 || saving.size > 0 || Object.values(saved).some((s) => s !== "none");

  const step = steps[Math.min(stepIndex, steps.length - 1)];
  const detailsPlayer = players.find((p) => p.id === details) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={copy.viewLabel} className="flex gap-2">
        {(["table", "step"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={`${buttonClass} aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary`}
          >
            {v === "table" ? copy.viewTable : copy.viewStep}
          </button>
        ))}
      </div>

      {view === "table" ? (
        // Wider than the page column so six or more rating columns fit.
        <div className="w-[min(80rem,calc(100vw-2rem))] self-center">
          <p className="mb-2 text-sm text-muted">{copy.scoreHint}</p>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left">
                  <th scope="col" className="sticky left-0 z-10 bg-surface-muted px-3 py-2 font-semibold">
                    {copy.player}
                  </th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      title={c.question ?? c.label}
                      className="px-1 py-2 text-center font-semibold"
                    >
                      <span className="block max-w-24 truncate">{c.shortLabel}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-2 py-2 font-semibold">
                    {copy.positions}
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    <span className="sr-only">{copy.more}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {players.map((p, row) => {
                  const status = statusOf(p.id);
                  const state = answers[p.id];
                  const locked = status === "skipped";
                  const count = answeredCount(state, categories);
                  const chosen = positions.filter((code) => state.positions[code]);
                  return (
                    <tr key={p.id} className={`border-b border-border last:border-b-0 ${locked ? "opacity-60" : ""}`}>
                      <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-1.5 text-left font-normal">
                        <span className="flex items-center gap-2">
                          <span className="w-6 shrink-0 text-right font-mono text-muted">{p.shirtNumber ?? "–"}</span>
                          <span className="flex min-w-0 flex-col">
                            <Link
                              href={`/klubb/${clubId}/spelare/${p.id}`}
                              aria-label={fill(copy.openCard, {
                                name: p.fullName,
                              })}
                              className="flex min-h-11 max-w-44 items-center truncate font-medium underline-offset-2 hover:underline"
                            >
                              {p.fullName}
                            </Link>
                            <StatusChip status={status} copy={copy} count={count} />
                          </span>
                        </span>
                      </th>
                      {columns.map((c, col) => (
                        <td key={c.key} className="px-1 py-1.5 text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={2}
                            data-cell={`${row}:${col}`}
                            aria-label={fill(copy.scoreLabel, {
                              question: c.label,
                              name: p.fullName,
                            })}
                            disabled={locked}
                            value={state.scores[c.key] ?? ""}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const parsed = parseScoreInput(e.target.value);
                              if (parsed === "invalid") return;
                              setScore(p.id, c.key, parsed === "empty" ? null : parsed);
                            }}
                            onKeyDown={(e) => {
                              const move = (dRow: number, dCol: number) => {
                                const target = document.querySelector<HTMLInputElement>(
                                  `[data-cell="${row + dRow}:${col + dCol}"]`,
                                );
                                if (target) {
                                  e.preventDefault();
                                  target.focus();
                                }
                              };
                              if (e.key === "Enter" || e.key === "ArrowDown") move(1, 0);
                              else if (e.key === "ArrowUp") move(-1, 0);
                            }}
                            className="size-10 rounded-md border border-border bg-surface text-center text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary-ink disabled:bg-surface-muted"
                          />
                        </td>
                      ))}
                      <td className="px-2 py-1.5">
                        <span className="flex max-w-48 flex-wrap gap-1">
                          {chosen.length === 0 ? (
                            <span className="text-muted">{copy.noPositions}</span>
                          ) : (
                            chosen.map((code) => (
                              <span
                                key={code}
                                title={`${copy.positionLabels[code]}: ${copy.levels[state.positions[code]!]}`}
                                className="rounded-full border border-border px-2 py-0.5 text-xs font-semibold"
                                style={{
                                  background: levelBackground(state.positions[code]),
                                }}
                              >
                                {code}
                              </span>
                            ))
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => setDetails(p.id)}
                          aria-label={fill(copy.moreLabel, {
                            name: p.fullName,
                          })}
                          className={buttonClass}
                        >
                          {copy.more}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <StepView
          step={step}
          stepIndex={Math.min(stepIndex, steps.length - 1)}
          steps={steps}
          onStep={setStepIndex}
          players={players}
          answers={answers}
          statusOf={statusOf}
          positions={positions}
          onScore={setScore}
          onPosition={cyclePosition}
          onAttendance={setAttendance}
          onComment={setComment}
          categories={categories}
          clubId={clubId}
          copy={copy}
        />
      )}

      <DetailsDialog
        player={detailsPlayer}
        state={detailsPlayer ? answers[detailsPlayer.id] : null}
        positions={positions}
        phases={phases}
        onPosition={cyclePosition}
        onAttendance={setAttendance}
        onComment={setComment}
        onClose={() => setDetails(null)}
        copy={copy}
      />

      <div
        className={`sticky bottom-0 flex flex-col gap-2 border-t border-border bg-surface px-4 py-3 ${
          view === "table" ? "w-[min(80rem,calc(100vw-2rem))] self-center" : "-mx-4"
        }`}
      >
        {result && (
          <p role={result.error ? "alert" : "status"} className={`text-sm ${result.error ? "text-danger" : ""}`}>
            {result.text}
          </p>
        )}
        {changed.size > 0 && <p className="text-sm text-muted">{copy.submittedHint}</p>}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col text-sm">
            <span>{ready.length > 0 ? fill(copy.readyCount, { count: ready.length }) : copy.noneReady}</span>
            <span role="status" className={failed.size > 0 ? "text-danger" : "text-muted"}>
              {anySaveActivity ? saveText : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || ready.length === 0}
            className="min-h-11 shrink-0 rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink disabled:opacity-60"
          >
            {submitting ? copy.submitting : fill(copy.submit, { count: ready.length })}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusChip({
  status,
  copy,
  count,
}: {
  status: RowStatus;
  copy: Copy;
  count: { done: number; total: number };
}) {
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <span className={`rounded-full border px-2 py-px ${STATUS_CLASS[status]}`}>{copy.status[status]}</span>
      {status === "draft" && (
        <span className="text-muted">{fill(copy.answered, { done: count.done, total: count.total })}</span>
      )}
    </span>
  );
}

function StepView({
  step,
  stepIndex,
  steps,
  onStep,
  players,
  answers,
  statusOf,
  positions,
  onScore,
  onPosition,
  onAttendance,
  onComment,
  categories,
  clubId,
  copy,
}: {
  step: Step;
  stepIndex: number;
  steps: Step[];
  onStep: (index: number) => void;
  players: QuickPlayer[];
  answers: Record<string, FormState>;
  statusOf: (id: string) => RowStatus;
  positions: PositionCode[];
  onScore: (playerId: string, key: string, score: number | null) => void;
  onPosition: (playerId: string, code: PositionCode) => void;
  onAttendance: (playerId: string, phaseId: string, value: AttendanceValue | null) => void;
  onComment: (playerId: string, comment: string) => void;
  categories: FormCategory[];
  clubId: string;
  copy: Copy;
}) {
  const selectId = useId();
  const stepLabel = (s: Step) =>
    s.kind === "rating"
      ? s.column.label
      : s.kind === "positions"
        ? copy.positions
        : s.kind === "attendance"
          ? `${copy.attendance} – ${s.phase.name}`
          : copy.comment;
  const hint =
    step.kind === "rating"
      ? [step.column.question, copy.ratingsHint].filter(Boolean).join(" ")
      : step.kind === "positions"
        ? copy.positionsHint
        : step.kind === "attendance"
          ? copy.attendanceHint
          : copy.commentHint;

  const nav = (
    <div className="flex items-center justify-between gap-2">
      <button type="button" className={buttonClass} disabled={stepIndex === 0} onClick={() => onStep(stepIndex - 1)}>
        {copy.previous}
      </button>
      <span className="text-sm text-muted">{fill(copy.stepOf, { n: stepIndex + 1, total: steps.length })}</span>
      <button
        type="button"
        className={buttonClass}
        disabled={stepIndex === steps.length - 1}
        onClick={() => {
          onStep(stepIndex + 1);
          window.scrollTo({ top: 0 });
        }}
      >
        {copy.next}
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={selectId} className="text-sm font-medium">
          {copy.question}
        </label>
        <select
          id={selectId}
          value={stepIndex}
          onChange={(e) => onStep(Number(e.target.value))}
          className="min-h-11 rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {steps.map((s, i) => (
            <option key={i} value={i}>
              {stepLabel(s)}
            </option>
          ))}
        </select>
      </div>
      {nav}
      <div>
        <h2 className="text-lg font-semibold">{stepLabel(step)}</h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>

      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
        {players.map((p) => {
          const status = statusOf(p.id);
          const state = answers[p.id];
          const locked = status === "skipped";
          const name = `${p.shirtNumber ? `${p.shirtNumber} ` : ""}${p.fullName}`;
          return (
            <li key={p.id} className={`flex flex-col gap-2 px-3 py-3 ${locked ? "opacity-60" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/klubb/${clubId}/spelare/${p.id}`}
                  aria-label={fill(copy.openCard, { name: p.fullName })}
                  className="flex min-h-11 min-w-0 items-center truncate font-medium underline-offset-2 hover:underline"
                >
                  {name}
                </Link>
                <StatusChip status={status} copy={copy} count={answeredCount(state, categories)} />
              </div>
              {locked ? (
                <p className="text-sm text-muted">{copy.skippedHint}</p>
              ) : step.kind === "rating" ? (
                <RatingScale
                  name={`quick-${p.id}-${step.column.key}`}
                  legend={fill(copy.scoreLabel, {
                    question: step.column.label,
                    name: p.fullName,
                  })}
                  legendHidden
                  value={state.scores[step.column.key]}
                  onChange={(score) => onScore(p.id, step.column.key, score)}
                />
              ) : step.kind === "positions" ? (
                <PositionChips
                  playerName={p.fullName}
                  positions={positions}
                  value={state.positions}
                  onCycle={(code) => onPosition(p.id, code)}
                  copy={copy}
                />
              ) : step.kind === "attendance" ? (
                <AttendanceChoice
                  name={`quick-att-${p.id}-${step.phase.id}`}
                  legend={`${step.phase.name}, ${p.fullName}`}
                  value={state.attendance[step.phase.id] ?? null}
                  onChange={(value) => onAttendance(p.id, step.phase.id, value)}
                  copy={copy}
                />
              ) : (
                <textarea
                  aria-label={`${copy.comment}, ${p.fullName}`}
                  value={state.comment}
                  maxLength={MAX_COMMENT_LENGTH}
                  rows={2}
                  onChange={(e) => onComment(p.id, e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
                />
              )}
            </li>
          );
        })}
      </ul>
      {nav}
    </div>
  );
}

/** One button per position; each tap steps the level, so most choices are one tap. */
function PositionChips({
  playerName,
  positions,
  value,
  onCycle,
  copy,
}: {
  playerName: string;
  positions: PositionCode[];
  value: Partial<Record<PositionCode, PositionLevel>>;
  onCycle: (code: PositionCode) => void;
  copy: Copy;
}) {
  return (
    <div role="group" aria-label={`${copy.positions}, ${playerName}`} className="flex flex-wrap gap-1.5">
      {positions.map((code) => {
        const level = value[code];
        return (
          <button
            key={code}
            type="button"
            onClick={() => onCycle(code)}
            aria-label={`${copy.positionLabels[code]}: ${level ? copy.levels[level] : copy.positionNone}`}
            title={`${copy.positionLabels[code]}${level ? `: ${copy.levels[level]}` : ""}`}
            style={{ background: levelBackground(level) }}
            className={`flex min-h-11 min-w-11 flex-col items-center justify-center rounded-lg border px-1.5 text-xs font-bold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink ${
              level ? "border-foreground/30" : "border-border bg-surface text-muted"
            }`}
          >
            {code}
            {level && <span className="text-[10px] font-medium">{copy.levels[level]}</span>}
          </button>
        );
      })}
    </div>
  );
}

function AttendanceChoice({
  name,
  legend,
  value,
  onChange,
  copy,
}: {
  name: string;
  legend: string;
  value: AttendanceValue | null;
  onChange: (value: AttendanceValue | null) => void;
  copy: Copy;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
        {[...copy.attendanceOptions, { value: null, label: copy.unknown }].map((option) => (
          <label key={option.value ?? "unknown"} className={choiceClass}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="text-sm">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Table view: positions, attendance and comment for one player. */
function DetailsDialog({
  player,
  state,
  positions,
  phases,
  onPosition,
  onAttendance,
  onComment,
  onClose,
  copy,
}: {
  player: QuickPlayer | null;
  state: FormState | null;
  positions: PositionCode[];
  phases: { id: string; name: string }[];
  onPosition: (playerId: string, code: PositionCode) => void;
  onAttendance: (playerId: string, phaseId: string, value: AttendanceValue | null) => void;
  onComment: (playerId: string, comment: string) => void;
  onClose: () => void;
  copy: Copy;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const commentId = useId();
  const open = player !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        onClose();
        returnFocus.current?.focus();
      }}
      className="m-auto max-h-[90vh] w-[calc(100vw-2rem)] max-w-xl rounded-xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/50"
    >
      {player && state && (
        <div className="flex flex-col gap-5 p-5">
          <h2 id={titleId} className="text-xl font-bold">
            {player.shirtNumber && <span className="mr-2 font-mono text-muted">{player.shirtNumber}</span>}
            {player.fullName}
          </h2>
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">{copy.positions}</h3>
            <p className="text-sm text-muted">{copy.positionsHint}</p>
            <PositionChips
              playerName={player.fullName}
              positions={positions}
              value={state.positions}
              onCycle={(code) => onPosition(player.id, code)}
              copy={copy}
            />
          </section>
          {phases.length > 0 && (
            <section className="flex flex-col gap-3">
              <div>
                <h3 className="font-semibold">{copy.attendance}</h3>
                <p className="text-sm text-muted">{copy.attendanceHint}</p>
              </div>
              {phases.map((phase) => (
                <div key={phase.id} className="flex flex-col gap-1">
                  <p className="text-sm font-medium">{phase.name}</p>
                  <AttendanceChoice
                    name={`dialog-att-${player.id}-${phase.id}`}
                    legend={`${phase.name}, ${player.fullName}`}
                    value={state.attendance[phase.id] ?? null}
                    onChange={(value) => onAttendance(player.id, phase.id, value)}
                    copy={copy}
                  />
                </div>
              ))}
            </section>
          )}
          <section className="flex flex-col gap-2">
            <label htmlFor={commentId} className="font-semibold">
              {copy.comment}
            </label>
            <textarea
              id={commentId}
              value={state.comment}
              maxLength={MAX_COMMENT_LENGTH}
              rows={3}
              onChange={(e) => onComment(player.id, e.target.value)}
              className="w-full rounded-lg border border-border bg-surface p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            />
          </section>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="min-h-11 rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            >
              {copy.done}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
