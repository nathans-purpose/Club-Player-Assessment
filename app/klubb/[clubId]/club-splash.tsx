"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { MetalSymbol } from "@/components/metal-logo";

/** Remembered for the browser session, so the screen shows on the way in only, not on a reload. */
const SEEN = "regia-splash-seen";
/** The logo is seen for at least this long, so the screen doesn't flicker past. */
const MIN_MS = 900;
/** Never longer than this: a slow line still gets in, and the rest keeps loading behind Hem. */
const MAX_MS = 8000;
const FADE_MS = 450;

/**
 * The loading screen on the way into the club (TJ, 2026-12-30): the Regia
 * logo until Hem is in and the menu's tabs have been loaded in the background
 * (warm-pages.tsx), then it fades out onto Hem. Once per browser session, so
 * moving between tabs or reloading never shows it.
 */
export function ClubSplash({ label }: { label: string }) {
  const [state, setState] = useState<"on" | "fading" | "off">("on");

  // Already seen in this session: gone before the first paint.
  useLayoutEffect(() => {
    // sessionStorage exists only in the browser, so the server can't decide this.
    // Automated browsers (the end-to-end tests) go straight in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sessionStorage.getItem(SEEN) || navigator.webdriver) setState("off");
  }, []);

  useEffect(() => {
    if (state !== "on") return;
    const start = Date.now();
    let done = false;
    const hemIn = () => {
      const main = document.querySelector("main");
      return Boolean(main) && ![...document.querySelectorAll(".loading-note")].some((e) => (e as HTMLElement).offsetParent);
    };
    const pagesIn = () => Boolean((window as Window & { __regiaPagesReady?: boolean }).__regiaPagesReady);
    const finish = () => {
      if (done) return;
      done = true;
      sessionStorage.setItem(SEEN, "1");
      const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setState(quick ? "off" : "fading");
      if (!quick) setTimeout(() => setState("off"), FADE_MS);
    };
    const tick = setInterval(() => {
      const waited = Date.now() - start;
      if (waited >= MAX_MS || (waited >= MIN_MS && hemIn() && pagesIn())) finish();
    }, 100);
    return () => clearInterval(tick);
  }, [state]);

  if (state === "off") return null;
  return (
    <div
      role="status"
      aria-label={label}
      data-testid="club-splash"
      className={`club-splash fixed inset-0 z-[100] grid place-items-center bg-background ${state === "fading" ? "club-splash-out" : ""}`}
    >
      <MetalSymbol className="h-28 w-[7.35rem] sm:h-36 sm:w-[9.45rem]" scale={1} speed={0.8} />
      {/* On a reload the page arrives as HTML before React: hide the screen at once if it was seen. */}
      <script dangerouslySetInnerHTML={{ __html: `try{if(sessionStorage.getItem("${SEEN}")||navigator.webdriver)document.documentElement.classList.add("splash-seen")}catch(e){}` }} />
    </div>
  );
}
