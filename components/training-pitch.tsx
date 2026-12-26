import type { PointerEvent as ReactPointerEvent, ReactNode, Ref } from "react";
import {
  PITCH_LENGTH as L,
  PITCH_WIDTH as W,
  height,
  width,
  type Exercise,
  type Item,
  type Rect,
} from "@/lib/training-plan/model";

// The training plan's pitch: a real 105 × 68 m pitch drawn in metres, lying
// (desktop, PDF) or standing (phone). It shows a view of it: zoomed in on the
// part's area with the rest of the pitch dimmed around it, or the whole pitch.

export type Orientation = "horizontal" | "vertical";

const AREA_COLORS = ["#9be36b", "#7fb6f0"];
const PLAYER_FILL: Partial<Record<Item["kind"], string>> = {
  player: "#ffffff",
  opponent: "#2c6fb8",
  neutral: "#f2c230",
  keeper: "#14171a",
};

/** Pitch metres → drawing units. Standing: our goal at the bottom, theirs at the top. */
export function toView(
  orientation: Orientation,
  x: number,
  y: number,
): [number, number] {
  return orientation === "vertical" ? [y, L - x] : [x, y];
}

/** Drawing units → pitch metres. */
export function fromView(
  orientation: Orientation,
  vx: number,
  vy: number,
): { x: number; y: number } {
  return orientation === "vertical" ? { x: L - vy, y: vx } : { x: vx, y: vy };
}

function rectIn(
  orientation: Orientation,
  r: Rect,
): { x: number; y: number; w: number; h: number } {
  const [ax, ay] = toView(orientation, r.x0, r.y0);
  const [bx, by] = toView(orientation, r.x1, r.y1);
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    w: Math.abs(ax - bx),
    h: Math.abs(ay - by),
  };
}

/** The viewBox for a view of the pitch, with a margin around it. */
export function viewBoxOf(
  orientation: Orientation,
  view: Rect,
  margin?: number,
): [number, number, number, number] {
  const r = rectIn(orientation, view);
  const m = margin ?? Math.max(2, Math.max(r.w, r.h) * 0.04);
  return [r.x - m, r.y - m, r.w + 2 * m, r.h + 2 * m];
}

export function TrainingPitch({
  orientation = "horizontal",
  view,
  exercises,
  selectedId,
  dim = true,
  labels = true,
  className,
  svgRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  overlay,
  title,
  fit = "meet",
  itemPointer,
  areaPointer,
  highlightId,
  names,
  decorative = false,
  aspect = orientation === "vertical" ? 0.62 : 2,
}: {
  /** The box's width / height, roughly; keeps players the same size on screen at every zoom. */
  aspect?: number;
  /** A small picture beside a text that already says what it is. */
  decorative?: boolean;
  /** Player id → name shown under a dot. */
  names?: Record<string, string>;
  orientation?: Orientation;
  view: Rect;
  exercises: Exercise[];
  /** The exercise being edited; the other is drawn a little fainter. */
  selectedId?: string;
  /** Darken the pitch outside the areas in use. */
  dim?: boolean;
  /** Letters and sizes on the areas. Off for small pictures. */
  labels?: boolean;
  className?: string;
  svgRef?: Ref<SVGSVGElement>;
  onPointerDown?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  /** Drawn on top, in view units (e.g. a rectangle being drawn). */
  overlay?: ReactNode;
  title?: string;
  /** "slice" fills a small picture; "meet" shows the whole view. */
  fit?: "meet" | "slice";
  /** Marks items as draggable (data attributes the editor reads). */
  itemPointer?: boolean;
  areaPointer?: boolean;
  highlightId?: string | null;
}) {
  const o = orientation;
  const vb = viewBoxOf(o, view);
  // A view at one end of the pitch keeps that end at the edge, so the extra
  // room shows the rest of the pitch and not the space behind the goal.
  const atFar = view.x1 >= 104.5 && view.x0 > 0.5;
  const atNear = view.x0 <= 0.5 && view.x1 < 104.5;
  const align =
    o === "vertical"
      ? atFar
        ? "xMidYMin"
        : atNear
          ? "xMidYMax"
          : "xMidYMid"
      : atFar
        ? "xMaxYMid"
        : atNear
          ? "xMinYMid"
          : "xMidYMid";
  // Sizes follow the zoom, so players look the same size on the screen.
  // The box is usually about 2:1 lying and 3:5 standing; with "meet" the
  // drawing then spans this many metres across, whatever the zoom.
  const across =
    fit === "slice"
      ? Math.min(vb[2], vb[3] * aspect)
      : Math.max(vb[2], vb[3] * aspect);
  // Bigger on a standing phone, where the pitch is narrow.
  const r = across * (o === "vertical" ? 0.021 : 0.0135);
  const line = across * 0.0028;
  const font = across * (o === "vertical" ? 0.026 : 0.019);
  const full = rectIn(o, { x0: 0, y0: 0, x1: L, y1: W });
  const lines = "rgba(255,255,255,.72)";

  const mark = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    key: string,
  ) => {
    const b = rectIn(o, { x0, y0, x1, y1 });
    return (
      <rect
        key={key}
        x={b.x}
        y={b.y}
        width={b.w}
        height={b.h}
        fill="none"
        stroke={lines}
        strokeWidth={line}
      />
    );
  };
  const centre = toView(o, L / 2, W / 2);
  const [hx0, hy0] = toView(o, L / 2, 0);
  const [hx1, hy1] = toView(o, L / 2, W);

  // Stripes across the length.
  const stripes = Array.from({ length: 12 }, (_, i) => {
    const b = rectIn(o, {
      x0: (i * L) / 12,
      y0: 0,
      x1: ((i + 0.5) * L) / 12,
      y1: W,
    });
    return (
      <rect
        key={`s${i}`}
        x={b.x}
        y={b.y}
        width={b.w}
        height={b.h}
        fill="#2f7a4a"
      />
    );
  });

  let hole = `M${vb[0] - 200} ${vb[1] - 200}h${vb[2] + 400}v${vb[3] + 400}h${-(vb[2] + 400)}Z`;
  for (const ex of exercises) {
    const b = rectIn(o, ex.area);
    hole += `M${b.x} ${b.y}v${b.h}h${b.w}v${-b.h}Z`;
  }
  const markerId = `tp-${Math.round(vb[0] * 7 + vb[1] * 13 + vb[2])}-${exercises.map((e) => e.id.slice(0, 4)).join("")}`;

  return (
    <svg
      ref={svgRef}
      viewBox={vb.join(" ")}
      preserveAspectRatio={`${align} ${fit}`}
      className={className}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : (title ?? "Fotbollsplan")}
      aria-hidden={decorative || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={onPointerDown ? { touchAction: "none" } : undefined}
    >
      <defs>
        <marker
          id={`${markerId}-w`}
          viewBox="0 0 6 6"
          refX="5"
          refY="3"
          markerWidth="3"
          markerHeight="3"
          orient="auto"
        >
          <path d="M0 0L6 3L0 6z" fill="#fff" />
        </marker>
        <marker
          id={`${markerId}-y`}
          viewBox="0 0 6 6"
          refX="5"
          refY="3"
          markerWidth="3"
          markerHeight="3"
          orient="auto"
        >
          <path d="M0 0L6 3L0 6z" fill="#ffd84d" />
        </marker>
      </defs>
      <rect
        x={vb[0] - 200}
        y={vb[1] - 200}
        width={vb[2] + 400}
        height={vb[3] + 400}
        fill="#2a6f43"
      />
      <g>{stripes}</g>
      <g>
        {mark(0, 0, L, W, "out")}
        <line
          x1={hx0}
          y1={hy0}
          x2={hx1}
          y2={hy1}
          stroke={lines}
          strokeWidth={line}
        />
        <circle
          cx={centre[0]}
          cy={centre[1]}
          r={9.15}
          fill="none"
          stroke={lines}
          strokeWidth={line}
        />
        <circle cx={centre[0]} cy={centre[1]} r={0.5} fill={lines} />
        {mark(0, 13.84, 16.5, 54.16, "pl")}
        {mark(88.5, 13.84, 105, 54.16, "pr")}
        {mark(0, 24.84, 5.5, 43.16, "gl")}
        {mark(99.5, 24.84, 105, 43.16, "gr")}
        {mark(-1.6, 30.34, 0, 37.66, "nl")}
        {mark(105, 30.34, 106.6, 37.66, "nr")}
      </g>
      {dim && exercises.length > 0 && (
        <path d={hole} fill="rgba(10,25,16,.5)" fillRule="evenodd" />
      )}
      {exercises.map((ex, i) => {
        const b = rectIn(o, ex.area);
        const color = AREA_COLORS[i % 2]!;
        const faint = selectedId !== undefined && selectedId !== ex.id;
        const size =
          ex.zone === "full"
            ? "Hela planen"
            : ex.zone === "half"
              ? "Halva planen"
              : `${Math.round(width(ex.area))} × ${Math.round(height(ex.area))} m`;
        return (
          <g key={ex.id} opacity={faint ? 0.75 : 1}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={0.8}
              fill={i === 0 ? "rgba(155,227,107,.10)" : "rgba(127,182,240,.10)"}
              stroke={color}
              strokeWidth={line * 1.7}
              strokeDasharray={`${line * 6} ${line * 3.5}`}
              data-area={areaPointer ? ex.id : undefined}
              style={areaPointer ? { cursor: "move" } : undefined}
            />
            {labels && (
              <>
                <rect
                  x={b.x + font * 0.4}
                  y={b.y + font * 0.4}
                  width={font * 1.5}
                  height={font * 1.5}
                  rx={font * 0.35}
                  fill={color}
                />
                <text
                  x={b.x + font * 1.15}
                  y={b.y + font * 1.55}
                  fontSize={font * 1.1}
                  fontWeight={700}
                  textAnchor="middle"
                  fill="#10301e"
                >
                  {String.fromCharCode(65 + i)}
                </text>
                {b.w > font * 8 && (
                  <text
                    x={b.x + b.w - font * 0.5}
                    y={b.y + font * 1.4}
                    fontSize={font * 0.9}
                    fontWeight={600}
                    textAnchor="end"
                    fill="rgba(255,255,255,.88)"
                  >
                    {size}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}
      {exercises.flatMap((ex) =>
        ex.items.map((it) => (
          <PitchItem
            key={it.id}
            item={it}
            o={o}
            r={r}
            line={line}
            markerId={markerId}
            exerciseId={ex.id}
            pointer={itemPointer}
            highlight={highlightId === it.id}
            name={it.playerId ? names?.[it.playerId] : undefined}
          />
        )),
      )}
      {overlay}
      {/* Keeps the pitch's outline crisp over the dimmed edge. */}
      <rect
        x={full.x}
        y={full.y}
        width={full.w}
        height={full.h}
        fill="none"
        stroke="rgba(255,255,255,.25)"
        strokeWidth={line}
        pointerEvents="none"
      />
    </svg>
  );
}

function PitchItem({
  item,
  o,
  r,
  line,
  markerId,
  exerciseId,
  pointer,
  highlight,
  name,
}: {
  name?: string;
  item: Item;
  o: Orientation;
  r: number;
  line: number;
  markerId: string;
  exerciseId: string;
  pointer?: boolean;
  highlight: boolean;
}) {
  const data = pointer
    ? {
        "data-item": item.id,
        "data-exercise": exerciseId,
        style: { cursor: "grab" },
      }
    : {};
  const [x, y] = toView(o, item.x, item.y);
  if (item.kind === "run" || item.kind === "pass") {
    const [x2, y2] = toView(o, item.x2 ?? item.x, item.y2 ?? item.y);
    const color = item.kind === "pass" ? "#ffd84d" : "#ffffff";
    return (
      <g {...data}>
        {/* A wider invisible line makes the arrow easy to grab. */}
        {pointer && (
          <line
            x1={x}
            y1={y}
            x2={x2}
            y2={y2}
            stroke="transparent"
            strokeWidth={r * 1.6}
          />
        )}
        <line
          x1={x}
          y1={y}
          x2={x2}
          y2={y2}
          stroke={highlight ? "#ff8a65" : color}
          strokeWidth={r * 0.32}
          strokeDasharray={
            item.kind === "run" ? `${r * 0.9} ${r * 0.6}` : undefined
          }
          markerEnd={`url(#${markerId}-${item.kind === "pass" ? "y" : "w"})`}
        />
      </g>
    );
  }
  if (item.kind === "cone") {
    const k = r * 0.75;
    return (
      <path
        {...data}
        d={`M${x} ${y - k}l${k * 0.9} ${k * 1.6}h${-k * 1.8}z`}
        fill="#ffb02e"
        stroke={highlight ? "#ff8a65" : "#9a5b00"}
        strokeWidth={line * 0.6}
      />
    );
  }
  if (item.kind === "ball") {
    return (
      <circle
        {...data}
        cx={x}
        cy={y}
        r={r * 0.45}
        fill="#fff"
        stroke={highlight ? "#ff8a65" : "#111"}
        strokeWidth={line * 0.6}
      />
    );
  }
  if (item.kind === "goal") {
    // A portable goal, 5 m wide, its mouth facing `facing` on the lying pitch.
    const gw = 5;
    const depth = 1.6;
    const f = item.facing ?? "right";
    const rr =
      f === "right" || f === "left"
        ? {
            x0: f === "right" ? item.x - depth : item.x,
            x1: f === "right" ? item.x : item.x + depth,
            y0: item.y - gw / 2,
            y1: item.y + gw / 2,
          }
        : {
            x0: item.x - gw / 2,
            x1: item.x + gw / 2,
            y0: f === "down" ? item.y - depth : item.y,
            y1: f === "down" ? item.y : item.y + depth,
          };
    const b = rectIn(o, rr);
    return (
      <rect
        {...data}
        x={b.x}
        y={b.y}
        width={b.w}
        height={b.h}
        fill="rgba(255,255,255,.35)"
        stroke={highlight ? "#ff8a65" : "#fff"}
        strokeWidth={line * 1.2}
      />
    );
  }
  const fill = PLAYER_FILL[item.kind] ?? "#fff";
  const text =
    item.kind === "player" || item.kind === "neutral" ? "#1f5c3a" : "#fff";
  // Short tags (a number, MV) go inside the dot; a name goes under it.
  const inside = item.label && item.label.length <= 3 ? item.label : undefined;
  const under =
    name ?? (item.label && item.label.length > 3 ? item.label : undefined);
  return (
    <g {...data}>
      <circle
        cx={x}
        cy={y}
        r={r}
        fill={fill}
        stroke={highlight ? "#ff8a65" : "rgba(0,0,0,.3)"}
        strokeWidth={highlight ? line * 1.5 : line * 0.5}
      />
      {inside && (
        <text
          x={x}
          y={y + r * 0.38}
          fontSize={r * (inside.length > 2 ? 0.8 : 1.05)}
          fontWeight={700}
          textAnchor="middle"
          fill={text}
          pointerEvents="none"
        >
          {inside}
        </text>
      )}
      {under && (
        <text
          x={x}
          y={y + r * 2.05}
          fontSize={r * 0.95}
          fontWeight={600}
          textAnchor="middle"
          fill="#fff"
          stroke="rgba(0,0,0,.55)"
          strokeWidth={r * 0.22}
          paintOrder="stroke"
          pointerEvents="none"
        >
          {under}
        </text>
      )}
    </g>
  );
}

/** A small map of the whole pitch with the part's areas and the visible view framed. */
export function PitchMiniMap({
  orientation = "horizontal",
  exercises,
  view,
  className,
}: {
  orientation?: Orientation;
  exercises: Exercise[];
  view: Rect;
  className?: string;
}) {
  const o = orientation;
  const vb = viewBoxOf(o, { x0: 0, y0: 0, x1: L, y1: W }, 1.5);
  const f = rectIn(o, view);
  return (
    <div className={className} aria-hidden="true">
      <svg viewBox={vb.join(" ")} className="h-full w-full">
        <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill="#1d5434" />
        {(() => {
          const p = rectIn(o, { x0: 0, y0: 0, x1: L, y1: W });
          const [hx0, hy0] = toView(o, L / 2, 0);
          const [hx1, hy1] = toView(o, L / 2, W);
          const c = toView(o, L / 2, W / 2);
          return (
            <g fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={0.7}>
              <rect x={p.x} y={p.y} width={p.w} height={p.h} />
              <line x1={hx0} y1={hy0} x2={hx1} y2={hy1} />
              <circle cx={c[0]} cy={c[1]} r={9.15} />
            </g>
          );
        })()}
        {exercises.map((ex, i) => {
          const b = rectIn(o, ex.area);
          return (
            <rect
              key={ex.id}
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill={i ? "rgba(127,182,240,.45)" : "rgba(155,227,107,.45)"}
            />
          );
        })}
        <rect
          x={f.x}
          y={f.y}
          width={f.w}
          height={f.h}
          fill="none"
          stroke="#fff"
          strokeWidth={1.6}
        />
      </svg>
    </div>
  );
}
