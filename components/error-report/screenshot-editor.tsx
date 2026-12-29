"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

export type EditorCopy = {
  pickArea: string;
  wholePage: string;
  cancel: string;
  pen: string;
  box: string;
  arrow: string;
  undo: string;
  done: string;
  colour: string;
  red: string;
  yellow: string;
};

type Rect = { x: number; y: number; w: number; h: number };
type Tool = "pen" | "box" | "arrow";
type Shape =
  | { kind: "pen"; colour: string; width: number; points: [number, number][] }
  | { kind: "box" | "arrow"; colour: string; width: number; from: [number, number]; to: [number, number] };

const COLOURS = { red: "#ef2d3a", yellow: "#ffd21f" } as const;
/** A screenshot wider than this is shrunk before it is sent. */
const MAX_WIDTH = 2000;

/**
 * Felanmälan's screenshot: first the page as it was, frozen, where the person
 * drags over the part they want to show (or takes the whole page); then that
 * part, where they can draw, frame or point at what is wrong. Hands back a JPEG.
 */
export function ScreenshotEditor({
  image,
  copy,
  onDone,
  onCancel,
}: {
  /** The visible part of the page, drawn at `image.width / window.innerWidth` pixels per CSS pixel. */
  image: HTMLCanvasElement;
  copy: EditorCopy;
  onDone: (blob: Blob) => void;
  onCancel: () => void;
}) {
  const [crop, setCrop] = useState<{ canvas: HTMLCanvasElement; cssWidth: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[200] select-none" data-report-ignore data-testid="screenshot-editor">
      {crop ? (
        <DrawStep base={crop.canvas} cssWidth={crop.cssWidth} copy={copy} onDone={onDone} onCancel={onCancel} />
      ) : (
        <CropStep image={image} copy={copy} onPick={setCrop} onCancel={onCancel} />
      )}
    </div>
  );
}

const pill =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function CropStep({
  image,
  copy,
  onPick,
  onCancel,
}: {
  image: HTMLCanvasElement;
  copy: EditorCopy;
  onPick: (crop: { canvas: HTMLCanvasElement; cssWidth: number }) => void;
  onCancel: () => void;
}) {
  const [rect, setRect] = useState<Rect | null>(null);
  const start = useRef<[number, number] | null>(null);
  const [url] = useState(() => image.toDataURL("image/png"));

  const cut = (r: Rect) => {
    const scale = image.width / window.innerWidth;
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(r.w * scale));
    out.height = Math.max(1, Math.round(r.h * scale));
    out.getContext("2d")!.drawImage(image, r.x * scale, r.y * scale, r.w * scale, r.h * scale, 0, 0, out.width, out.height);
    onPick({ canvas: out, cssWidth: r.w });
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = [e.clientX, e.clientY];
    setRect({ x: e.clientX, y: e.clientY, w: 0, h: 0 });
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    const x = Math.max(0, Math.min(e.clientX, window.innerWidth));
    const y = Math.max(0, Math.min(e.clientY, window.innerHeight));
    setRect({ x: Math.min(s[0], x), y: Math.min(s[1], y), w: Math.abs(x - s[0]), h: Math.abs(y - s[1]) });
  };
  const up = () => {
    start.current = null;
    if (rect && rect.w > 12 && rect.h > 12) cut(rect);
    else setRect(null);
  };

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture made in the browser */}
      <img src={url} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      <div
        className="absolute inset-0 cursor-crosshair touch-none"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = null;
          setRect(null);
        }}
        data-testid="crop-area"
      >
        {rect ? (
          <div
            className="absolute rounded-sm border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
            style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
          />
        ) : (
          <div className="absolute inset-0 bg-black/35" />
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-3">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-neutral-900/90 p-1.5 pl-4 text-white shadow-xl">
          <span className="text-sm">{copy.pickArea}</span>
          <button
            type="button"
            className={`${pill} bg-white text-neutral-900 hover:bg-white/90`}
            onClick={() => cut({ x: 0, y: 0, w: window.innerWidth, h: window.innerHeight })}
          >
            {copy.wholePage}
          </button>
          <button type="button" className={`${pill} hover:bg-white/15`} onClick={onCancel}>
            {copy.cancel}
          </button>
        </div>
      </div>
    </>
  );
}

function DrawStep({
  base,
  cssWidth,
  copy,
  onDone,
  onCancel,
}: {
  base: HTMLCanvasElement;
  /** How wide the part was on the screen: shown at that size, or smaller to fit. */
  cssWidth: number;
  copy: EditorCopy;
  onDone: (blob: Blob) => void;
  onCancel: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>("box");
  const [colour, setColour] = useState<string>(COLOURS.red);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const drawing = useRef<Shape | null>(null);
  const width = Math.max(3, Math.round(Math.max(base.width, base.height) / 260));

  const paint = (extra?: Shape | null) => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(base, 0, 0);
    for (const s of extra ? [...shapes, extra] : shapes) drawShape(ctx, s);
  };
  useLayoutEffect(paint);

  const point = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * base.width, ((e.clientY - r.top) / r.height) * base.height];
  };
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    drawing.current = tool === "pen" ? { kind: "pen", colour, width, points: [p] } : { kind: tool, colour, width, from: p, to: p };
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const s = drawing.current;
    if (!s) return;
    const p = point(e);
    if (s.kind === "pen") s.points.push(p);
    else s.to = p;
    paint(s);
  };
  const up = () => {
    const s = drawing.current;
    drawing.current = null;
    if (!s) return;
    const tiny = s.kind === "pen" ? s.points.length < 2 : Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) < width * 2;
    if (!tiny) setShapes((all) => [...all, s]);
    else paint();
  };

  const finish = () => {
    const c = canvas.current;
    if (!c) return;
    const scale = Math.min(1, MAX_WIDTH / c.width);
    const out = document.createElement("canvas");
    out.width = Math.round(c.width * scale);
    out.height = Math.round(c.height * scale);
    out.getContext("2d")!.drawImage(c, 0, 0, out.width, out.height);
    out.toBlob((blob) => blob && onDone(blob), "image/jpeg", 0.85);
  };

  const toolButton = (value: Tool, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      aria-pressed={tool === value}
      aria-label={label}
      title={label}
      onClick={() => setTool(value)}
      className={`grid size-10 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-white ${tool === value ? "bg-white text-neutral-900" : "hover:bg-white/15"}`}
    >
      {icon}
    </button>
  );

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-950/85 p-3">
      <canvas
        ref={canvas}
        width={base.width}
        height={base.height}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="h-auto cursor-crosshair touch-none rounded-lg bg-white shadow-2xl"
        style={{ width: `min(${Math.round(cssWidth)}px, 100%, calc((100dvh - 7rem) * ${base.width / base.height}))` }}
        data-testid="draw-canvas"
      />
      <div className="flex flex-wrap items-center justify-center gap-1 rounded-full bg-neutral-900/95 p-1.5 text-white shadow-xl">
        {toolButton(
          "box",
          copy.box,
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <rect x="4" y="6" width="16" height="12" rx="1.5" />
          </svg>,
        )}
        {toolButton(
          "arrow",
          copy.arrow,
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 19L19 5M10 5h9v9" />
          </svg>,
        )}
        {toolButton(
          "pen",
          copy.pen,
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" />
          </svg>,
        )}
        <span className="mx-1 h-6 w-px bg-white/25" aria-hidden />
        <div role="radiogroup" aria-label={copy.colour} className="flex gap-1">
          {(Object.keys(COLOURS) as (keyof typeof COLOURS)[]).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={colour === COLOURS[key]}
              aria-label={copy[key]}
              onClick={() => setColour(COLOURS[key])}
              className={`grid size-10 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-white ${colour === COLOURS[key] ? "bg-white/20" : "hover:bg-white/10"}`}
            >
              <span className="size-5 rounded-full ring-2 ring-white/70" style={{ background: COLOURS[key] }} />
            </button>
          ))}
        </div>
        <span className="mx-1 h-6 w-px bg-white/25" aria-hidden />
        <button type="button" disabled={!shapes.length} onClick={() => setShapes((all) => all.slice(0, -1))} className={`${pill} hover:bg-white/15 disabled:opacity-40`}>
          {copy.undo}
        </button>
        <button type="button" onClick={onCancel} className={`${pill} hover:bg-white/15`}>
          {copy.cancel}
        </button>
        <button type="button" onClick={finish} className={`${pill} bg-white font-semibold text-neutral-900 hover:bg-white/90`}>
          {copy.done}
        </button>
      </div>
    </div>
  );
}

function drawShape(ctx: CanvasRenderingContext2D, s: Shape) {
  ctx.save();
  ctx.strokeStyle = s.colour;
  ctx.fillStyle = s.colour;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = s.width;
  if (s.kind === "pen") {
    ctx.beginPath();
    s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  } else if (s.kind === "box") {
    ctx.strokeRect(Math.min(s.from[0], s.to[0]), Math.min(s.from[1], s.to[1]), Math.abs(s.to[0] - s.from[0]), Math.abs(s.to[1] - s.from[1]));
  } else {
    const [x1, y1] = s.from;
    const [x2, y2] = s.to;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = s.width * 4.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - Math.cos(angle) * head * 0.6, y2 - Math.sin(angle) * head * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45));
    ctx.lineTo(x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
