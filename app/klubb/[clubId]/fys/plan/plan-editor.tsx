"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InfoTip } from "@/components/info-tip";
import {
  fromView,
  PitchMiniMap,
  TrainingPitch,
} from "@/components/training-pitch";
import type { Answers } from "@/lib/playing-idea/questions";
import {
  fromLibrary,
  suggest,
  TRAIN_LABELS,
  TRAIN_TAGS,
  type LibraryExercise,
  type TrainTag,
} from "@/lib/training-plan/library";
import {
  areaLabel,
  clashes,
  emptyExercise,
  emptyPart,
  FOCUS_COLORS,
  FOCUS_LABELS,
  FOCUSES,
  height,
  isPerson,
  isWholePitch,
  LINE_LABELS,
  LINES,
  MAX_EXERCISES,
  MAX_ITEMS,
  MAX_PARTS,
  minutesByFocus,
  mirror,
  moveExercise,
  nextWeek,
  normalize,
  overlaps,
  pad,
  partName,
  placeZone,
  shift,
  timeline,
  totalMinutes,
  uid,
  viewOf,
  whenLabel,
  width,
  ZONE_KEYS,
  ZONE_LABELS,
  ZONES,
  type Exercise,
  type Item,
  type ItemKind,
  type Line,
  type Part,
  type Rect,
  type TrainingPlan,
} from "@/lib/training-plan/model";
import { placePlayers, type PlanPlayer } from "@/lib/training-plan/teams";
import {
  createTrainingPlan,
  deleteTrainingPlan,
  saveTrainingPlan,
} from "./actions";
import { AttendanceDialog } from "./attendance-dialog";
import { PlanCalendarDialog } from "./plan-calendar";

export type EditorPlayer = PlanPlayer & { short: string; unavailable: boolean };
type PlanSummary = Pick<TrainingPlan, "id" | "heldOn" | "startsAt" | "title">;

type Tool = "move" | "area" | "erase" | Exclude<ItemKind, never>;
const ITEM_TOOLS: { tool: Tool; label: string; icon: string }[] = [
  { tool: "move", label: "Flytta", icon: "↖" },
  { tool: "player", label: "Spelare", icon: "●" },
  { tool: "opponent", label: "Motspelare", icon: "●" },
  { tool: "neutral", label: "Joker", icon: "●" },
  { tool: "keeper", label: "Målvakt", icon: "●" },
  { tool: "goal", label: "Mål", icon: "⊓" },
  { tool: "cone", label: "Kon", icon: "▲" },
  { tool: "ball", label: "Boll", icon: "○" },
  { tool: "run", label: "Löpväg", icon: "⇢" },
  { tool: "pass", label: "Passning", icon: "→" },
  { tool: "erase", label: "Sudda", icon: "⌫" },
];
const TOOL_COLOR: Partial<Record<Tool, string>> = {
  player: "#ffffff",
  opponent: "#2c6fb8",
  neutral: "#f2c230",
  keeper: "#14171a",
};

const btn =
  "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface-muted px-3.5 text-sm font-medium hover:brightness-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary-ink";
const btnPrimary =
  "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3.5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const seg = "inline-flex flex-wrap gap-0.5 rounded-xl bg-surface-muted p-0.5";
const segBtn =
  "min-h-8 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium text-muted hover:text-foreground aria-pressed:bg-surface aria-pressed:text-primary-ink aria-pressed:shadow-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const field =
  "min-h-9 rounded-lg border border-border bg-surface px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary-ink";
const lbl = "text-[11px] font-semibold tracking-wide text-muted uppercase";

export function PlanEditor({
  clubId,
  plans,
  initial,
  players,
  answers,
  canWrite,
  today,
}: {
  clubId: string;
  plans: PlanSummary[];
  initial: TrainingPlan | null;
  players: EditorPlayer[];
  answers: Answers;
  canWrite: boolean;
  today: string;
}) {
  const router = useRouter();
  const [plan, setPlan] = useState<TrainingPlan | null>(initial);
  const [partId, setPartId] = useState(initial?.parts[0]?.id ?? "");
  const [exId, setExId] = useState(initial?.parts[0]?.exercises[0]?.id ?? "");
  const [itemId, setItemId] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [panel, setPanel] = useState<"exercise" | "suggest">(
    initial?.parts[0]?.exercises[0]?.name ? "exercise" : "suggest",
  );
  const [want, setWant] = useState<TrainTag | null>(null);
  const [history, setHistory] = useState<TrainingPlan[]>([]);
  const [status, setStatus] = useState<{
    kind: "idle" | "saving" | "saved" | "error";
    message?: string;
  }>({ kind: "idle" });
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newDay, setNewDay] = useState(today);
  const [pending, startTransition] = useTransition();
  const [seed, setSeed] = useState(1);
  const dirty = useRef(false);

  // Saves a moment after the last change.
  useEffect(() => {
    if (!plan || !dirty.current || !canWrite) return;
    const timer = setTimeout(async () => {
      setStatus({ kind: "saving" });
      const result = await saveTrainingPlan(clubId, plan);
      setStatus(
        result.ok
          ? { kind: "saved" }
          : { kind: "error", message: result.message },
      );
      if (result.ok) dirty.current = false;
    }, 700);
    return () => clearTimeout(timer);
  }, [plan, clubId, canWrite]);

  const present = useMemo(
    () => players.filter((p) => !plan?.absent.includes(p.id)),
    [players, plan?.absent],
  );
  const names = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p.short])),
    [players],
  );

  function change(fn: (p: TrainingPlan) => TrainingPlan, record = true) {
    if (!canWrite) return;
    setPlan((current) => {
      if (!current) return current;
      if (record) setHistory((h) => [...h.slice(-40), current]);
      dirty.current = true;
      return fn(current);
    });
  }
  const changePart = (id: string, fn: (p: Part) => Part, record = true) =>
    change(
      (pl) => ({
        ...pl,
        parts: pl.parts.map((p) => (p.id === id ? fn(p) : p)),
      }),
      record,
    );
  const changeExercise = (
    pid: string,
    eid: string,
    fn: (e: Exercise) => Exercise,
    record = true,
  ) =>
    changePart(
      pid,
      (p) => ({
        ...p,
        exercises: p.exercises.map((e) => (e.id === eid ? fn(e) : e)),
      }),
      record,
    );

  function undo() {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    dirty.current = true;
    setPlan(last);
  }

  function create(copyOf?: string, day?: string) {
    startTransition(async () => {
      const result = await createTrainingPlan(clubId, day ?? newDay, copyOf);
      if (!result.ok) {
        setStatus({ kind: "error", message: result.message });
        return;
      }
      router.push(`/klubb/${clubId}/fys/plan?pass=${result.id}`);
    });
  }

  if (!plan) {
    return (
      <div className="card mx-auto flex w-full max-w-xl flex-col items-start gap-3 p-5">
        <h2 className="text-lg font-bold">Träningsplan</h2>
        {canWrite ? (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Dag
              <input
                type="date"
                value={newDay}
                onChange={(e) => setNewDay(e.target.value)}
                className={field}
              />
            </label>
            <button
              type="button"
              className={btnPrimary}
              disabled={pending}
              onClick={() => create()}
            >
              ＋ Nytt pass
            </button>
          </div>
        ) : (
          <p className="text-muted">Inga pass planerade ännu.</p>
        )}
        {status.kind === "error" && (
          <p role="alert" className="text-sm text-danger">
            {status.message}
          </p>
        )}
      </div>
    );
  }

  const parts = timeline(plan.parts);
  const part = parts.find((p) => p.id === partId) ?? parts[0];
  const exercise =
    part?.exercises.find((e) => e.id === exId) ?? part?.exercises[0];
  const total = totalMinutes(plan.parts);
  const byFocus = minutesByFocus(plan.parts);

  return (
    <>
      {/* Desktop: plan on a lying pitch. */}
      <div
        className="hidden min-h-[600px] flex-col gap-3 lg:flex lg:h-[calc(100dvh-10.5rem)]"
        data-testid="plan-desktop"
      >
        <TopBar
          plan={plan}
          plans={plans}
          clubId={clubId}
          canWrite={canWrite}
          total={total}
          byFocus={byFocus}
          present={present.length}
          squad={players.length}
          status={status}
          pending={pending}
          onPick={(id) => router.push(`/klubb/${clubId}/fys/plan?pass=${id}`)}
          onChange={(fn) => change(fn, false)}
          onAttendance={() => setAttendanceOpen(true)}
          onNew={() => setCalendarOpen(true)}
          onCopy={() => create(plan.id, nextWeek(plan.heldOn))}
          onDelete={() => setConfirmDelete(true)}
          onUndo={history.length ? undo : null}
        />
        <div className="grid min-h-0 flex-1 grid-cols-[14.5rem_minmax(0,1fr)_19rem] gap-3 xl:grid-cols-[15.5rem_minmax(0,1fr)_20rem]">
          <PartsList
            parts={parts}
            current={part?.id}
            canWrite={canWrite}
            names={names}
            onSelect={(p) => {
              setPartId(p.id);
              setExId(p.exercises[0]?.id ?? "");
              setItemId(null);
              setPanel(p.exercises[0]?.name ? "exercise" : "suggest");
            }}
            onAdd={() => {
              if (plan.parts.length >= MAX_PARTS) return;
              const p = emptyPart();
              change((pl) => ({ ...pl, parts: [...pl.parts, p] }));
              setPartId(p.id);
              setExId(p.exercises[0]!.id);
              setPanel("suggest");
              setWant(null);
            }}
            onMove={(id, dir) =>
              change((pl) => {
                const i = pl.parts.findIndex((p) => p.id === id);
                const j = i + dir;
                if (i < 0 || j < 0 || j >= pl.parts.length) return pl;
                const next = [...pl.parts];
                [next[i], next[j]] = [next[j]!, next[i]!];
                return { ...pl, parts: next };
              })
            }
            onRemove={(id) => {
              change((pl) => ({
                ...pl,
                parts: pl.parts.filter((p) => p.id !== id),
              }));
              const rest = plan.parts.filter((p) => p.id !== id);
              setPartId(rest[0]?.id ?? "");
              setExId(rest[0]?.exercises[0]?.id ?? "");
            }}
          />
          {part && exercise ? (
            <Stage
              key={part.id}
              part={part}
              index={parts.indexOf(part)}
              exercise={exercise}
              tool={tool}
              setTool={setTool}
              canWrite={canWrite}
              names={names}
              itemId={itemId}
              setItemId={setItemId}
              present={present}
              seed={seed}
              onShuffle={() => {
                const s = seed + 1;
                setSeed(s);
                changePart(part.id, (p) => placePlayers(p, present, s).part);
              }}
              onPlace={() =>
                changePart(part.id, (p) => placePlayers(p, present, seed).part)
              }
              selectExercise={(id) => setExId(id)}
              changePart={(fn, record) => changePart(part.id, fn, record)}
              changeExercise={(id, fn, record) =>
                changeExercise(part.id, id, fn, record)
              }
            />
          ) : (
            <div className="card flex items-center justify-center p-4 text-muted">
              Lägg till en del till vänster.
            </div>
          )}
          {part && exercise ? (
            <SidePanel
              part={part}
              exercise={exercise}
              panel={panel}
              setPanel={setPanel}
              want={want}
              setWant={setWant}
              answers={answers}
              present={present}
              expected={plan.expectedPlayers}
              canWrite={canWrite}
              itemId={itemId}
              setItemId={setItemId}
              players={players}
              onApply={(lib) => {
                const next = applyLibrary(part, exercise.id, lib);
                const placed = present.length
                  ? placePlayers(next.part, present, seed).part
                  : next.part;
                changePart(part.id, () => placed);
                setExId(next.exerciseId);
                setPanel("exercise");
                setItemId(null);
              }}
              onOwn={() => {
                changeExercise(part.id, exercise.id, (e) => ({
                  ...e,
                  name: e.name || "Egen övning",
                  libraryKey: undefined,
                  items: [],
                  points: [],
                }));
                setPanel("exercise");
                setTool("player");
              }}
              changeExercise={(fn, record) =>
                changeExercise(part.id, exercise.id, fn, record)
              }
              removeExercise={() => {
                const other = part.exercises.find((e) => e.id !== exercise.id);
                changePart(part.id, (p) => ({
                  ...p,
                  exercises: p.exercises.filter((e) => e.id !== exercise.id),
                }));
                setExId(other?.id ?? "");
              }}
            />
          ) : (
            <div />
          )}
        </div>
      </div>

      {/* Phone and tablet: the session as a list, quick to start at the pitch. */}
      <PhoneList
        plan={plan}
        plans={plans}
        clubId={clubId}
        total={total}
        present={present.length}
        squad={players.length}
        names={names}
        onPick={(id) => router.push(`/klubb/${clubId}/fys/plan?pass=${id}`)}
        onAttendance={() => setAttendanceOpen(true)}
      />

      <PlanCalendarDialog
        open={calendarOpen}
        clubId={clubId}
        today={today}
        canWrite={canWrite}
        onClose={() => setCalendarOpen(false)}
      />

      <AttendanceDialog
        open={attendanceOpen}
        players={players}
        absent={plan.absent}
        canWrite={canWrite}
        onClose={() => setAttendanceOpen(false)}
        onChange={(absent) =>
          change(
            (pl) => ({
              ...pl,
              absent,
              // Players who are away leave the dots they stood on.
              parts: pl.parts.map((p) => ({
                ...p,
                exercises: p.exercises.map((e) => ({
                  ...e,
                  items: e.items.map((i) =>
                    i.playerId && absent.includes(i.playerId)
                      ? { ...i, playerId: undefined }
                      : i,
                  ),
                })),
              })),
            }),
            false,
          )
        }
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Ta bort passet?"
        confirmLabel="Ta bort"
        cancelLabel="Avbryt"
        pending={pending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() =>
          startTransition(async () => {
            const result = await deleteTrainingPlan(clubId, plan.id);
            setConfirmDelete(false);
            if (!result.ok)
              setStatus({ kind: "error", message: result.message });
            else router.push(`/klubb/${clubId}/fys/plan`);
          })
        }
      >
        {whenLabel(plan)}
        {plan.title ? ` · ${plan.title}` : ""}
      </ConfirmDialog>
    </>
  );
}

/** Puts a library exercise in place of an exercise, on its own area (moved off the other exercise when they would clash). */
function applyLibrary(
  part: Part,
  exerciseId: string,
  lib: LibraryExercise,
): { part: Part; exerciseId: string } {
  const placed = fromLibrary(lib);
  const empty = part.exercises.every((e) => !e.name && !e.items.length);
  let next: Part = {
    ...part,
    ...(empty || part.exercises.length === 1
      ? { focus: lib.focus, minutes: lib.minutes }
      : {}),
    exercises: part.exercises.map((e) => (e.id === exerciseId ? placed : e)),
  };
  next = placeZone(next, placed.id, lib.zone);
  return { part: next, exerciseId: placed.id };
}

function FocusBar({
  parts,
  className = "h-2",
}: {
  parts: Pick<Part, "minutes" | "focus" | "id">[];
  className?: string;
}) {
  return (
    <div
      className={`flex gap-0.5 overflow-hidden rounded-full ${className}`}
      aria-hidden="true"
    >
      {parts.map((p) => (
        <i
          key={p.id}
          className="block h-full"
          style={{ flex: p.minutes, background: FOCUS_COLORS[p.focus] }}
        />
      ))}
    </div>
  );
}

function TopBar({
  plan,
  plans,
  canWrite,
  total,
  byFocus,
  present,
  squad,
  status,
  pending,
  clubId,
  onPick,
  onChange,
  onAttendance,
  onNew,
  onCopy,
  onDelete,
  onUndo,
}: {
  plan: TrainingPlan;
  plans: PlanSummary[];
  canWrite: boolean;
  total: number;
  byFocus: Record<string, number>;
  present: number;
  squad: number;
  status: { kind: string; message?: string };
  pending: boolean;
  clubId: string;
  onPick: (id: string) => void;
  onChange: (fn: (p: TrainingPlan) => TrainingPlan) => void;
  onAttendance: () => void;
  onNew: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onUndo: (() => void) | null;
}) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="card flex flex-wrap items-center gap-2 px-3 py-2">
      <Link
        href={`/klubb/${clubId}/fys/plan`}
        className={btn}
        aria-label="Alla pass"
        title="Alla pass"
      >
        ‹ Alla
      </Link>
      {/* Send this session's plan in a message (TJ, 2026-12-28). */}
      <Link
        href={`/klubb/${clubId}/meddelanden?ny=1&bifoga=${encodeURIComponent(`plan:${plan.id}`)}`}
        scroll={false}
        className={btn}
        aria-label="Skicka passet i ett meddelande"
        title="Skicka passet i ett meddelande"
        data-testid="plan-send"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 3L10 14M21 3l-7 18-4-7-7-4z" />
        </svg>
        <span className="ml-1 max-sm:sr-only">Skicka</span>
      </Link>
      <select
        aria-label="Välj pass"
        value={plan.id}
        onChange={(e) => onPick(e.target.value)}
        className={`${field} max-w-[15rem] font-medium`}
      >
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {whenLabel(p)}
            {p.title ? ` · ${p.title}` : ""}
          </option>
        ))}
      </select>
      {canWrite && (
        <>
          <input
            type="date"
            aria-label="Dag"
            value={plan.heldOn}
            onChange={(e) =>
              e.target.value &&
              onChange((p) => ({ ...p, heldOn: e.target.value }))
            }
            className={`${field} w-[9.5rem]`}
          />
          <input
            type="time"
            aria-label="Tid"
            value={plan.startsAt ?? ""}
            onChange={(e) =>
              onChange((p) => ({ ...p, startsAt: e.target.value || null }))
            }
            className={`${field} w-[7.5rem]`}
          />
        </>
      )}
      <input
        aria-label="Passets tema"
        placeholder="Tema, t.ex. Uppspel och anfall"
        value={plan.title}
        readOnly={!canWrite}
        maxLength={80}
        onChange={(e) => onChange((p) => ({ ...p, title: e.target.value }))}
        className={`${field} min-w-[10rem] flex-1 border-transparent bg-transparent font-semibold`}
      />
      <button
        type="button"
        className={btn}
        onClick={onAttendance}
        data-testid="attendance-button"
      >
        <span aria-hidden="true">✓</span> Närvaro{" "}
        <span className="font-semibold tabular-nums">
          {present}/{squad}
        </span>
      </button>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted">Totalt</span>
        <span className="font-semibold tabular-nums">{total} min</span>
        <div
          className="w-28 xl:w-40"
          title={FOCUSES.map(
            (f) => `${FOCUS_LABELS[f]} ${byFocus[f]} min`,
          ).join(", ")}
        >
          <FocusBar parts={plan.parts} />
        </div>
      </div>
      <span
        className="min-w-[4.5rem] text-right text-xs text-muted"
        role="status"
      >
        {status.kind === "saving"
          ? "Sparar …"
          : status.kind === "saved"
            ? "Sparat"
            : ""}
      </span>
      {status.kind === "error" && (
        <span role="alert" className="text-xs text-danger">
          {status.message}
        </span>
      )}
      {onUndo && (
        <button type="button" className={btn} onClick={onUndo}>
          ↶ Ångra
        </button>
      )}
      <Link href={`/klubb/${clubId}/fys/plan/${plan.id}/visa`} className={btn}>
        ▶ Visa på planen
      </Link>
      <Link
        href={`/klubb/${clubId}/fys/plan/${plan.id}/pdf`}
        className={btnPrimary}
      >
        ⇩ PDF
      </Link>
      {canWrite && (
        <div className="relative">
          <button
            type="button"
            className={btn}
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
          >
            Mer ▾
          </button>
          {menu && (
            <div
              className="card absolute right-0 z-30 mt-1 flex w-56 flex-col p-1.5"
              onClick={() => setMenu(false)}
            >
              <button
                type="button"
                className="min-h-10 rounded-lg px-3 text-left text-sm hover:bg-surface-muted"
                disabled={pending}
                onClick={onNew}
              >
                ＋ Nytt pass
              </button>
              <button
                type="button"
                className="min-h-10 rounded-lg px-3 text-left text-sm hover:bg-surface-muted"
                disabled={pending}
                onClick={onCopy}
              >
                ⧉ Kopiera till nästa vecka
              </button>
              <button
                type="button"
                className="min-h-10 rounded-lg px-3 text-left text-sm text-danger hover:bg-surface-muted"
                onClick={onDelete}
              >
                Ta bort passet
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PartsList({
  parts,
  current,
  canWrite,
  names,
  onSelect,
  onAdd,
  onMove,
  onRemove,
}: {
  parts: (Part & { from: number; to: number })[];
  current: string | undefined;
  canWrite: boolean;
  names: Record<string, string>;
  onSelect: (p: Part) => void;
  onAdd: () => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="card flex min-h-0 flex-col gap-1.5 p-2.5">
      <div className="flex items-center px-1 pb-1">
        <h2 className="text-sm font-semibold">Passet</h2>
        <span className="ml-auto text-xs text-muted">{parts.length} delar</span>
      </div>
      <ol className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
        {parts.map((p, i) => {
          const on = p.id === current;
          return (
            <li key={p.id}>
              <div
                className={`group flex items-center gap-2 rounded-xl border-[1.5px] p-1.5 ${on ? "border-primary bg-[color-mix(in_srgb,var(--primary)_9%,var(--surface))]" : "border-transparent hover:bg-surface-muted"}`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(p)}
                  aria-current={on ? "step" : undefined}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-primary-ink"
                >
                  <span className="block h-11 w-16 shrink-0 overflow-hidden rounded-md">
                    <TrainingPitch
                      view={viewFor(p)}
                      exercises={p.exercises}
                      labels={false}
                      decorative
                      fit="slice"
                      className="h-full w-full"
                      names={names}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-[13px] font-semibold leading-tight">
                      {i + 1}. {partName(p)}
                    </span>
                    <span className="block text-xs text-muted">
                      {pad(p.from)}–{pad(p.to)} min ·{" "}
                      <span
                        className="font-semibold"
                        style={{ color: FOCUS_COLORS[p.focus] }}
                      >
                        {FOCUS_LABELS[p.focus]}
                      </span>
                    </span>
                  </span>
                </button>
                {canWrite && on && (
                  <span className="flex shrink-0 flex-col">
                    <button
                      type="button"
                      aria-label="Flytta upp"
                      disabled={i === 0}
                      onClick={() => onMove(p.id, -1)}
                      className="size-6 rounded text-xs text-muted hover:bg-surface-muted disabled:opacity-30"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      aria-label="Flytta ned"
                      disabled={i === parts.length - 1}
                      onClick={() => onMove(p.id, 1)}
                      className="size-6 rounded text-xs text-muted hover:bg-surface-muted disabled:opacity-30"
                    >
                      ▼
                    </button>
                    <button
                      type="button"
                      aria-label="Ta bort delen"
                      onClick={() => onRemove(p.id)}
                      className="size-6 rounded text-xs text-muted hover:bg-surface-muted hover:text-danger"
                    >
                      ✕
                    </button>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {canWrite && (
        <button
          type="button"
          className={`${btn} w-full`}
          onClick={onAdd}
          disabled={parts.length >= MAX_PARTS}
        >
          ＋ Ny del
        </button>
      )}
    </div>
  );
}

const viewFor = viewOf;

type Drag =
  | {
      mode: "item";
      exId: string;
      itemId: string;
      start: { x: number; y: number };
      orig: Item;
    }
  | {
      mode: "area";
      exId: string;
      start: { x: number; y: number };
      orig: Exercise;
    }
  | {
      mode: "arrow";
      kind: "run" | "pass";
      from: { x: number; y: number };
      to: { x: number; y: number };
    }
  | {
      mode: "rect";
      from: { x: number; y: number };
      to: { x: number; y: number };
    };

function Stage({
  part,
  index,
  exercise,
  tool,
  setTool,
  canWrite,
  names,
  itemId,
  setItemId,
  present,
  onShuffle,
  onPlace,
  selectExercise,
  changePart,
  changeExercise,
}: {
  part: Part & { from: number; to: number };
  index: number;
  exercise: Exercise;
  tool: Tool;
  setTool: (t: Tool) => void;
  canWrite: boolean;
  names: Record<string, string>;
  itemId: string | null;
  setItemId: (id: string | null) => void;
  present: PlanPlayer[];
  seed: number;
  onShuffle: () => void;
  onPlace: () => void;
  selectExercise: (id: string) => void;
  changePart: (fn: (p: Part) => Part, record?: boolean) => void;
  changeExercise: (
    id: string,
    fn: (e: Exercise) => Exercise,
    record?: boolean,
  ) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [frozen, setFrozen] = useState<Rect | null>(null);
  // Drawing your own area shows the whole pitch so there is room to draw.
  const view = frozen ?? (tool === "area" ? ZONES.full : viewFor(part));
  const dots = part.exercises.reduce(
    (n, e) => n + e.items.filter(isPerson).length,
    0,
  );
  const filled = part.exercises.reduce(
    (n, e) => n + e.items.filter((i) => isPerson(i) && i.playerId).length,
    0,
  );
  const clash = clashes(part);

  function point(e: ReactPointerEvent<SVGSVGElement>) {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const v = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    const p = fromView("horizontal", v.x, v.y);
    return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
  }

  function onDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (!canWrite) return;
    const p = point(e);
    const target = e.target as Element;
    const itemEl = target.closest("[data-item]");
    const areaEl = target.closest("[data-area]");
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === "move") {
      if (itemEl) {
        const exIdOf = itemEl.getAttribute("data-exercise")!;
        const id = itemEl.getAttribute("data-item")!;
        const ex = part.exercises.find((x) => x.id === exIdOf);
        const item = ex?.items.find((i) => i.id === id);
        if (!item) return;
        selectExercise(exIdOf);
        setItemId(id);
        changeExercise(exIdOf, (x) => x); // one undo step for the whole drag
        setFrozen(view);
        setDrag({
          mode: "item",
          exId: exIdOf,
          itemId: id,
          start: p,
          orig: item,
        });
      } else if (areaEl) {
        const exIdOf = areaEl.getAttribute("data-area")!;
        const ex = part.exercises.find((x) => x.id === exIdOf);
        if (!ex) return;
        selectExercise(exIdOf);
        setItemId(null);
        changeExercise(exIdOf, (x) => x);
        setFrozen(view);
        setDrag({ mode: "area", exId: exIdOf, start: p, orig: ex });
      } else {
        setItemId(null);
      }
      return;
    }
    if (tool === "erase") {
      if (itemEl) {
        const exIdOf = itemEl.getAttribute("data-exercise")!;
        const id = itemEl.getAttribute("data-item")!;
        changeExercise(exIdOf, (x) => ({
          ...x,
          items: x.items.filter((i) => i.id !== id),
        }));
      }
      return;
    }
    if (tool === "run" || tool === "pass") {
      setFrozen(view);
      setDrag({ mode: "arrow", kind: tool, from: p, to: p });
      return;
    }
    if (tool === "area") {
      setFrozen(view);
      setDrag({ mode: "rect", from: p, to: p });
      return;
    }
    // Place a player, a cone, a goal or a ball.
    if (exercise.items.length >= MAX_ITEMS) return;
    const centre = (exercise.area.x0 + exercise.area.x1) / 2;
    const item: Item = {
      id: uid(),
      kind: tool as ItemKind,
      x: p.x,
      y: p.y,
      ...(tool === "keeper" ? { label: "MV" } : {}),
      ...(tool === "goal" ? { facing: p.x < centre ? "right" : "left" } : {}),
    };
    changeExercise(exercise.id, (x) => ({ ...x, items: [...x.items, item] }));
    setItemId(item.id);
  }

  function onMove(e: ReactPointerEvent<SVGSVGElement>) {
    if (!drag) return;
    const p = point(e);
    if (drag.mode === "item") {
      const dx = p.x - drag.start.x;
      const dy = p.y - drag.start.y;
      const o = drag.orig;
      changeExercise(
        drag.exId,
        (x) => ({
          ...x,
          items: x.items.map((i) =>
            i.id === drag.itemId
              ? {
                  ...i,
                  x: Math.round((o.x + dx) * 10) / 10,
                  y: Math.round((o.y + dy) * 10) / 10,
                  ...(o.x2 !== undefined && o.y2 !== undefined
                    ? {
                        x2: Math.round((o.x2 + dx) * 10) / 10,
                        y2: Math.round((o.y2 + dy) * 10) / 10,
                      }
                    : {}),
                }
              : i,
          ),
        }),
        false,
      );
    } else if (drag.mode === "area") {
      const to = shift(drag.orig.area, p.x - drag.start.x, p.y - drag.start.y);
      changeExercise(
        drag.exId,
        () => ({
          ...moveExercise(drag.orig, to),
          zone: drag.orig.zone === "custom" ? "custom" : "custom",
        }),
        false,
      );
    } else {
      setDrag({ ...drag, to: p });
    }
  }

  function onUp() {
    if (!drag) return;
    if (drag.mode === "arrow") {
      const len = Math.hypot(drag.to.x - drag.from.x, drag.to.y - drag.from.y);
      if (len > 1.5 && exercise.items.length < MAX_ITEMS) {
        const item: Item = {
          id: uid(),
          kind: drag.kind,
          x: drag.from.x,
          y: drag.from.y,
          x2: drag.to.x,
          y2: drag.to.y,
        };
        changeExercise(exercise.id, (x) => ({
          ...x,
          items: [...x.items, item],
        }));
      }
    } else if (drag.mode === "rect") {
      const r = normalize({
        x0: drag.from.x,
        y0: drag.from.y,
        x1: drag.to.x,
        y1: drag.to.y,
      });
      if (width(r) >= 3 && height(r) >= 3) {
        changeExercise(exercise.id, (x) => ({
          ...moveExercise(x, r),
          zone: "custom",
        }));
        setTool("move");
      }
    }
    setDrag(null);
    setFrozen(null);
  }

  const draft =
    drag && (drag.mode === "arrow" || drag.mode === "rect") ? (
      drag.mode === "arrow" ? (
        <line
          x1={drag.from.x}
          y1={drag.from.y}
          x2={drag.to.x}
          y2={drag.to.y}
          stroke={drag.kind === "pass" ? "#ffd84d" : "#fff"}
          strokeWidth={0.5}
          strokeDasharray="1.4 0.9"
        />
      ) : (
        (() => {
          const r = normalize({
            x0: drag.from.x,
            y0: drag.from.y,
            x1: drag.to.x,
            y1: drag.to.y,
          });
          return (
            <g pointerEvents="none">
              <rect
                x={r.x0}
                y={r.y0}
                width={width(r)}
                height={height(r)}
                fill="rgba(155,227,107,.18)"
                stroke="#9be36b"
                strokeWidth={0.6}
                strokeDasharray="2 1.2"
              />
              {/* The size while drawing (TJ: show the metres when drawing your own area). */}
              <text
                x={r.x0 + width(r) / 2}
                y={r.y0 - 1.2}
                fontSize={2.6}
                fontWeight={700}
                textAnchor="middle"
                fill="#fff"
                stroke="rgba(0,0,0,.6)"
                strokeWidth={0.5}
                paintOrder="stroke"
              >
                {Math.round(width(r))} × {Math.round(height(r))} m
              </text>
            </g>
          );
        })()
      )
    ) : null;

  return (
    <div className="card flex min-h-0 min-w-0 flex-col gap-2 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 truncate text-[15px] font-semibold">
          {index + 1}. {partName(part)}
        </h2>
        <span className="text-sm whitespace-nowrap text-muted">
          {pad(part.from)}–{pad(part.to)} min
        </span>
        {canWrite && (
          <>
            <label className="ml-1 flex items-center gap-1 text-sm">
              <span className="sr-only">Minuter</span>
              <input
                type="number"
                min={1}
                max={120}
                value={part.minutes}
                onChange={(e) => {
                  const m = Math.max(
                    1,
                    Math.min(120, Number(e.target.value) || 1),
                  );
                  changePart((p) => ({ ...p, minutes: m }), false);
                }}
                className={`${field} w-16 text-center`}
              />
              <span className="text-muted">min</span>
            </label>
            <div className={seg} role="group" aria-label="Fokus">
              {FOCUSES.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={segBtn}
                  aria-pressed={part.focus === f}
                  onClick={() => changePart((p) => ({ ...p, focus: f }))}
                >
                  {FOCUS_LABELS[f]}
                </button>
              ))}
            </div>
          </>
        )}
        <span className="flex-1" />
        {part.exercises.length > 1 && (
          <div className={seg} role="group" aria-label="Övning">
            {part.exercises.map((e, i) => (
              <button
                key={e.id}
                type="button"
                className={segBtn}
                aria-pressed={e.id === exercise.id}
                onClick={() => selectExercise(e.id)}
              >
                Övning {String.fromCharCode(65 + i)}
              </button>
            ))}
          </div>
        )}
        {canWrite && part.exercises.length < MAX_EXERCISES && (
          <button
            type="button"
            className={btn}
            onClick={() => {
              const first = part.exercises[0];
              const ex = emptyExercise("half");
              if (first && overlaps(ex.area, first.area))
                ex.area = mirror(ex.area);
              if (first && overlaps(ex.area, first.area))
                ex.area = { ...ZONES.quarter };
              changePart((p) => ({ ...p, exercises: [...p.exercises, ex] }));
              selectExercise(ex.id);
            }}
          >
            ＋ Övning bredvid
          </button>
        )}
      </div>

      {canWrite && (
        <div className="flex flex-wrap items-center gap-2">
          <span className={lbl}>Yta</span>
          <div className={seg} role="group" aria-label="Yta">
            {ZONE_KEYS.map((z) => (
              <button
                key={z}
                type="button"
                className={segBtn}
                aria-pressed={exercise.zone === z && tool !== "area"}
                onClick={() => {
                  changePart((p) => placeZone(p, exercise.id, z));
                  setTool("move");
                }}
              >
                {ZONE_LABELS[z]}
              </button>
            ))}
            <button
              type="button"
              className={segBtn}
              aria-pressed={tool === "area" || exercise.zone === "custom"}
              onClick={() => setTool(tool === "area" ? "move" : "area")}
            >
              ✎ Rita egen
            </button>
          </div>
          <span className="flex-1" />
          <div className={seg} role="group" aria-label="Verktyg">
            {ITEM_TOOLS.map((t) => (
              <button
                key={t.tool}
                type="button"
                className={segBtn}
                aria-pressed={tool === t.tool}
                onClick={() => setTool(t.tool)}
                title={t.label}
              >
                <span
                  aria-hidden="true"
                  style={
                    TOOL_COLOR[t.tool]
                      ? {
                          color: TOOL_COLOR[t.tool],
                          WebkitTextStroke:
                            t.tool === "player" ? "0.6px #6b7280" : undefined,
                        }
                      : undefined
                  }
                >
                  {t.icon}
                </span>
                <span className="ml-1 hidden 2xl:inline">{t.label}</span>
                <span className="sr-only 2xl:hidden">{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-[#2a6f43]">
        <TrainingPitch
          svgRef={svgRef}
          view={view}
          exercises={part.exercises}
          selectedId={part.exercises.length > 1 ? exercise.id : undefined}
          names={names}
          className={`absolute inset-0 h-full w-full ${canWrite ? (tool === "move" ? "" : "cursor-crosshair") : ""}`}
          onPointerDown={canWrite ? onDown : undefined}
          onPointerMove={canWrite ? onMove : undefined}
          onPointerUp={canWrite ? onUp : undefined}
          itemPointer={canWrite && (tool === "move" || tool === "erase")}
          areaPointer={canWrite && tool === "move"}
          highlightId={itemId}
          overlay={draft}
          title={`Planen för del ${index + 1}`}
        />
        {!isWholePitch(view) && (
          <PitchMiniMap
            exercises={part.exercises}
            view={view}
            className="absolute right-2.5 bottom-2.5 h-[78px] w-[118px] overflow-hidden rounded-lg border-2 border-white shadow-lg"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Spelare</span>
        <span className="font-semibold tabular-nums" data-testid="placed-count">
          {filled} av {dots} placerade
        </span>
        {present.length > dots && dots > 0 && (
          <span className="text-muted">
            · {present.length - dots} utan plats
          </span>
        )}
        {present.length < dots && (
          <span className="font-medium text-[#b45309]">
            · {dots - present.length} för få
          </span>
        )}
        {clash && (
          <span className="font-medium text-danger">· Ytorna krockar</span>
        )}
        <span className="flex-1" />
        {canWrite && dots > 0 && present.length > 0 && (
          <>
            <button type="button" className={btnPrimary} onClick={onPlace}>
              Fördela spelare
            </button>
            <button type="button" className={btn} onClick={onShuffle}>
              ⤨ Blanda
            </button>
          </>
        )}
        <InfoTip label="Om planen" align="right">
          Välj en yta eller rita en egen. Lägg ut spelare, mål och koner med
          verktygen och dra dem dit de ska. Fördela spelare sätter dem som är på
          plats på prickarna: målvakter i mål, en prick med lagdel får en
          spelare från den lagdelen, och resten blandas jämnt mellan lagen.
        </InfoTip>
      </div>
    </div>
  );
}

function SidePanel({
  part,
  exercise,
  panel,
  setPanel,
  want,
  setWant,
  answers,
  present,
  expected,
  canWrite,
  itemId,
  setItemId,
  players,
  onApply,
  onOwn,
  changeExercise,
  removeExercise,
}: {
  part: Part;
  exercise: Exercise;
  panel: "exercise" | "suggest";
  setPanel: (p: "exercise" | "suggest") => void;
  want: TrainTag | null;
  setWant: (t: TrainTag | null) => void;
  answers: Answers;
  present: PlanPlayer[];
  expected: number | null;
  canWrite: boolean;
  itemId: string | null;
  setItemId: (id: string | null) => void;
  players: EditorPlayer[];
  onApply: (lib: LibraryExercise) => void;
  onOwn: () => void;
  changeExercise: (fn: (e: Exercise) => Exercise, record?: boolean) => void;
  removeExercise: () => void;
}) {
  const letter = String.fromCharCode(
    65 + Math.max(0, part.exercises.indexOf(exercise)),
  );
  const item = itemId ? exercise.items.find((i) => i.id === itemId) : undefined;
  const people = exercise.items.filter(isPerson);
  const count = (k: ItemKind) =>
    exercise.items.filter((i) => i.kind === k).length;
  const suggestions = suggest(want, {
    zone: exercise.zone,
    answers,
    players: present.length || expected,
    limit: 5,
  });

  function addDot(kind: ItemKind) {
    if (exercise.items.length >= MAX_ITEMS) return;
    const a = exercise.area;
    const n = count(kind);
    // Spread new dots over the area in a loose grid, by colour.
    const row = kind === "opponent" ? 0.7 : kind === "neutral" ? 0.5 : 0.3;
    const x =
      a.x0 +
      width(a) *
        (kind === "keeper"
          ? n % 2
            ? 0.04
            : 0.96
          : 0.12 + ((n * 0.19) % 0.78));
    const y =
      a.y0 + height(a) * (kind === "keeper" ? 0.5 : row + ((n % 3) - 1) * 0.08);
    const it: Item = {
      id: uid(),
      kind,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      ...(kind === "keeper" ? { label: "MV" } : {}),
    };
    changeExercise((e) => ({ ...e, items: [...e.items, it] }));
  }
  function removeDot(kind: ItemKind) {
    const last = [...exercise.items].reverse().find((i) => i.kind === kind);
    if (last)
      changeExercise((e) => ({
        ...e,
        items: e.items.filter((i) => i.id !== last.id),
      }));
  }

  return (
    <div className="card flex min-h-0 flex-col gap-2.5 p-3">
      <div className={seg} role="group" aria-label="Övningen">
        <button
          type="button"
          aria-pressed={panel === "exercise"}
          className={`${segBtn} flex-1`}
          onClick={() => setPanel("exercise")}
        >
          Övning {letter}
        </button>
        <button
          type="button"
          aria-pressed={panel === "suggest"}
          className={`${segBtn} flex-1`}
          onClick={() => setPanel("suggest")}
        >
          Förslag
        </button>
      </div>

      {panel === "suggest" ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold">Vad ska tränas?</h3>
            <InfoTip label="Om förslagen" align="right">
              Förslagen passar det du vill träna, ytan du valt och klubbens
              identitet. Chippen under ett förslag visar vad i identiteten det
              hänger ihop med.
            </InfoTip>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TRAIN_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={want === tag}
                onClick={() => setWant(want === tag ? null : tag)}
                className="min-h-7 rounded-full bg-surface-muted px-2.5 text-xs font-medium aria-pressed:bg-primary aria-pressed:text-on-primary focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                {TRAIN_LABELS[tag]}
              </button>
            ))}
          </div>
          <ul className="flex flex-col gap-2" data-testid="suggestions">
            {suggestions.map(({ exercise: lib, identity }) => (
              <li key={lib.key}>
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => onApply(lib)}
                  className={`card-inset flex w-full flex-col gap-1 p-2.5 text-left hover:border-primary focus-visible:outline-2 focus-visible:outline-primary-ink ${exercise.libraryKey === lib.key ? "border-primary" : ""}`}
                >
                  <span className="text-sm font-semibold">{lib.name}</span>
                  <span className="text-xs text-muted">
                    {lib.setup} ·{" "}
                    {lib.players ? `${lib.players} spelare · ` : ""}
                    {lib.minutes} min ·{" "}
                    <span
                      className="font-semibold"
                      style={{ color: FOCUS_COLORS[lib.focus] }}
                    >
                      {FOCUS_LABELS[lib.focus]}
                    </span>
                  </span>
                  {identity.length > 0 && (
                    <span className="flex flex-wrap gap-1">
                      {identity.map((label) => (
                        <span
                          key={label}
                          className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px]"
                        >
                          {label}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {canWrite && (
            <button
              type="button"
              className={`${btn} mt-auto w-full`}
              onClick={onOwn}
            >
              ✎ Rita egen övning
            </button>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
          <input
            aria-label="Övningens namn"
            placeholder="Övningens namn"
            value={exercise.name}
            readOnly={!canWrite}
            maxLength={60}
            onChange={(e) =>
              changeExercise((x) => ({ ...x, name: e.target.value }), false)
            }
            className={`${field} w-full text-[15px] font-semibold`}
          />
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted">Yta</span>
            <span className="font-semibold">
              {exercise.zone === "custom"
                ? areaLabel(exercise)
                : `${ZONE_LABELS[exercise.zone]} · ${areaLabel(exercise)}`}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className={lbl}>
              Spelare i övningen · {people.length || exercise.players || 0}
            </span>
            <div className="grid grid-cols-2 gap-1">
              {(["player", "opponent", "neutral", "keeper"] as ItemKind[]).map(
                (k) => (
                  <div
                    key={k}
                    className="flex items-center gap-1 rounded-lg bg-surface-muted px-1.5 py-1 text-xs"
                  >
                    <span
                      className="size-3 shrink-0 rounded-full border border-black/20"
                      style={{ background: TOOL_COLOR[k] }}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {k === "player"
                        ? "Vita"
                        : k === "opponent"
                          ? "Blå"
                          : k === "neutral"
                            ? "Jokrar"
                            : "Målvakter"}
                    </span>
                    {canWrite && (
                      <button
                        type="button"
                        aria-label={`Färre ${k}`}
                        className="size-6 rounded bg-surface font-semibold"
                        onClick={() => removeDot(k)}
                      >
                        −
                      </button>
                    )}
                    <span className="w-4 text-center font-semibold tabular-nums">
                      {count(k)}
                    </span>
                    {canWrite && (
                      <button
                        type="button"
                        aria-label={`Fler ${k}`}
                        className="size-6 rounded bg-surface font-semibold"
                        onClick={() => addDot(k)}
                      >
                        +
                      </button>
                    )}
                  </div>
                ),
              )}
            </div>
          </div>

          {item && isPerson(item) && (
            <div
              className="card-inset flex flex-col gap-1.5 p-2.5"
              data-testid="dot-editor"
            >
              <span className={lbl}>Vald prick</span>
              <label className="flex items-center gap-2 text-sm">
                <span className="w-16 text-muted">Spelare</span>
                <select
                  value={item.playerId ?? ""}
                  disabled={!canWrite}
                  onChange={(e) =>
                    changeExercise((x) => ({
                      ...x,
                      items: x.items.map((i) => {
                        if (i.id !== item.id) {
                          // A player stands on one dot at a time.
                          return e.target.value && i.playerId === e.target.value
                            ? { ...i, playerId: undefined }
                            : i;
                        }
                        return { ...i, playerId: e.target.value || undefined };
                      }),
                    }))
                  }
                  className={`${field} w-full min-w-0`}
                >
                  <option value="">Ingen</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.shirtNumber ? `${p.shirtNumber} ` : ""}
                      {p.name}
                      {present.some((x) => x.id === p.id) ? "" : " (borta)"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <span className="w-16 text-muted">Text</span>
                <input
                  value={item.label ?? ""}
                  maxLength={14}
                  readOnly={!canWrite}
                  placeholder="Nummer eller namn"
                  onChange={(e) =>
                    changeExercise(
                      (x) => ({
                        ...x,
                        items: x.items.map((i) =>
                          i.id === item.id
                            ? { ...i, label: e.target.value || undefined }
                            : i,
                        ),
                      }),
                      false,
                    )
                  }
                  className={`${field} w-full min-w-0`}
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <span className="w-16 text-muted">Lagdel</span>
                <select
                  value={item.kind === "keeper" ? "gk" : (item.line ?? "")}
                  disabled={!canWrite || item.kind === "keeper"}
                  onChange={(e) =>
                    changeExercise((x) => ({
                      ...x,
                      items: x.items.map((i) =>
                        i.id === item.id
                          ? {
                              ...i,
                              line: (e.target.value || undefined) as
                                Line | undefined,
                            }
                          : i,
                      ),
                    }))
                  }
                  className={`${field} w-full min-w-0`}
                >
                  <option value="">Alla</option>
                  {LINES.map((l) => (
                    <option key={l} value={l}>
                      {LINE_LABELS[l]}
                    </option>
                  ))}
                </select>
              </label>
              {canWrite && (
                <button
                  type="button"
                  className="self-start text-sm font-semibold text-danger underline"
                  onClick={() => {
                    changeExercise((x) => ({
                      ...x,
                      items: x.items.filter((i) => i.id !== item.id),
                    }));
                    setItemId(null);
                  }}
                >
                  Ta bort pricken
                </button>
              )}
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className={lbl}>Material</span>
            <input
              value={exercise.material}
              readOnly={!canWrite}
              maxLength={120}
              placeholder="Koner, västar, bollar"
              onChange={(e) =>
                changeExercise(
                  (x) => ({ ...x, material: e.target.value }),
                  false,
                )
              }
              className={`${field} w-full`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={lbl}>Att tänka på</span>
            <textarea
              value={exercise.points.join("\n")}
              readOnly={!canWrite}
              rows={4}
              placeholder="En punkt per rad"
              onChange={(e) =>
                changeExercise(
                  (x) => ({
                    ...x,
                    points: e.target.value
                      .split("\n")
                      .slice(0, 6)
                      .map((l) => l.slice(0, 120)),
                  }),
                  false,
                )
              }
              className={`${field} w-full py-2`}
            />
          </label>
          {canWrite && part.exercises.length > 1 && (
            <button
              type="button"
              className="mt-auto self-start text-sm font-semibold text-danger underline"
              onClick={removeExercise}
            >
              Ta bort övning {letter}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function PhoneList({
  plan,
  plans,
  clubId,
  total,
  present,
  squad,
  names,
  onPick,
  onAttendance,
}: {
  plan: TrainingPlan;
  plans: PlanSummary[];
  clubId: string;
  total: number;
  present: number;
  squad: number;
  names: Record<string, string>;
  onPick: (id: string) => void;
  onAttendance: () => void;
}) {
  const parts = timeline(plan.parts);
  return (
    <div className="flex flex-col gap-2.5 lg:hidden" data-testid="plan-phone">
      <div className="card flex flex-col gap-2 p-3.5">
        <Link
          href={`/klubb/${clubId}/fys/plan`}
          className="inline-flex min-h-11 items-center self-start text-sm font-medium text-primary-ink"
        >
          ‹ Alla pass
        </Link>
        <select
          aria-label="Välj pass"
          value={plan.id}
          onChange={(e) => onPick(e.target.value)}
          className={`${field} min-h-11 w-full text-[15px] font-semibold`}
        >
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {whenLabel(p)}
              {p.title ? ` · ${p.title}` : ""}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted">
          {[plan.title, `${total} min`].filter(Boolean).join(" · ")}
        </p>
        <FocusBar parts={plan.parts} className="h-2" />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`${btn} min-h-11`}
            onClick={onAttendance}
          >
            ✓ Närvaro {present}/{squad}
          </button>
          <Link
            href={`/klubb/${clubId}/meddelanden?ny=1&bifoga=${encodeURIComponent(`plan:${plan.id}`)}`}
            scroll={false}
            className={`${btn} min-h-11`}
            data-testid="plan-send-phone"
          >
            Skicka passet
          </Link>
        </div>
      </div>
      <ol className="flex flex-col gap-2">
        {parts.map((p, i) => (
          <li key={p.id}>
            <Link
              href={`/klubb/${clubId}/fys/plan/${plan.id}/visa?del=${i + 1}`}
              className="card flex min-h-11 items-center gap-3 p-2 focus-visible:outline-2 focus-visible:outline-primary-ink"
            >
              <span className="block h-[78px] w-14 shrink-0 overflow-hidden rounded-lg">
                <TrainingPitch
                  orientation="vertical"
                  view={viewFor(p)}
                  exercises={p.exercises}
                  labels={false}
                  decorative
                  fit="slice"
                  className="h-full w-full"
                  names={names}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {i + 1}. {partName(p)}
                </span>
                <span className="block text-xs text-muted">
                  {pad(p.from)}–{pad(p.to)} min ·{" "}
                  <span
                    className="font-semibold"
                    style={{ color: FOCUS_COLORS[p.focus] }}
                  >
                    {FOCUS_LABELS[p.focus]}
                  </span>
                </span>
              </span>
              <span aria-hidden="true" className="pr-1 text-lg text-muted">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="flex gap-2">
        <Link
          href={`/klubb/${clubId}/fys/plan/${plan.id}/visa`}
          className={`${btnPrimary} min-h-12 flex-1 text-base`}
        >
          ▶ Starta passet
        </Link>
        <Link
          href={`/klubb/${clubId}/fys/plan/${plan.id}/pdf`}
          className={`${btn} min-h-12 px-5 text-base`}
        >
          ⇩ PDF
        </Link>
      </div>
    </div>
  );
}
