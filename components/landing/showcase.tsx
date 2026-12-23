"use client";

import { useState, useSyncExternalStore } from "react";
import { DeviceStage, Laptop } from "./devices";
import { Shot } from "./shot";

// The start page's rolling demo: real screenshots of the app with the demo
// club's made-up players, one after the other. The line under the active name
// fills while a picture shows, and the next one comes when it is full, so the
// timing lives in CSS. Pausing stops the line. With reduced motion it starts
// paused and the pictures switch without fading.

const VIEWS = [
  {
    name: "hem",
    label: "Hem",
    alt: "Hem: truppens snitt, inskickade bedömningar, matcher, träningsnärvaro och scouting på en skärm.",
  },
  {
    name: "taktik",
    label: "Taktik",
    alt: "Taktik: uppställning på planen till vänster och spelarnas roller i en tabell till höger.",
  },
  {
    name: "scouting",
    label: "Scouting",
    alt: "Scouting: spelare utanför truppen på en tavla, från upptäckt till aktuell för värvning.",
  },
  {
    name: "matcher",
    label: "Match",
    alt: "Match: säsongens matcher med motståndarens spelstil, alla utvärderade.",
  },
];

const VIEW_MS = 6500;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function Showcase() {
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  // Null until the visitor presses play or pause: then it follows reduced motion.
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const paused = userPaused ?? reducedMotion;

  const go = (i: number) => {
    setIndex(i);
    setRun((r) => r + 1);
  };

  return (
    <figure className="m-0 flex flex-col gap-3">
      <DeviceStage hero>
        <Laptop>
          <div className="relative aspect-[16/10]">
            {VIEWS.map((v, i) => (
              <div
                key={v.name}
                className="showcase-view absolute inset-0"
                data-active={i === index ? "" : undefined}
                aria-hidden={i === index ? undefined : true}
              >
                <Shot
                  name={v.name}
                  alt={v.alt}
                  width={1920}
                  height={1200}
                  sizes="(min-width: 1024px) 60vw, 100vw"
                  eager={i === 0}
                  className="h-full w-full object-cover object-left-top"
                />
              </div>
            ))}
          </div>
        </Laptop>
      </DeviceStage>
      <figcaption className="flex items-center gap-1">
        <div
          role="group"
          aria-label="Visa en del av appen"
          className="flex flex-1 flex-wrap gap-x-5 gap-y-1"
        >
          {VIEWS.map((v, i) => (
            <button
              key={v.name}
              type="button"
              onClick={() => go(i)}
              aria-current={i === index ? "true" : undefined}
              className={`relative min-h-11 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
                i === index
                  ? "font-semibold text-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {v.label}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-1.5 block h-0.5 overflow-hidden bg-transparent"
              >
                {i === index && (
                  <span
                    key={run}
                    className="demo-progress block h-full bg-primary"
                    style={{
                      animationDuration: `${VIEW_MS}ms`,
                      animationPlayState: paused ? "paused" : "running",
                    }}
                    onAnimationEnd={() => go((index + 1) % VIEWS.length)}
                  />
                )}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setUserPaused(!paused)}
          aria-label={paused ? "Spela bildspelet" : "Pausa bildspelet"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="currentColor"
            aria-hidden="true"
          >
            {paused ? (
              <path d="M8 5.5v13l10.5-6.5z" />
            ) : (
              <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
            )}
          </svg>
        </button>
      </figcaption>
    </figure>
  );
}
