"use client";

import { useEffect } from "react";

// The start page's opening (TJ, 2026-12-23): only the R, large in the middle
// of the background; then it glides to its place as the first letter of the
// wordmark while "egia" is uncovered, and the heading, the top bar and the
// rest of the page fade in. About two seconds, once per visit.
//
// INTRO_SCRIPT runs in the page's HTML before anything is painted and turns
// the opening on (html[data-intro]); CSS in globals.css hides what comes in
// later. Without scripts, with reduced motion, when the page is opened at an
// anchor or on a later visit in the same tab, it never turns on and the page
// shows as usual. A timer turns it off again whatever happens.

const SEEN = "intro-seen";

export const INTRO_SCRIPT = `(function(){try{var d=document.documentElement;if(sessionStorage.getItem("${SEEN}")||location.hash||!d.animate||matchMedia("(prefers-reduced-motion: reduce)").matches)return;d.dataset.intro="1";setTimeout(function(){delete d.dataset.intro},4000)}catch(e){}})();`;

/** Where the R sits in the wordmark: its width and centre, as shares of the width (viewBox 754.2 wide, R 238.5). */
const R_WIDTH = 238.5 / 754.2;
const R_CENTRE = R_WIDTH / 2;

export function LandingIntro() {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.intro !== "1") return;
    sessionStorage.setItem(SEEN, "1");
    const mark = document.querySelector<HTMLElement>(".intro-mark");
    if (!mark) {
      delete root.dataset.intro;
      return;
    }

    // Move the wordmark so that its R sits in the middle of the window, larger.
    const box = mark.getBoundingClientRect();
    const dx = window.innerWidth / 2 - (box.left + box.width * R_CENTRE);
    const dy = window.innerHeight / 2 - (box.top + box.height / 2);
    const scale = Math.min(
      1.6,
      (window.innerWidth * 0.45) / (box.width * R_WIDTH),
    );
    const centred = `translate(${dx}px, ${dy}px) scale(${scale})`;
    mark.style.transformOrigin = `${R_CENTRE * 100}% 50%`;

    mark.classList.add("intro-running");
    const appear = mark.animate(
      [
        { opacity: 0, transform: `${centred} scale(0.92)`, "--egia": 0 },
        { opacity: 1, transform: centred, "--egia": 0 },
      ] as Keyframe[],
      { duration: 500, easing: "ease-out", fill: "forwards" },
    );
    const glide = mark.animate(
      [
        { opacity: 1, transform: centred, "--egia": 0, offset: 0 },
        { "--egia": 0, offset: 0.35 },
        { opacity: 1, transform: "none", "--egia": 1, offset: 1 },
      ] as Keyframe[],
      {
        duration: 900,
        delay: 650,
        easing: "cubic-bezier(0.65, 0, 0.35, 1)",
        fill: "forwards",
      },
    );
    // The rest fades in (CSS transition) as the R reaches its place.
    const rest = window.setTimeout(() => delete root.dataset.intro, 1250);
    glide.finished
      .then(() => {
        appear.cancel();
        glide.cancel();
        mark.classList.remove("intro-running");
        mark.style.transformOrigin = "";
      })
      .catch(() => {});
    return () => {
      window.clearTimeout(rest);
      appear.cancel();
      glide.cancel();
      mark.classList.remove("intro-running");
      delete root.dataset.intro;
    };
  }, []);
  return null;
}
