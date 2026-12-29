"use client";

import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { formationLabel, formationsOf, formatOf, slotsOf } from "@/lib/tactics/formations";
import {
  MAX_NOTES,
  MAX_SHAPES,
  MAX_SITUATIONS,
  MAX_STEPS,
  boardStartToLineup,
  newSituation,
  placedSlots,
  startTokens,
  uid,
  type Point,
  type Shape,
  type ShapeKind,
  type Layout,
  type Situation,
  type Step,
  type Tactic,
  type TacticPlayer,
} from "@/lib/tactics/model";
import { InfoTip } from "@/components/info-tip";
import type { TacticsCopy } from "./copy";
import { shortName } from "./lineup-panel";

// The tactics board: a lying pitch where players are dragged and runs, passes,
// dribbles, zones and short texts are drawn, in steps that can be played in
// order. Ideas from TJ's Tactics Lab, in the app's own look.

type Tool = "move" | ShapeKind | "text" | "erase";
const TOOLS: Tool[] = ["move", "run", "pass", "dribble", "zone", "text", "erase"];

// The board is drawn 105 × 68 (a real pitch); positions are stored in percent.
const W = 105;
const H = 68;
const sx = (x: number) => (x / 100) * W;
const sy = (y: number) => (y / 100) * H;
const STEP_MS = 1100;

const SHAPE_COLOR: Record<ShapeKind, string> = {
  run: "#ffffff",
  pass: "#ffd84d",
  dribble: "#9be7ff",
  zone: "#ffffff",
};

export function TacticsBoard({
  tactic,
  playerById,
  canWrite,
  update,
  copy,
  initialSituationId,
  onSituation,
}: {
  tactic: Tactic;
  playerById: ReadonlyMap<string, TacticPlayer>;
  canWrite: boolean;
  update: (change: (t: Tactic) => Tactic) => void;
  copy: TacticsCopy;
  /** From a message that sent this situation (?situation=…). */
  initialSituationId?: string | null;
  /** The situation on screen, so it can be sent in a message. */
  onSituation?: (id: string | null) => void;
}) {
  const [situationId, setSituationId] = useState(
    (initialSituationId && tactic.situations.some((s) => s.id === initialSituationId) ? initialSituationId : null) ?? tactic.situations[0]?.id ?? "",
  );
  const situation = tactic.situations.find((s) => s.id === situationId) ?? tactic.situations[0];
  const [rawStep, setStepIndex] = useState(0);
  const [tool, setTool] = useState<Tool>("move");
  const [showNames, setShowNames] = useState(true);
  const [draft, setDraft] = useState<Step | null>(null);
  const [preview, setPreview] = useState<Shape | null>(null);
  const [textAt, setTextAt] = useState<Point | null>(null);
  const [playing, setPlaying] = useState<{ from: number; t: number } | null>(null);
  // Undo brings back the situations and the lineup's places: a move in the first step changes both.
  const [history, setHistory] = useState<{ situations: Situation[]; layout: Layout }[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ token?: string; start: Point } | null>(null);
  const markerId = useId().replace(/:/g, "");

  // Playing: moves from each step to the next, then stops on the last.
  useEffect(() => {
    if (!playing || !situation) return;
    let frame = 0;
    const started = performance.now() - playing.t * STEP_MS;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / STEP_MS);
      if (t >= 1) {
        const next = playing.from + 1;
        if (next >= situation.steps.length - 1) {
          setPlaying(null);
          setStepIndex(situation.steps.length - 1);
        } else {
          setPlaying({ from: next, t: 0 });
        }
        return;
      }
      setPlaying((p) => (p ? { ...p, t } : p));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Restart only when moving to another step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing?.from, situation]);

  useEffect(() => onSituation?.(situation?.id ?? null), [situation?.id, onSituation]);
  if (!situation) return null;
  const sit = situation;
  // A step past the end (after one was removed elsewhere) falls back to the last.
  const stepIndex = Math.min(rawStep, sit.steps.length - 1);
  const step = draft ?? sit.steps[stepIndex]!;
  const slots = placedSlots(tactic);
  const opponentSlots = slotsOf(sit.opponentFormation);
  const defaults = startTokens(tactic, sit.phase, sit.opponentFormation);
  const tokenIds = [
    ...slots.map((s) => `h:${s.key}`),
    ...(sit.showOpponents ? opponentSlots.map((_, i) => `a:${i}`) : []),
    "ball",
  ];
  const positionIn = (s: Step, id: string): Point => s.tokens[id] ?? defaults[id] ?? { x: 50, y: 50 };

  let positions: Record<string, Point>;
  let shapes = step.shapes;
  if (playing) {
    const a = sit.steps[playing.from]!;
    const b = sit.steps[playing.from + 1]!;
    const e = easeInOut(playing.t);
    positions = Object.fromEntries(
      tokenIds.map((id) => {
        const p = positionIn(a, id);
        const q = positionIn(b, id);
        return [id, { x: p.x + (q.x - p.x) * e, y: p.y + (q.y - p.y) * e }];
      }),
    );
    shapes = a.shapes;
  } else {
    positions = Object.fromEntries(tokenIds.map((id) => [id, positionIn(step, id)]));
  }
  const previous = !playing && stepIndex > 0 ? sit.steps[stepIndex - 1] : undefined;

  // ---------------------------------------------------------------------------
  // Changes
  // ---------------------------------------------------------------------------

  function remember() {
    setHistory((h) => [...h.slice(-30), { situations: tactic.situations, layout: tactic.layout }]);
  }

  function changeSituation(change: (s: Situation) => Situation, followLineup = false) {
    remember();
    update((t) => {
      const next = { ...t, situations: t.situations.map((s) => (s.id === sit.id ? change(s) : s)) };
      // The first step is the team's shape: where our players are left there, the lineup and Hem follow.
      return followLineup ? boardStartToLineup(next, sit.id) : next;
    });
  }

  function changeStep(change: (s: Step) => Step) {
    changeSituation((s) => ({ ...s, steps: s.steps.map((st, i) => (i === stepIndex ? change(st) : st)) }));
  }

  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    update((t) => ({ ...t, situations: last.situations, layout: last.layout }));
  }

  function addSituation() {
    const s = newSituation(tactic, copy.newSituationName.replace("{n}", String(tactic.situations.length + 1)));
    update((t) => ({ ...t, situations: [...t.situations, s] }));
    setSituationId(s.id);
    setStepIndex(0);
    setHistory([]);
  }

  function removeSituation() {
    const rest = tactic.situations.filter((s) => s.id !== sit.id);
    const next = rest.length ? rest : [newSituation(tactic, copy.newSituationName.replace("{n}", "1"))];
    update((t) => ({ ...t, situations: next }));
    setSituationId(next[0]!.id);
    setStepIndex(0);
    setHistory([]);
  }

  function addStep() {
    if (sit.steps.length >= MAX_STEPS) return;
    const last = sit.steps[stepIndex]!;
    // The new step starts where this one ends: every arrow's end becomes the player's new place.
    const tokens = { ...defaults, ...last.tokens };
    // A run moves the player, a pass moves the ball, a dribble moves both.
    for (const shape of last.shapes) {
      if (shape.kind === "zone") continue;
      if (shape.kind === "run" || shape.kind === "dribble") {
        const id = nearestToken(shape.from, tokens, tokenIds);
        if (id) tokens[id] = shape.to;
      }
      if (shape.kind === "pass" || shape.kind === "dribble") tokens.ball = shape.to;
    }
    const next: Step = { id: uid(), title: "", tokens, shapes: [], notes: [] };
    changeSituation((s) => ({ ...s, steps: [...s.steps.slice(0, stepIndex + 1), next, ...s.steps.slice(stepIndex + 1)] }));
    setStepIndex(stepIndex + 1);
  }

  function removeStep() {
    if (sit.steps.length <= 1) return;
    changeSituation((s) => ({ ...s, steps: s.steps.filter((_, i) => i !== stepIndex) }));
    setStepIndex(Math.max(0, stepIndex - 1));
  }

  // ---------------------------------------------------------------------------
  // Pointer
  // ---------------------------------------------------------------------------

  function toBoard(e: { clientX: number; clientY: number }): Point {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100),
    };
  }

  function onDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (!canWrite || playing) return;
    const at = toBoard(e);
    const target = (e.target as Element).closest("[data-token]")?.getAttribute("data-token") ?? undefined;
    if (tool === "move") {
      if (!target) return;
      drag.current = { token: target, start: at };
      setDraft(step);
      svgRef.current?.setPointerCapture(e.pointerId);
    } else if (tool === "text") {
      if (step.notes.length < MAX_NOTES) setTextAt(at);
    } else if (tool === "erase") {
      const shapeId = (e.target as Element).closest("[data-shape]")?.getAttribute("data-shape");
      const noteId = (e.target as Element).closest("[data-note]")?.getAttribute("data-note");
      if (shapeId) changeStep((s) => ({ ...s, shapes: s.shapes.filter((x) => x.id !== shapeId) }));
      if (noteId) changeStep((s) => ({ ...s, notes: s.notes.filter((x) => x.id !== noteId) }));
    } else if (step.shapes.length < MAX_SHAPES) {
      // Arrows start at the player when the press is on one.
      const from = target ? positions[target]! : at;
      drag.current = { start: from };
      setPreview({ id: "preview", kind: tool, from, to: from });
      svgRef.current?.setPointerCapture(e.pointerId);
    }
  }

  function onMove(e: ReactPointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const at = toBoard(e);
    if (drag.current.token) {
      const id = drag.current.token;
      setDraft((d) => (d ? { ...d, tokens: { ...defaults, ...d.tokens, [id]: at } } : d));
    } else {
      setPreview((p) => (p ? { ...p, to: at } : p));
    }
  }

  function onUp() {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    if (current.token && draft) {
      const tokens = draft.tokens;
      setDraft(null);
      const ours = current.token.startsWith("h:") && stepIndex === 0;
      changeSituation((s) => ({ ...s, steps: s.steps.map((st, i) => (i === stepIndex ? { ...st, tokens } : st)) }), ours);
    } else if (preview) {
      const shape = { ...preview, id: uid() };
      setPreview(null);
      if (Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) > 2) changeStep((s) => ({ ...s, shapes: [...s.shapes, shape] }));
    }
  }

  const btn = (active: boolean) =>
    `inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-semibold ${
      active ? "bg-primary text-on-primary" : "text-foreground hover:bg-surface-muted"
    } disabled:opacity-40`;
  const toolLabel: Record<Tool, string> = {
    move: copy.toolMove,
    run: copy.toolRun,
    pass: copy.toolPass,
    dribble: copy.toolDribble,
    zone: copy.toolZone,
    text: copy.toolText,
    erase: copy.toolErase,
  };
  const formats = formatOf(tactic.formationIn);

  return (
    <div className="flex flex-col gap-2 lg:flex-row">
      {/* Tools: a slim column beside the board, a row on small screens. */}
      <div className="order-last flex shrink-0 flex-col gap-2 card p-2 lg:order-none lg:w-48">
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold text-muted" htmlFor={`${markerId}-sit`}>
            {copy.situation}
          </label>
          <div className="flex gap-1">
            <select
              id={`${markerId}-sit`}
              value={sit.id}
              onChange={(e) => {
                setSituationId(e.target.value);
                setStepIndex(0);
                setHistory([]);
              }}
              className="min-h-9 min-w-0 flex-1 rounded-md border border-border bg-surface px-1.5 text-xs font-semibold"
            >
              {tactic.situations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {canWrite && (
              <button
                type="button"
                title={copy.newSituation}
                aria-label={copy.newSituation}
                disabled={tactic.situations.length >= MAX_SITUATIONS}
                onClick={addSituation}
                className="inline-flex size-9 items-center justify-center rounded-md border border-border font-semibold hover:bg-surface-muted disabled:opacity-40"
              >
                +
              </button>
            )}
          </div>
          {canWrite && (
            <input
              key={sit.id}
              aria-label={copy.situationName}
              defaultValue={sit.name}
              maxLength={60}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== sit.name) changeSituation((s) => ({ ...s, name }));
              }}
              className="min-h-9 rounded-md border border-border bg-surface px-1.5 text-xs"
            />
          )}
        </div>

        <div role="toolbar" aria-label={copy.tools} className="flex flex-wrap gap-0.5 lg:grid lg:grid-cols-2">
          {TOOLS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tool === t}
              disabled={!canWrite && t !== "move"}
              onClick={() => setTool(t)}
              className={btn(tool === t)}
            >
              <ToolIcon tool={t} />
              {toolLabel[t]}
            </button>
          ))}
          {canWrite && (
            <button type="button" onClick={undo} disabled={history.length === 0} className={btn(false)}>
              <span aria-hidden="true">↶</span>
              {copy.undo}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-2 text-xs lg:flex-col">
          <label className="inline-flex min-h-9 items-center gap-2">
            <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} className="size-4 accent-[var(--primary)]" />
            {copy.names}
          </label>
          <label className="inline-flex min-h-9 items-center gap-2">
            <input
              type="checkbox"
              checked={sit.showOpponents}
              disabled={!canWrite}
              onChange={(e) => changeSituation((s) => ({ ...s, showOpponents: e.target.checked }))}
              className="size-4 accent-[var(--primary)]"
            />
            {copy.opponents}
          </label>
          {sit.showOpponents && (
            <select
              aria-label={copy.opponentFormation}
              value={sit.opponentFormation}
              disabled={!canWrite}
              onChange={(e) => {
                const opponentFormation = e.target.value;
                changeSituation((s) => ({
                  ...s,
                  opponentFormation,
                  // The opponents line up again in their new shape on every step.
                  steps: s.steps.map((st) => ({
                    ...st,
                    tokens: Object.fromEntries(Object.entries(st.tokens).filter(([k]) => !k.startsWith("a:"))),
                  })),
                }));
              }}
              className="min-h-9 rounded-md border border-border bg-surface px-1.5 text-xs"
            >
              {formationsOf(formats).map((f) => (
                <option key={f} value={f}>
                  {formationLabel(f)}
                </option>
              ))}
            </select>
          )}
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-muted">
            {copy.startFrom}
            <select
              value={sit.phase}
              disabled={!canWrite}
              onChange={(e) => {
                const phase = e.target.value as "in" | "out";
                changeSituation((s) => ({
                  ...s,
                  phase,
                  steps: s.steps.map((st, i) => (i === 0 ? { ...st, tokens: startTokens(tactic, phase, s.opponentFormation) } : st)),
                }));
                setStepIndex(0);
              }}
              className="min-h-9 rounded-md border border-border bg-surface px-1.5 text-xs font-normal text-foreground"
            >
              <option value="in">{copy.formationIn}</option>
              <option value="out">{copy.formationOut}</option>
            </select>
          </label>
          {canWrite && (
            <>
              <button
                type="button"
                className={btn(false)}
                onClick={() => changeStep((s) => ({ ...s, tokens: startTokens(tactic, sit.phase, sit.opponentFormation) }))}
              >
                {copy.resetShape}
              </button>
              <button type="button" className={btn(false)} onClick={() => changeStep((s) => ({ ...s, shapes: [], notes: [] }))}>
                {copy.clearDrawings}
              </button>
              <button type="button" className={`${btn(false)} text-danger`} onClick={removeSituation}>
                {copy.deleteSituation}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {/* Steps */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1.5">
          <span className="px-1 text-[11px] font-semibold text-muted">{copy.steps}</span>
          {sit.steps.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={i === stepIndex && !playing}
              onClick={() => {
                setPlaying(null);
                setStepIndex(i);
              }}
              title={s.title || copy.step.replace("{n}", String(i + 1))}
              className={`inline-flex size-9 items-center justify-center rounded-md text-xs font-bold ${
                i === (playing ? playing.from : stepIndex) ? "bg-primary text-on-primary" : "border border-border hover:bg-surface-muted"
              }`}
            >
              {i + 1}
            </button>
          ))}
          {canWrite && (
            <>
              <button type="button" onClick={addStep} disabled={sit.steps.length >= MAX_STEPS} className={btn(false)}>
                + {copy.addStep}
              </button>
              <button type="button" onClick={removeStep} disabled={sit.steps.length <= 1} className={btn(false)} aria-label={copy.deleteStep} title={copy.deleteStep}>
                ✕
              </button>
            </>
          )}
          <button
            type="button"
            disabled={sit.steps.length < 2}
            onClick={() => (playing ? setPlaying(null) : (setStepIndex(0), setPlaying({ from: 0, t: 0 })))}
            className={`${btn(Boolean(playing))} ml-auto border border-border`}
          >
            <span aria-hidden="true">{playing ? "■" : "▶"}</span>
            {playing ? copy.stop : copy.play}
          </button>
          <input
            key={`${sit.id}-${step.id}`}
            aria-label={copy.stepTitle}
            placeholder={copy.stepTitle}
            defaultValue={step.title}
            disabled={!canWrite || Boolean(playing)}
            maxLength={60}
            onBlur={(e) => {
              const title = e.target.value.trim();
              if (title !== step.title) changeStep((s) => ({ ...s, title }));
            }}
            className="min-h-9 w-full rounded-md border border-border bg-surface px-2 text-sm sm:w-auto sm:min-w-64 sm:flex-1 disabled:bg-surface-muted"
          />
        </div>

        {/* The board, as big as the screen allows without scrolling. */}
        <div className="relative mx-auto w-full" style={{ maxWidth: `calc((100vh - 320px) * ${W / H})` }}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${copy.boardLabel}: ${sit.name}, ${copy.step.replace("{n}", String(stepIndex + 1))}${step.title ? `, ${step.title}` : ""}`}
            className={`block w-full touch-none select-none rounded-xl bg-pitch ${tool === "move" ? "cursor-grab" : tool === "erase" ? "cursor-pointer" : "cursor-crosshair"}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <defs>
              {(["run", "pass", "dribble"] as const).map((k) => (
                <marker key={k} id={`${markerId}-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
                  <path d="M0 0L10 5L0 10z" fill={SHAPE_COLOR[k]} />
                </marker>
              ))}
            </defs>
            <PitchLines />
            {/* Where players stood in the step before. */}
            {previous &&
              tokenIds.map((id) => {
                const a = positionIn(previous, id);
                const b = positions[id]!;
                if (Math.hypot(a.x - b.x, a.y - b.y) < 1.5) return null;
                return (
                  <line key={`trail-${id}`} x1={sx(a.x)} y1={sy(a.y)} x2={sx(b.x)} y2={sy(b.y)} stroke="#fff" strokeOpacity="0.35" strokeWidth="0.3" strokeDasharray="0.6 0.6" />
                );
              })}
            {[...shapes, ...(preview ? [preview] : [])].map((s) => (
              <ShapeView key={s.id} shape={s} markerId={markerId} />
            ))}
            {tokenIds.map((id) => {
              const p = positions[id]!;
              if (id === "ball") {
                return (
                  <g key={id} data-token={id} transform={`translate(${sx(p.x)} ${sy(p.y)})`} className={tool === "move" && canWrite ? "cursor-grab" : ""}>
                    <circle r="1.1" fill="#fff" stroke="#14171a" strokeWidth="0.25" />
                    <title>{copy.ball}</title>
                  </g>
                );
              }
              const ours = id.startsWith("h:");
              const slotKey = id.slice(2);
              const player = ours ? playerById.get(tactic.lineup[slotKey] ?? "") : undefined;
              const label = ours ? (player?.shirtNumber ?? "") : String(Number(slotKey) + 1);
              const name = player ? shortName(player.fullName) : ours ? slots.find((s) => s.key === slotKey)?.label : undefined;
              return (
                <g key={id} data-token={id} transform={`translate(${sx(p.x)} ${sy(p.y)})`} className={tool === "move" && canWrite ? "cursor-grab" : ""}>
                  <circle r="2.3" fill={ours ? "var(--primary)" : "#c62f34"} stroke="#fff" strokeWidth="0.35" />
                  <text textAnchor="middle" dominantBaseline="central" fontSize="1.9" fontWeight="700" fill="#fff">
                    {label}
                  </text>
                  {ours && showNames && name && (
                    <text y="3.9" textAnchor="middle" fontSize="1.6" fontWeight="600" fill="#fff" paintOrder="stroke" stroke="rgba(0,0,0,0.55)" strokeWidth="0.45">
                      {name}
                    </text>
                  )}
                  <title>{player?.fullName ?? name ?? ""}</title>
                </g>
              );
            })}
            {step.notes.map((n) => (
              <g key={n.id} data-note={n.id} transform={`translate(${sx(n.at.x)} ${sy(n.at.y)})`}>
                <text fontSize="2" fontWeight="700" fill="#fff" paintOrder="stroke" stroke="rgba(0,0,0,0.7)" strokeWidth="0.6">
                  {n.text}
                </text>
              </g>
            ))}
          </svg>
          {textAt && (
            <input
              autoFocus
              aria-label={copy.textPrompt}
              placeholder={copy.textPrompt}
              maxLength={120}
              className="absolute min-h-9 w-56 rounded-md border border-border bg-surface px-2 text-sm shadow-lg"
              style={{ left: `${Math.min(textAt.x, 70)}%`, top: `${textAt.y}%` }}
              onBlur={(e) => {
                const text = e.target.value.trim();
                const at = textAt;
                setTextAt(null);
                if (text) changeStep((s) => ({ ...s, notes: [...s.notes, { id: uid(), at, text }] }));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") setTextAt(null);
              }}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <Legend kind="run" text={copy.legendRun} markerId={markerId} />
          <Legend kind="pass" text={copy.legendPass} markerId={markerId} />
          <Legend kind="dribble" text={copy.legendDribble} markerId={markerId} />
          <Legend kind="zone" text={copy.legendZone} markerId={markerId} />
          {canWrite && (
            <span className="ml-auto">
              <InfoTip label={copy.boardHelp} align="right">
                {copy.boardHint}
              </InfoTip>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function PitchLines() {
  return (
    <g fill="none" stroke="var(--pitch-line)" strokeWidth="0.3" pointerEvents="none">
      <rect x="1" y="1" width={W - 2} height={H - 2} />
      <line x1={W / 2} y1="1" x2={W / 2} y2={H - 1} />
      <circle cx={W / 2} cy={H / 2} r="9.15" />
      <rect x="1" y={H / 2 - 20.16} width="16.5" height="40.32" />
      <rect x={W - 17.5} y={H / 2 - 20.16} width="16.5" height="40.32" />
      <rect x="1" y={H / 2 - 9.16} width="5.5" height="18.32" />
      <rect x={W - 6.5} y={H / 2 - 9.16} width="5.5" height="18.32" />
      <circle cx={W / 2} cy={H / 2} r="0.4" fill="var(--pitch-line)" />
    </g>
  );
}

function ShapeView({ shape, markerId }: { shape: Shape; markerId: string }) {
  const { from, to, kind } = shape;
  const color = SHAPE_COLOR[kind];
  if (kind === "zone") {
    const x = Math.min(from.x, to.x);
    const y = Math.min(from.y, to.y);
    return (
      <rect
        data-shape={shape.id}
        x={sx(x)}
        y={sy(y)}
        width={sx(Math.abs(to.x - from.x))}
        height={sy(Math.abs(to.y - from.y))}
        rx="1"
        fill={color}
        fillOpacity="0.16"
        stroke={color}
        strokeOpacity="0.7"
        strokeWidth="0.3"
        strokeDasharray="1 0.6"
      />
    );
  }
  const d = kind === "dribble" ? wavyPath(from, to) : `M${sx(from.x)} ${sy(from.y)} L${sx(to.x)} ${sy(to.y)}`;
  return (
    <g data-shape={shape.id}>
      {/* A wider invisible line makes thin arrows easy to hit with "Sudda". */}
      <path d={d} stroke="transparent" strokeWidth="2.5" fill="none" />
      <path
        d={d}
        stroke={color}
        strokeWidth={kind === "pass" ? 0.5 : 0.4}
        strokeDasharray={kind === "run" ? "1.2 0.8" : undefined}
        fill="none"
        markerEnd={`url(#${markerId}-${kind})`}
        strokeLinecap="round"
      />
    </g>
  );
}

function wavyPath(a: Point, b: Point): string {
  const x1 = sx(a.x);
  const y1 = sy(a.y);
  const x2 = sx(b.x);
  const y2 = sy(b.y);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const waves = Math.max(2, Math.round(len / 3));
  const nx = -(y2 - y1) / (len || 1);
  const ny = (x2 - x1) / (len || 1);
  let d = `M${x1} ${y1}`;
  for (let i = 1; i <= waves; i++) {
    const t = i / waves;
    const mid = (i - 0.5) / waves;
    const side = i % 2 ? 1 : -1;
    const cx = x1 + (x2 - x1) * mid + nx * side;
    const cy = y1 + (y2 - y1) * mid + ny * side;
    d += ` Q${cx} ${cy} ${x1 + (x2 - x1) * t} ${y1 + (y2 - y1) * t}`;
  }
  return d;
}

function Legend({ kind, text, markerId }: { kind: ShapeKind; text: string; markerId: string }) {
  const color = SHAPE_COLOR[kind];
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 24 8" className="h-4 w-10 rounded-sm bg-pitch" aria-hidden="true">
        {kind === "zone" ? (
          <rect x="5" y="1.5" width="14" height="5" rx="1" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="0.6" strokeDasharray="1.5 1" />
        ) : (
          <path
            d={kind === "dribble" ? "M3 4 Q5 2 7 4 T11 4 T15 4 T19 4" : "M3 4 L19 4"}
            stroke={color}
            strokeWidth={kind === "pass" ? 1.1 : 0.9}
            strokeDasharray={kind === "run" ? "2 1.4" : undefined}
            fill="none"
            markerEnd={`url(#${markerId}-${kind})`}
          />
        )}
      </svg>
      {text}
    </span>
  );
}

function ToolIcon({ tool }: { tool: Tool }) {
  const paths: Record<Tool, React.ReactNode> = {
    move: <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />,
    run: <path d="M4 18L18 6M18 6h-5M18 6v5" strokeDasharray="3 2.5" />,
    pass: <path d="M4 18L18 6M18 6h-5M18 6v5" />,
    dribble: <path d="M3 16c2-3 3 1 5-2s3 1 5-2 3 1 5-2M18 10V6h-4" />,
    zone: <rect x="4" y="6" width="16" height="12" rx="2" strokeDasharray="3 2" />,
    text: <path d="M5 6h14M12 6v13M9 19h6" />,
    erase: <path d="M7 17l-3-3 9-9 6 6-6 6H7zM10 11l5 5M13 19h7" />,
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[tool]}
    </svg>
  );
}

function nearestToken(at: Point, tokens: Record<string, Point>, ids: string[]): string | null {
  let best: string | null = null;
  let distance = 4;
  for (const id of ids) {
    if (id === "ball") continue;
    const p = tokens[id];
    if (!p) continue;
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d < distance) {
      distance = d;
      best = id;
    }
  }
  return best;
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
