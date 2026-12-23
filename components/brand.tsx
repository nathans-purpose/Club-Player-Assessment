// The Regia logo (TJ, 2026-12-23). The symbol alone is the main mark: it is
// drawn inline so that it follows the theme, black on light and white on dark
// (.brand-ink in globals.css). The wordmark "Regia", whose R is the symbol,
// is for official places such as the footer, the public top bar and the
// login page; it comes from public/brand/ as two files, one per theme. Lime
// green versions are kept in public/brand/ but not used yet. The symbol is
// redrawn as clean shapes from TJ's file; in the wordmark the letters "egia"
// are traced from TJ's wordmark and fitted to the symbol (TJ wanted the
// symbol unchanged and the letters adjusted to it).

import type { CSSProperties } from "react";

const SYMBOL_VIEWBOX = "2 1 238.5 228";
const SYMBOL_PATHS = [
  "M5 2 L39 36.8 L161.5 36.8 C171.5 36.8 180.9 43 180.9 52.4 C180.9 61.8 171.5 68.1 161.5 68.1 L3 68.1 L5.4 98.6 L118.5 98.6 L202.4 181.9 L239.5 173.6 L171.6 105.8 C197.5 100.2 219 82 219 55 C219 24.5 195.5 2 165.6 2 Z",
  "M63 112 L108.8 112 L182.6 186 L144.6 194.8 Z",
  "M4.1 112 L40 112 L69.4 142 L4.1 206.6 Z",
  "M80.1 153.5 L125 198.1 L7.8 228 Z",
];

/** The symbol alone. Decorative unless `label` is given. */
export function RegiaSymbol({ className = "h-7 w-auto", label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox={SYMBOL_VIEWBOX}
      className={`brand-ink ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {SYMBOL_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Wordmark proportions: "Regia" with the symbol as its R (viewBox 754.2 x 231.2). */
export const WORDMARK_RATIO = 754.2 / 231.2;

/** The wordmark "Regia", whose R is the symbol: black on light pages, white on dark. */
export function RegiaWordmark({ className = "h-7 w-auto", style }: { className?: string; style?: CSSProperties }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img src="/brand/regia-ordbild-svart.svg" alt="Regia" width={754} height={231} style={style} className={`brand-on-light ${className}`} />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img src="/brand/regia-ordbild-vit.svg" alt="" width={754} height={231} style={style} className={`brand-on-dark ${className}`} />
    </>
  );
}
