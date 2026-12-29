"use client";

import { useRef } from "react";
import { DeviceMockup } from "./device-mockup";
import { SlideArrow, useRotation } from "./rotation";
import { Shot } from "./shot";

// The start page's phone, right under the computer (TJ, 2026-12-29): what
// the people out in the field see in their hand. The coach's view of who can
// play, the training plan at the pitch, the live report from the stands and
// a scout's player report. Real screenshots of the demo club with made-up
// players; they roll like the computer's and step with the same faint arrows.

const VIEWS = [
  {
    name: "telefon-hem-tranare",
    alt: "Tränarens telefon: vilka som är spelbara, osäkra och borta, och när de är tillbaka.",
  },
  {
    name: "telefon-traningsplan",
    alt: "Träningsplanen vid planen: övningen på planen, tiden och nästa övning.",
  },
  {
    name: "telefon-live",
    alt: "Livrapport från läktaren: matchklockan och knappar för hur motståndaren spelar.",
  },
  {
    name: "telefon-live-oversikt",
    alt: "Livrapportens översikt: det som noterats mest och allt med matchminut.",
  },
  {
    name: "telefon-scoutrapport",
    alt: "Scoutrapport om en spelare: betyg på det som är viktigt för positionen.",
  },
];

export function PhoneShowcase() {
  const box = useRef<HTMLDivElement>(null);
  const { index, go, restProps, swipeProps } = useRotation(VIEWS.length, box);

  return (
    <div ref={box} className="relative mx-auto w-full max-w-[22rem] sm:max-w-[26rem]" {...restProps}>
      <div
        role="group"
        aria-roledescription="bildspel"
        aria-label="Regia i telefonen"
        className="mx-auto w-[15.5rem] sm:w-[18rem]"
        {...swipeProps}
      >
        <DeviceMockup device="iphone">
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
                width={780}
                height={1688}
                sizes="18rem"
                className="h-full w-full object-cover object-top"
              />
            </div>
          ))}
        </DeviceMockup>
      </div>
      <SlideArrow dir="left" onClick={() => go(index - 1)} className="left-0" />
      <SlideArrow dir="right" onClick={() => go(index + 1)} className="right-0" />
    </div>
  );
}
