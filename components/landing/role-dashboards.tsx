"use client";

import { useRef } from "react";
import { DeviceMockup } from "./device-mockup";
import { useRotation } from "./rotation";
import { Shot } from "./shot";

// The start page's part right under the logo (TJ, 2026-12-31): a bold line on
// the left where only the role changes, and a computer and a phone side by
// side that switch to that role's Hem at the same moment. The titles are the
// ones used in football, also where the app's own role has another name
// (the coach's Hem serves the goalkeeping coach too, the recruitment team's
// both the head scout and the analyst). Two titles with the same picture
// never follow each other. Real screenshots of a demo club with made-up names.

/**
 * The line(s) above the changing role. The wording is still open (TJ,
 * 2026-12-31), so it lives here alone: any number of lines, and a role may
 * carry a short line of its own that changes with it (see ROLES).
 */
export const ROLE_HEADLINE: readonly string[] = ["En dashboard för"];

type HomeView = { shot: string; alt: string };

/** One Hem per role in the app; the pictures are public/startsida/roll-<key>*.webp. */
const HOMES = {
  coach: {
    shot: "roll-tranare",
    alt: "Tränarens Hem: vilka som kan spela, nästa motståndare och laget inför matchen.",
  },
  sporting: {
    shot: "roll-sportchef",
    alt: "Sportchefens Hem: rapporter, truppen, scouting och tabellen.",
  },
  board: {
    shot: "roll-styrelse",
    alt: "Styrelsens Hem: möten, beslut, årshjul och ekonomin mot budget.",
  },
  scouting: {
    shot: "roll-scout",
    alt: "Rekryteringens Hem: uppdrag, prioriteringar och spelare vi följer.",
  },
  finance: {
    shot: "roll-ekonom",
    alt: "Ekonomens Hem: kassan, det som ska bokföras, budget mot utfall och sponsorer.",
  },
  medical: {
    shot: "roll-medicin",
    alt: "Medicinska Hem: truppens tillgänglighet, vilka som väntas tillbaka och belastningen.",
  },
  marketing: {
    shot: "roll-marknad",
    alt: "Marknadens Hem: veckans inlägg, kommentarer, statistik och sponsorer.",
  },
} satisfies Record<string, HomeView>;

type HomeKey = keyof typeof HOMES;

/** The order they roll in; neighbours never share a picture. */
export const ROLES: { title: string; home: HomeKey; line?: string }[] = [
  { title: "tränare", home: "coach" },
  { title: "sportchefer", home: "sporting" },
  { title: "ordförande", home: "board" },
  { title: "scouter", home: "scouting" },
  { title: "ekonomer", home: "finance" },
  { title: "målvaktstränare", home: "coach" },
  { title: "tekniska direktörer", home: "sporting" },
  { title: "fysioterapeuter", home: "medical" },
  { title: "marknadschefer", home: "marketing" },
  { title: "analytiker", home: "scouting" },
];

const HOME_KEYS = Object.keys(HOMES) as HomeKey[];

/** A role word stays a little shorter than the earlier showcases' pictures. */
const ROLE_MS = 4200;

export function RoleDashboards() {
  const box = useRef<HTMLDivElement>(null);
  const { index, restProps, swipeProps, go } = useRotation(ROLES.length, box, ROLE_MS);
  const role = ROLES[index];

  return (
    <div
      ref={box}
      className="grid items-center gap-10 lg:-mx-10 lg:grid-cols-[auto_1fr] lg:gap-12 xl:-mx-20"
      {...restProps}
    >
      <h2 className="role-headline text-center text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl lg:text-left lg:text-[3.4rem] xl:text-[3.75rem]">
        {ROLE_HEADLINE.map((line) => (
          <span key={line} className="block lg:whitespace-nowrap">
            {line}
          </span>
        ))}
        {/* Every title sits in the same place; only the active one shows.
            Screen readers hear the line once, with the first title. */}
        <span className="role-word-box relative block" aria-hidden="true">
          {ROLES.map((r, i) => (
            <span
              key={r.title}
              className="role-word text-primary-ink"
              data-active={i === index ? "" : undefined}
            >
              {r.title}
            </span>
          ))}
        </span>
        <span className="sr-only">{ROLES[0].title}</span>
        {ROLES.some((r) => r.line) && (
          <span
            className="role-word-box relative mt-4 block text-lg font-normal tracking-normal text-muted sm:text-xl"
            aria-hidden="true"
          >
            {ROLES.map((r, i) => (
              <span key={r.title} className="role-word" data-active={i === index ? "" : undefined}>
                {r.line ?? ""}
              </span>
            ))}
          </span>
        )}
      </h2>

      <div
        className="role-devices relative mx-auto w-full max-w-3xl pr-[14%] lg:max-w-none lg:pr-[15%]"
        role="group"
        aria-roledescription="bildspel"
        aria-label={`Hem för ${role.title}`}
        {...swipeProps}
        onClick={() => go(index + 1)}
      >
        <DeviceMockup device="macbook">
          {HOME_KEYS.map((key, i) => (
            <div
              key={key}
              className="showcase-view absolute inset-0"
              data-active={key === role.home ? "" : undefined}
              aria-hidden={key === role.home ? undefined : true}
            >
              <Shot
                name={HOMES[key].shot}
                alt={HOMES[key].alt}
                width={1920}
                height={1200}
                sizes="(min-width: 1024px) 44rem, 90vw"
                eager={i === 0}
                className="h-full w-full object-cover object-left-top"
              />
            </div>
          ))}
        </DeviceMockup>
        {/* The phone stands beside the computer, a little in front of it. */}
        <div className="absolute right-0 bottom-0 w-[24%]">
          <DeviceMockup device="iphone">
            {HOME_KEYS.map((key, i) => (
              <div
                key={key}
                className="showcase-view absolute inset-0"
                data-active={key === role.home ? "" : undefined}
                aria-hidden="true"
              >
                <Shot
                  name={`${HOMES[key].shot}-mobil`}
                  alt=""
                  width={780}
                  height={1688}
                  sizes="(min-width: 1024px) 11rem, 24vw"
                  eager={i === 0}
                  className="h-full w-full object-cover object-top"
                />
              </div>
            ))}
          </DeviceMockup>
        </div>
      </div>
    </div>
  );
}
