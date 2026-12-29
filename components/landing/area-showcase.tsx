"use client";

import { useRef } from "react";
import { DeviceMockup } from "./device-mockup";
import { SlideArrow, useRotation } from "./rotation";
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

export function AreaShowcase() {
  const box = useRef<HTMLDivElement>(null);
  const { index, go, restProps, swipeProps } = useRotation(ALL.length, box);
  const area = ALL[index].area;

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
        {...restProps}
      >
        <div
          id="area-panel"
          role="tabpanel"
          aria-labelledby={`area-tab-${AREAS[area].id}`}
          aria-roledescription="bildspel"
          {...swipeProps}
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
        <SlideArrow dir="left" onClick={() => go(index - 1)} className="left-0 lg:-left-16" />
        <SlideArrow dir="right" onClick={() => go(index + 1)} className="right-0 lg:-right-16" />
      </div>
    </div>
  );
}
