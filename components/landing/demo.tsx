"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { ArcMeter } from "@/components/arc-meter";
import { MenuIcon } from "@/components/menu-icon";
import { Pitch, pitchSpotStyle } from "@/components/pitch";
import { scaleColor } from "@/lib/calc";
import type { MenuItem } from "@/lib/navigation/menu";
import type { PositionCode } from "@/lib/positions";

// The short demo that plays on the start page: four scenes drawn in the app's
// own look, with made-up players only. Each scene runs while the line under
// its tab fills; when the line is full the next scene starts. Pausing stops
// the line, so the timing lives in CSS and costs nothing between frames.
// With reduced motion it starts paused and nothing moves.

type Scene = { id: string; tab: string; icon: MenuItem; caption: string };

const SCENES: Scene[] = [
  {
    id: "idea",
    tab: "Spelidé",
    icon: "playingIdea",
    caption: "Klubben beskriver hur laget vill spela och vad varje position kräver.",
  },
  {
    id: "assess",
    tab: "Bedöm",
    icon: "squad",
    caption: "Varje ledare bedömer spelarna i telefonen, mot positionens krav.",
  },
  {
    id: "team",
    tab: "Lagbild",
    icon: "tactics",
    caption: "Omdömena läggs ihop till en bild av hela truppen på planen.",
  },
  {
    id: "home",
    tab: "Hem",
    icon: "home",
    caption: "Hem visar läget på en skärm: bedömningar, snitt och närvaro.",
  },
];

const SCENE_MS = 6000;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION).matches;
}

export function LandingDemo() {
  const [index, setIndex] = useState(0);
  // Null until the visitor presses play or pause: then it follows reduced motion.
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
  const paused = userPaused ?? reducedMotion;
  // Restarts a scene's animations when it is chosen again.
  const [run, setRun] = useState(0);

  const go = (i: number) => {
    setIndex(i);
    setRun((r) => r + 1);
  };
  const scene = SCENES[index];

  return (
    <section aria-label="Så ser appen ut" className="relative isolate flex flex-col gap-3">
      {/* A soft glow in the club colours behind the window. */}
      <div aria-hidden="true" className="landing-demo-glow absolute -inset-x-6 -top-10 bottom-16 -z-10" />
      <div className="card relative overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[var(--glass-edge)] px-4 py-2.5 text-xs text-muted">
          <span className="font-semibold text-foreground">Exempelklubben IF</span>
          <span>Herr A · 2027</span>
        </div>
        <div className="flex">
          <ul aria-hidden="true" className="hidden flex-col gap-1.5 border-r border-[var(--glass-edge)] p-2.5 sm:flex">
            {SCENES.map((s, i) => (
              <li
                key={s.id}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                  i === index ? "bg-primary text-on-primary" : "text-primary-ink"
                }`}
              >
                <MenuIcon item={s.icon} />
              </li>
            ))}
          </ul>
          {/* The pictures are decorative; the caption below says what each shows. */}
          <div aria-hidden="true" className="relative h-[21rem] min-w-0 flex-1 overflow-hidden p-4 sm:h-[19rem]">
            <div key={`${scene.id}-${run}`} className="h-full">
              {scene.id === "idea" && <IdeaScene />}
              {scene.id === "assess" && <AssessScene />}
              {scene.id === "team" && <TeamScene />}
              {scene.id === "home" && <HomeScene />}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1.5" role="group" aria-label="Välj del av demon">
          {SCENES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => go(i)}
              aria-current={i === index ? "step" : undefined}
              className={`flex min-h-11 flex-col justify-center gap-1.5 rounded-xl px-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
                i === index ? "font-semibold text-foreground" : "text-muted hover:text-foreground"
              }`}
            >
              <span>{s.tab}</span>
              <span className="block h-[3px] overflow-hidden rounded-full bg-border">
                {i === index && (
                  <span
                    key={`${s.id}-${run}`}
                    className="demo-progress block h-full rounded-full bg-primary"
                    style={{
                      animationDuration: `${SCENE_MS}ms`,
                      animationPlayState: paused ? "paused" : "running",
                    }}
                    onAnimationEnd={() => go((index + 1) % SCENES.length)}
                  />
                )}
                {i < index && <span className="block h-full w-full rounded-full bg-primary/40" />}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setUserPaused(!paused)}
          aria-label={paused ? "Spela demon" : "Pausa demon"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-ink hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
            {paused ? <path d="M8 5.5v13l10.5-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
          </svg>
        </button>
      </div>
      <p aria-live="polite" className="min-h-10 text-sm text-muted">
        {scene.caption}
      </p>
    </section>
  );
}

/** Fades and slides an element in after `delay` ms. */
function In({ delay, children, className = "" }: { delay: number; children: ReactNode; className?: string }) {
  return (
    <div className={`demo-in ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

function Panel({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`card-inset p-3 ${className}`}>
      <p className="text-xs font-semibold text-muted">{title}</p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function IdeaScene() {
  const traits = ["Bygger spel bakifrån", "Högt försvar", "Snabba omställningar", "Mycket bollinnehav"];
  const needs: [string, number][] = [
    ["Snabbhet", 3],
    ["Uthållighet", 3],
    ["Inlägg", 2],
    ["Positionsspel", 2],
  ];
  return (
    <div className="grid h-full grid-cols-1 gap-3 sm:grid-cols-2">
      <In delay={0}>
        <Panel title="Så vill vi spela">
          <ul className="flex flex-wrap gap-1.5">
            {traits.map((trait, i) => (
              <li
                key={trait}
                className="demo-pop rounded-full bg-tile px-2.5 py-1 text-xs font-medium text-primary-ink"
                style={{ animationDelay: `${400 + i * 450}ms` }}
              >
                {trait}
              </li>
            ))}
          </ul>
        </Panel>
      </In>
      <In delay={250}>
        <Panel title="Kravprofil · Ytterback">
          <ul className="flex flex-col gap-2">
            {needs.map(([name, weight], i) => (
              <li key={name} className="flex items-center justify-between text-sm">
                <span>{name}</span>
                <span className="flex gap-1">
                  {[1, 2, 3].map((d) => (
                    <span
                      key={d}
                      className={`demo-pop h-2 w-2 rounded-full ${d <= weight ? "bg-primary" : "bg-border"}`}
                      style={{ animationDelay: `${1600 + i * 350 + d * 90}ms` }}
                    />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </In>
      <In delay={3000} className="hidden sm:col-span-2 sm:block">
        <p className="rounded-xl bg-tile px-3 py-2 text-xs text-primary-ink">
          Spelarkortet frågar nu efter just de här egenskaperna för ytterbackarna.
        </p>
      </In>
    </div>
  );
}

function AssessScene() {
  const ratings: [string, number][] = [
    ["Snabbhet", 8],
    ["Uthållighet", 7],
    ["Inlägg", 5],
    ["Positionsspel", 6],
  ];
  return (
    <div className="mx-auto flex h-full max-w-sm flex-col gap-3">
      <In delay={0} className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tile text-sm font-semibold text-primary-ink">
          EB
        </span>
        <span>
          <span className="block font-semibold">Elias Berg</span>
          <span className="block text-xs text-muted">Ytterback · 2008</span>
        </span>
      </In>
      <ul className="flex flex-col gap-2.5">
        {ratings.map(([name, value], i) => (
          <In key={name} delay={300 + i * 200}>
            <li className="flex items-center gap-3 text-sm">
              <span className="w-24 shrink-0">{name}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-border">
                <span
                  className="demo-grow block h-full rounded-full"
                  style={{
                    width: `${value * 10}%`,
                    background: scaleColor((value - 1) / 9),
                    animationDelay: `${900 + i * 550}ms`,
                  }}
                />
              </span>
              <span className="demo-pop num w-5 text-right" style={{ animationDelay: `${1300 + i * 550}ms` }}>
                {value}
              </span>
            </li>
          </In>
        ))}
      </ul>
      <In delay={3400} className="mt-auto">
        <span className="demo-press flex min-h-10 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-on-primary">
          <span className="demo-send">Skicka bedömning</span>
          <span className="demo-sent">✓ Skickad</span>
        </span>
      </In>
    </div>
  );
}

const LINEUP: [PositionCode, number][] = [
  ["MV", 7],
  ["VB", 5],
  ["VMB", 7],
  ["HMB", 6],
  ["HB", 8],
  ["VM", 6],
  ["CM", 8],
  ["HM", 7],
  ["OM", 6],
  ["VY", 4],
  ["A", 7],
];

function TeamScene() {
  return (
    <div className="flex h-full flex-col gap-3 sm:flex-row">
      <In delay={0} className="min-w-0 flex-[3]">
        <Pitch label="" orientation="horizontal" className="w-full">
          {LINEUP.map(([code, value], i) => (
            <span
              key={code}
              className="demo-pop absolute flex h-7 w-7 items-center justify-center rounded-full text-[0.625rem] font-semibold text-on-scale shadow"
              style={{
                ...pitchSpotStyle(code, "horizontal"),
                background: scaleColor((value - 1) / 9),
                animationDelay: `${300 + i * 160}ms`,
              }}
            >
              {code}
            </span>
          ))}
        </Pitch>
      </In>
      <div className="flex flex-[2] gap-3 sm:flex-col">
        <In delay={2200} className="flex-1 sm:flex-none">
          <Panel title="Lagets snitt">
            <span className="num text-2xl">6,5</span>
          </Panel>
        </In>
        <In delay={2700} className="flex-1 sm:flex-none">
          <Panel title="Saknar alternativ">
            <span className="text-sm">Vänsterytter</span>
          </Panel>
        </In>
      </div>
    </div>
  );
}

function HomeScene() {
  const attendance = [0.82, 0.9, 0.74, 0.86, 0.8, 0.68, 0.92, 0.84];
  return (
    <div className="grid h-full grid-cols-2 gap-3">
      <In delay={0}>
        <Panel title="Truppen" className="h-full">
          <div className="flex justify-center">
            <ArcMeter share={53 / 68} value="53/68" label="inskickade" size={128} />
          </div>
        </Panel>
      </In>
      <div className="flex flex-col gap-3">
        <In delay={350}>
          <Panel title="Lagets snitt (1–10)">
            <span className="num text-2xl">6,3</span>
          </Panel>
        </In>
        <In delay={700} className="flex-1">
          <Panel title="Träningsnärvaro" className="h-full">
            <span className="flex h-12 items-end gap-1">
              {attendance.map((a, i) => (
                <span
                  key={i}
                  className="demo-rise block flex-1 rounded-sm"
                  style={{
                    height: `${a * 100}%`,
                    background: scaleColor((a - 0.5) / 0.5),
                    animationDelay: `${1000 + i * 120}ms`,
                  }}
                />
              ))}
            </span>
          </Panel>
        </In>
      </div>
    </div>
  );
}
