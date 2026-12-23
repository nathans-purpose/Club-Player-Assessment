"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DeviceMockup } from "./device-mockup";
import { Shot } from "./shot";

// The start page's rolling show of the app's parts (TJ, 2026-12-23): real
// screenshots of the demo club with made-up players, named as in the app's
// menu. The line under the active name fills while a picture shows and the
// next one comes when it is full, so the timing lives in CSS. It starts when
// it scrolls into view, so Hem comes first. Pressing a name jumps there; the
// button beside the names pauses. With reduced motion it starts paused. The
// new picture fades in over the old one, so nothing flashes.

const VIEWS = [
  {
    name: "hem",
    label: "Hem",
    alt: "Hem: truppens snitt, matcher, träningsnärvaro, scouting och klubben på en skärm.",
  },
  {
    name: "trupp",
    label: "Trupp",
    alt: "Trupp: spelarna med position, ålder, matcher och träningsnärvaro.",
  },
  {
    name: "datahub",
    label: "Datahub",
    alt: "Datahub: truppen på planen, lagets profil i ett diagram och fakta om truppen.",
  },
  {
    name: "taktik",
    label: "Taktik",
    alt: "Taktik: uppställning på planen och spelarnas roller i en tabell.",
  },
  {
    name: "scouting",
    label: "Scouting",
    alt: "Scouting: spelare utanför truppen på en tavla, från upptäckt till aktuell för värvning.",
  },
  {
    name: "fys",
    label: "Träning",
    alt: "Träning: vem som är spelbar, närvaro, matcher och fysiska värden per spelare.",
  },
  {
    name: "matcher",
    label: "Match",
    alt: "Match: säsongens matcher med motståndarens spelstil, alla utvärderade.",
  },
];

const VIEW_MS = 6000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function FeatureShowcase() {
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const [seen, setSeen] = useState(false);
  // Null until the visitor presses play or pause: then it follows reduced motion.
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const paused = userPaused ?? reducedMotion;
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);

  // Keep the active name in view in the swipeable row, without moving the page.
  useEffect(() => {
    const el = row.current;
    const tab = el?.querySelectorAll<HTMLElement>("[role=tab]")[index];
    if (!el || !tab || el.scrollWidth <= el.clientWidth) return;
    const left = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
    el.scrollTo({
      left: Math.max(0, left),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [index, reducedMotion]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const go = (i: number) => {
    setIndex(i);
    setRun((r) => r + 1);
  };
  const running = seen && !paused;

  return (
    <div ref={box} className="flex flex-col gap-6">
      <div className="flex items-center justify-center gap-2 py-1">
        {/* On a phone the names are one row that you swipe sideways; it
            fades at the right edge to show there is more (TJ, 2026-12-23). */}
        <div
          ref={row}
          role="tablist"
          aria-label="Visa en del av appen"
          className="glass glass-tabs feature-row flex min-w-0 gap-1 overflow-x-auto rounded-full p-1 sm:inline-flex sm:overflow-visible"
        >
          {VIEWS.map((v, i) => (
            <button
              key={v.name}
              type="button"
              role="tab"
              id={`feature-tab-${v.name}`}
              aria-selected={i === index}
              aria-controls="feature-panel"
              onClick={() => go(i)}
              className={`relative min-h-11 shrink-0 rounded-full px-4 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-primary-ink ${
                i === index
                  ? "font-semibold text-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {v.label}
              <span
                aria-hidden="true"
                className="absolute inset-x-4 bottom-1.5 block h-0.5 overflow-hidden"
              >
                {i === index && (
                  <span
                    key={run}
                    className="demo-progress block h-full bg-primary"
                    style={{
                      animationDuration: `${VIEW_MS}ms`,
                      animationPlayState: running ? "running" : "paused",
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
          className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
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
      </div>
      <div
        id="feature-panel"
        role="tabpanel"
        aria-labelledby={`feature-tab-${VIEWS[index].name}`}
        className="mx-auto w-full max-w-4xl"
      >
        <DeviceMockup device="macbook">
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
                sizes="(min-width: 1024px) 56rem, 100vw"
                eager={i === 0}
                className="h-full w-full object-cover object-left-top"
              />
            </div>
          ))}
        </DeviceMockup>
      </div>
    </div>
  );
}
