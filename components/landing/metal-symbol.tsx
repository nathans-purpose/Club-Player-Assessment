"use client";

import { useSyncExternalStore } from "react";
import { RegiaSymbol } from "@/components/brand";
import MetallicPaint from "./metallic-paint/MetallicPaint";

/**
 * The Regia symbol in flowing metal, for the start page only (TJ's idea,
 * 2026-12-23). Chrome on dark pages; on light pages the same chrome with a
 * soft dark rim so it reads on white. It stands still with reduced motion
 * (handled inside MetallicPaint), and without WebGL 2 the plain symbol shows.
 */
// The page's light or dark theme, from <html data-theme>.
function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const isDark = () => document.documentElement.dataset.theme === "dark";

let webgl: boolean | undefined;
const hasWebgl = () => (webgl ??= !!document.createElement("canvas").getContext("webgl2"));
const never = () => () => {};

export function MetalSymbol({ className = "" }: { className?: string }) {
  const dark = useSyncExternalStore(subscribeTheme, isDark, () => false);
  // null on the server: nothing is drawn until the browser says what it can do.
  const support = useSyncExternalStore(never, hasWebgl, () => null);

  return (
    <div className={className} aria-hidden="true">
      {support === false && <RegiaSymbol className="h-full w-auto" />}
      {support && (
        <MetallicPaint
          imageSrc="/brand/regia-symbol-svart.svg"
          scale={0.92}
          lightMode={!dark}
          mouseTilt={0.4}
        />
      )}
    </div>
  );
}
