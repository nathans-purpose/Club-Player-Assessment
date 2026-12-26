"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PitchMiniMap, TrainingPitch } from "@/components/training-pitch";
import {
  FOCUS_COLORS,
  FOCUS_LABELS,
  isWholePitch,
  pad,
  partName,
  timeline,
  viewOf,
  whenLabel,
  type TrainingPlan,
} from "@/lib/training-plan/model";

// The session at the pitch (TJ, 2026-12-26): one part at a time, big, with a
// countdown. Standing pitch on a phone held upright, lying on a computer.

const portraitQuery = "(orientation: portrait)";
function subscribe(cb: () => void) {
  const mq = window.matchMedia(portraitQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function Presenter({
  plan,
  start,
  backHref,
  names,
}: {
  plan: TrainingPlan;
  start: number;
  backHref: string;
  names: Record<string, string>;
}) {
  const portrait = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(portraitQuery).matches,
    () => false,
  );
  const parts = timeline(plan.parts);
  const [index, setIndex] = useState(
    Math.min(Math.max(0, start), Math.max(0, parts.length - 1)),
  );
  const part = parts[index];
  const [left, setLeft] = useState((part?.minutes ?? 0) * 60);
  const [running, setRunning] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () =>
        setLeft((s) => {
          if (s <= 1) {
            // Time is up: stop and buzz the phone.
            setRunning(false);
            navigator.vibrate?.([300, 150, 300]);
            return 0;
          }
          return s - 1;
        }),
      1000,
    );
    return () => clearInterval(timer);
  }, [running]);

  function go(to: number) {
    if (to < 0 || to >= parts.length) return;
    setIndex(to);
    setLeft(parts[to]!.minutes * 60);
    setRunning(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
      if (e.key === " ") {
        e.preventDefault();
        setRunning((r) => !r);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const orientation = portrait ? "vertical" : "horizontal";
  const view = part ? viewOf(part) : null;
  const done = part ? 1 - left / (part.minutes * 60) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0f1a14] text-white"
      data-testid="presenter"
      data-orientation={orientation}
      onTouchStart={(e) =>
        (touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY })
      }
      onTouchEnd={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t) return;
        const dx = e.changedTouches[0]!.clientX - t.x;
        const dy = e.changedTouches[0]!.clientY - t.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5)
          go(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <Link
          href={backHref}
          aria-label="Tillbaka till planen"
          className="grid size-11 place-items-center rounded-full text-2xl hover:bg-white/10"
        >
          ‹
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-xs opacity-70">
            {whenLabel(plan)} · Del {index + 1} av {parts.length}
          </p>
          <h1 className="truncate text-lg font-bold">
            {part ? partName(part) : "Inga delar"}
          </h1>
        </div>
        {part && (
          <span className="rounded-full bg-white/12 px-3 py-1 text-sm tabular-nums">
            {pad(part.from)}–{pad(part.to)}
          </span>
        )}
      </div>
      <div className="flex gap-1 px-4 pb-2.5" aria-hidden="true">
        {parts.map((p, i) => (
          <i
            key={p.id}
            className="block h-1 rounded-full"
            style={{
              flex: p.minutes,
              background:
                i < index
                  ? "#9be36b"
                  : i === index
                    ? `linear-gradient(90deg,#9be36b ${done * 100}%,rgba(255,255,255,.25) ${done * 100}%)`
                    : "rgba(255,255,255,.2)",
            }}
          />
        ))}
      </div>

      {part && view ? (
        <div
          className={`flex min-h-0 flex-1 gap-4 px-3 ${portrait ? "flex-col" : "flex-row pb-3"}`}
        >
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-[#2a6f43]">
            <TrainingPitch
              orientation={orientation}
              view={view}
              exercises={part.exercises}
              names={names}
              className="absolute inset-0 h-full w-full"
              title={`Planen för del ${index + 1}`}
            />
            {!isWholePitch(view) && (
              <PitchMiniMap
                orientation={orientation}
                exercises={part.exercises}
                view={view}
                className={`absolute right-2.5 bottom-2.5 overflow-hidden rounded-lg border-2 border-white shadow-lg ${portrait ? "h-20 w-[52px]" : "h-[72px] w-[110px]"}`}
              />
            )}
          </div>
          <div
            className={`flex flex-col gap-2 ${portrait ? "" : "w-[22rem] shrink-0 overflow-y-auto"}`}
          >
            {part.exercises.map((ex, i) => (
              <div key={ex.id} className="text-[15px] leading-snug">
                {part.exercises.length > 1 && (
                  <span className="mr-1.5 rounded-md bg-white/15 px-1.5 text-xs font-bold">
                    {String.fromCharCode(65 + i)}
                  </span>
                )}
                <span className="font-semibold">{ex.name}</span>
                {ex.points.length > 0 && (
                  <span className="opacity-75">
                    {" "}
                    · {ex.points.slice(0, portrait ? 2 : 6).join(" · ")}
                  </span>
                )}
              </div>
            ))}
            <span
              className="text-xs font-semibold"
              style={{ color: FOCUS_COLORS[part.focus] }}
            >
              {FOCUS_LABELS[part.focus]}
            </span>
          </div>
        </div>
      ) : (
        <p className="p-6 opacity-70">Passet har inga delar ännu.</p>
      )}

      <div className="flex items-center gap-3 px-4 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          aria-label="Föregående del"
          disabled={index === 0}
          onClick={() => go(index - 1)}
          className="grid size-14 place-items-center rounded-full bg-white/12 text-2xl disabled:opacity-30"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="flex-1 text-center"
          aria-label={running ? "Pausa klockan" : "Starta klockan"}
        >
          <span
            className="block text-4xl font-bold tracking-tight tabular-nums"
            role="timer"
          >
            {pad(Math.floor(left / 60))}:{pad(left % 60)}
          </span>
          <span className="block text-xs opacity-65">
            {left === 0
              ? "Klar"
              : running
                ? "Tryck för paus"
                : `Tryck för att starta · ${part?.minutes ?? 0} min`}
          </span>
        </button>
        <button
          type="button"
          aria-label="Nästa del"
          disabled={index >= parts.length - 1}
          onClick={() => go(index + 1)}
          className="grid size-14 place-items-center rounded-full bg-[#9be36b] text-2xl text-[#10301e] disabled:opacity-30"
        >
          ›
        </button>
      </div>
    </div>
  );
}
