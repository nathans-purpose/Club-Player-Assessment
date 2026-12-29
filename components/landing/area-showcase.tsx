"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DeviceMockup } from "./device-mockup";
import { Shot } from "./shot";

// The start page's show of the app, in two parts (TJ, 2026-12-29):
// Planen is the sporting side (head coach, sporting director, training,
// tactics) and Kontoret everything behind it (board, finance, marketing).
// Each part is a few real screenshots of the demo club with made-up players
// that roll by themselves; when Planen's last picture has shown, Kontoret
// follows, and so on round. The two names are the only buttons. Besides
// them, a very faint arrow on each side of the computer steps back and
// forth (a swipe does the same on a phone). The show rests while the pointer
// or the keyboard is on it, and with reduced motion it does not roll at all.
// A new picture fades in over the old one, so nothing flashes.

type View = { name: string; alt: string };

const AREAS: { id: string; label: string; views: View[] }[] = [
  {
    id: "planen",
    label: "Planen",
    views: [
      {
        name: "plan-hem-tranare",
        alt: "Huvudtränarens Hem: vilka som är borta, nästa motståndare och laget inför matchen.",
      },
      {
        name: "plan-traning",
        alt: "Träning: vilka som kan träna, närvaron och nästa träningspass.",
      },
      {
        name: "plan-traningsplan",
        alt: "Träningsplan: passets övningar på planen, steg för steg.",
      },
      {
        name: "plan-taktik",
        alt: "Taktik: uppställningen på planen och spelarnas roller i en tabell.",
      },
      {
        name: "plan-hem-sportchef",
        alt: "Sportchefens Hem: truppen, scouting och data om laget på en skärm.",
      },
    ],
  },
  {
    id: "kontoret",
    label: "Kontoret",
    views: [
      {
        name: "kontor-hem-styrelse",
        alt: "Styrelsens Hem: möten, beslut, årshjul och ekonomin mot budget.",
      },
      {
        name: "kontor-ekonomi",
        alt: "Ekonomi: intäkter och kostnader mot budget, med prognos för året.",
      },
      {
        name: "kontor-moten",
        alt: "Möten: dagordning, beslut med ansvarig och protokoll som skrivs under mötet.",
      },
      {
        name: "kontor-hem-marknad",
        alt: "Marknadsansvarigs Hem: sponsorer, inlägg och kommande aktiviteter.",
      },
    ],
  },
];

/** Every picture in order: Planen's first, then Kontoret's. */
const ALL = AREAS.flatMap((area, a) => area.views.map((view) => ({ ...view, area: a })));
const FIRST = AREAS.map((_, a) => ALL.findIndex((v) => v.area === a));

const VIEW_MS = 6000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-7 w-7 sm:h-9 sm:w-9"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

export function AreaShowcase() {
  const [index, setIndex] = useState(0);
  // Bumped on every change, so the timer starts over after an arrow press.
  const [run, setRun] = useState(0);
  const [seen, setSeen] = useState(false);
  const [resting, setResting] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const area = ALL[index].area;

  // It starts when it scrolls into view, so Planen's first picture comes first.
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

  const running = seen && !resting && !reducedMotion;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % ALL.length), VIEW_MS);
    return () => window.clearTimeout(timer);
  }, [running, index, run]);

  const go = (i: number) => {
    setIndex((i + ALL.length) % ALL.length);
    setRun((r) => r + 1);
  };

  return (
    <div ref={box} className="flex flex-col items-center gap-6">
      <div
        role="tablist"
        aria-label="Visa en del av Regia"
        className="glass glass-tabs inline-flex gap-1 rounded-full p-1"
      >
        {AREAS.map((a, i) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`area-tab-${a.id}`}
            aria-selected={i === area}
            aria-controls="area-panel"
            onClick={() => go(FIRST[i])}
            className={`min-h-11 rounded-full px-6 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-primary-ink sm:text-base ${
              i === area
                ? "font-semibold text-foreground"
                : "text-muted hover:text-foreground"
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>

      <div
        className="relative w-full max-w-4xl"
        onPointerEnter={(e) => e.pointerType === "mouse" && setResting(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setResting(false)}
        onFocus={() => setResting(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setResting(false);
        }}
      >
        <div
          id="area-panel"
          role="tabpanel"
          aria-labelledby={`area-tab-${AREAS[area].id}`}
          aria-roledescription="bildspel"
          onTouchStart={(e) => {
            touch.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            if (start === null) return;
            const dx = e.changedTouches[0].clientX - start;
            if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
          }}
        >
          <DeviceMockup device="macbook">
            {ALL.map((v, i) => (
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

        {/* The faint arrows: beside the computer where there is room,
            over its edges on a phone. */}
        <button
          type="button"
          onClick={() => go(index - 1)}
          aria-label="Föregående bild"
          className="area-arrow absolute top-[45%] left-0 flex h-14 w-11 -translate-y-1/2 items-center justify-center lg:-left-16"
        >
          <Chevron dir="left" />
        </button>
        <button
          type="button"
          onClick={() => go(index + 1)}
          aria-label="Nästa bild"
          className="area-arrow absolute top-[45%] right-0 flex h-14 w-11 -translate-y-1/2 items-center justify-center lg:-right-16"
        >
          <Chevron dir="right" />
        </button>
      </div>
    </div>
  );
}
