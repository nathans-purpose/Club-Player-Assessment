"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import {
  RegiaName,
  RegiaSymbol,
  RegiaWordmark,
  WORDMARK_RATIO,
} from "@/components/brand";
import MetallicPaint from "@/components/metallic-paint/MetallicPaint";

// The page's light or dark theme, from <html data-theme>.
function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}
const isDark = () => document.documentElement.dataset.theme === "dark";

let webgl: boolean | undefined;
// A software renderer (SwiftShader, llvmpipe: no GPU) draws the shader on the
// processor and makes every page sluggish, so it gets the still symbol too.
function detectWebgl(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return false;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !/swiftshader|llvmpipe|software/i.test(renderer);
}
const hasWebgl = () => (webgl ??= detectWebgl());
const never = () => () => {};

/**
 * The Regia symbol in flowing metal, for the start page and the top bars (TJ's idea,
 * 2026-12-23). Chrome on dark pages; on light pages the same chrome with a
 * soft dark rim so it reads on white. It stands still with reduced motion
 * (handled inside MetallicPaint), and without WebGL 2 or a GPU the plain symbol shows.
 */
export function MetalSymbol({
  className = "",
  scale = 0.92,
  speed = 1,
  intro = true,
  style,
}: {
  className?: string;
  style?: CSSProperties;
  /** Size of the symbol inside its box (MetallicPaint's scale). */
  scale?: number;
  /** Flow speed; the small top-bar logo flows more slowly. */
  speed?: number;
  /** Pour the metal in when it first shows. */
  intro?: boolean;
}) {
  const dark = useSyncExternalStore(subscribeTheme, isDark, () => false);
  // null on the server: nothing is drawn until the browser says what it can do.
  const support = useSyncExternalStore(never, hasWebgl, () => null);

  return (
    <div className={className} style={style} aria-hidden="true">
      {support === false && <RegiaSymbol className="h-full w-full" />}
      {support && (
        <MetallicPaint
          imageSrc="/brand/regia-symbol-svart.svg"
          scale={scale}
          speed={speed}
          intro={intro}
          lightMode={!dark}
          mouseTilt={0.4}
        />
      )}
    </div>
  );
}

/**
 * The logo for the top bars: the symbol in metal with the name "Regia" beside
 * it, laid out as in TJ's logo file. `height` is the symbol's height in px.
 */
export function MetalLogo({
  height = 32,
  speed = 0.5,
  intro = false,
}: {
  height?: number;
  speed?: number;
  intro?: boolean;
}) {
  // In the logo file the symbol is 228 units high; the name is 147 high,
  // starts 32 units below the symbol's top and 20 units to its right.
  const nameHeight = (height * 147) / 228;
  return (
    <span
      className="inline-flex items-start"
      style={{ gap: (height * 20) / 228 }}
    >
      <MetalSymbol
        className="shrink-0"
        style={{ height, width: (height * 238.5) / 228 }}
        scale={1}
        speed={speed}
        intro={intro}
      />
      <RegiaName
        style={{ height: nameHeight, marginTop: (height * 32) / 228 }}
      />
    </span>
  );
}

/**
 * The wordmark "Regia" (the symbol as its R) in flowing metal, large and
 * centred on the start page (TJ, 2026-12-23). `height` is its height in px;
 * it shrinks to fit narrow screens. Same fallbacks as the symbol.
 */
export function MetalWordmark({
  height = 120,
  speed = 1,
  intro = true,
}: {
  height?: number;
  speed?: number;
  intro?: boolean;
}) {
  const dark = useSyncExternalStore(subscribeTheme, isDark, () => false);
  const support = useSyncExternalStore(never, hasWebgl, () => null);
  return (
    <span
      className="block max-w-[85%] shrink-0"
      style={{
        width: height * WORDMARK_RATIO,
        aspectRatio: `${WORDMARK_RATIO}`,
      }}
    >
      {support === false ? (
        <RegiaWordmark className="h-full w-full" />
      ) : (
        <span className="block h-full w-full" aria-hidden="true">
          {support && (
            <MetallicPaint
              imageSrc="/brand/regia-ordbild-svart.svg"
              scale={1}
              speed={speed}
              intro={intro}
              lightMode={!dark}
              mouseTilt={0.4}
            />
          )}
        </span>
      )}
      {support !== false && <span className="sr-only">Regia</span>}
    </span>
  );
}
