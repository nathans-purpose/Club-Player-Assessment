"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
//
// The phone stands a little in front of the computer and to its right, with
// air between them. Resting the mouse on a device (or pressing it) glides the
// view in towards it like a camera: it grows to the middle of the screen
// while the phone, being nearer, swings past faster, and the text and the
// other device fade away. Arrows then step between the roles; Esc, the cross,
// a press beside the device or a scroll glide back out (TJ, 2026-12-31).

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

/** How long each role shows (TJ, 2026-12-31: a little faster than before). */
const ROLE_MS = 3000;
/** How long the mouse rests on a device before the view glides in. */
const HOVER_MS = 450;

type Focus = "laptop" | "phone";

export function RoleDashboards() {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const laptop = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [hovering, setHovering] = useState<Focus | null>(null);
  const { index, restProps, swipeProps, go } = useRotation(ROLES.length, box, ROLE_MS, focus !== null);
  const role = ROLES[index];

  // The camera: move and scale the whole stage so the chosen device lands in
  // the middle of the window, large. Measured untransformed, so a resize while
  // zoomed in measures again from the start.
  const aim = useCallback((target: Focus) => {
    const el = stage.current;
    const device = target === "laptop" ? laptop.current : phone.current;
    if (!el || !device) return;
    const prev = el.style.transform;
    el.style.transition = "none";
    el.style.transform = "";
    const s = el.getBoundingClientRect();
    const d = device.getBoundingClientRect();
    el.style.transform = prev;
    void el.offsetWidth;
    el.style.transition = "";
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale =
      target === "laptop"
        ? Math.min((vw * 0.9) / d.width, (vh * 0.8) / d.height)
        : Math.min((vh * 0.84) / d.height, (vw * 0.8) / d.width);
    const cx = d.left + d.width / 2 - s.left;
    const cy = d.top + d.height / 2 - s.top;
    const tx = vw / 2 - s.left - scale * cx;
    const ty = vh / 2 - s.top - scale * cy;
    el.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }, []);

  const enter = useCallback(
    (target: Focus) => {
      setHovering(null);
      setFocus(target);
      aim(target);
    },
    [aim],
  );

  const leave = useCallback(() => {
    setHovering(null);
    setFocus(null);
    if (stage.current) stage.current.style.transform = "";
  }, []);

  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave();
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    const onResize = () => aim(focus);
    // A scroll glides back out instead of leaving the zoomed view stuck.
    const onWheel = () => leave();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchmove", onWheel, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchmove", onWheel);
    };
  }, [focus, aim, leave, go, index]);

  // The mouse resting on a device glides the view in after a moment.
  useEffect(() => {
    if (!hovering || focus) return;
    const timer = window.setTimeout(() => enter(hovering), HOVER_MS);
    return () => window.clearTimeout(timer);
  }, [hovering, focus, enter]);

  /** Mouse rests on a device: glide in after a moment; a press goes at once. */
  const deviceProps = (target: Focus) => ({
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") setHovering(target);
    },
    onPointerLeave: () => setHovering(null),
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      if (focus !== target) enter(target);
    },
    role: "button" as const,
    tabIndex: 0,
    "aria-label": target === "laptop" ? `Visa datorn större: Hem för ${role.title}` : `Visa telefonen större: Hem för ${role.title}`,
    onKeyDown: (e: React.KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && focus !== target) {
        e.preventDefault();
        enter(target);
      }
    },
  });

  return (
    <div ref={box} className="role-scene relative" data-focus={focus ?? undefined} {...restProps}>
      {/* Everything else on the page fades while one device is zoomed in;
          a press on it glides back out. */}
      <div className="role-backdrop fixed inset-0 z-40 bg-background" aria-hidden="true" onClick={leave} />

      <div
        ref={stage}
        className="role-stage relative z-50 grid items-center gap-10 lg:-mx-12 lg:grid-cols-[auto_1fr] lg:gap-10 xl:-mx-28"
      >
        <h2 className="role-text text-center text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl lg:text-left lg:text-[2.9rem] xl:text-[3.25rem]">
          {ROLE_HEADLINE.map((line) => (
            <span key={line} className="block lg:whitespace-nowrap">
              {line}
            </span>
          ))}
          {/* Every title sits in the same place; only the active one shows.
              Screen readers hear the line once, with the first title. */}
          <span className="role-word-box relative block" aria-hidden="true">
            {ROLES.map((r, i) => (
              <span key={r.title} className="role-word text-primary-ink" data-active={i === index ? "" : undefined}>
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

        {/* The computer on the left; the phone to its right, a little lower,
            so it stands in front without covering any edge. */}
        <div
          className="role-devices relative mx-auto aspect-[1/0.56] w-full max-w-3xl lg:max-w-none"
          aria-roledescription="bildspel"
          aria-label={`Hem för ${role.title}`}
          {...swipeProps}
        >
          <div ref={laptop} className="role-laptop absolute top-0 left-0 w-[76%] cursor-zoom-in" {...deviceProps("laptop")}>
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
                    sizes="(min-width: 1024px) 90vw, 100vw"
                    eager={i === 0}
                    className="h-full w-full object-cover object-left-top"
                  />
                </div>
              ))}
            </DeviceMockup>
          </div>
          <div ref={phone} className="role-phone absolute right-0 bottom-0 w-[21.5%] cursor-zoom-in" {...deviceProps("phone")}>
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
                    height={1594}
                    sizes="(min-width: 1024px) 30vw, 60vw"
                    eager={i === 0}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              ))}
            </DeviceMockup>
          </div>
        </div>
      </div>

      {/* Zoomed in: step between the roles, see which one, or go back out. */}
      <div className="role-controls fixed inset-0 z-[60] pointer-events-none" aria-hidden={focus ? undefined : true}>
        <button
          type="button"
          onClick={leave}
          aria-label="Tillbaka"
          tabIndex={focus ? 0 : -1}
          className="role-control pointer-events-auto absolute top-5 right-5 flex h-11 w-11 items-center justify-center rounded-full glass"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        {(["left", "right"] as const).map((dir) => (
          <button
            key={dir}
            type="button"
            onClick={() => go(index + (dir === "left" ? -1 : 1))}
            aria-label={dir === "left" ? "Föregående roll" : "Nästa roll"}
            tabIndex={focus ? 0 : -1}
            className={`role-control pointer-events-auto absolute top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full glass ${dir === "left" ? "left-3 sm:left-5" : "right-3 sm:right-5"}`}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
            </svg>
          </button>
        ))}
        <p className="role-control absolute inset-x-0 bottom-5 text-center text-base font-semibold" aria-live="polite">
          {focus ? `${ROLE_HEADLINE.join(" ")} ${role.title}` : ""}
        </p>
      </div>
    </div>
  );
}
