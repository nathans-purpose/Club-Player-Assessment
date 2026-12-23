// The Regia logo (TJ, 2026-12-23). The symbol alone is the main mark: it is
// drawn inline so that it follows the theme, black on light and white on dark
// (.brand-ink in globals.css). The symbol with the name, for official places
// such as the footer and the public top bar, comes from public/brand/ as two
// files, one per theme. A lime green version of both is kept in public/brand/
// but not used yet. The symbol is redrawn as clean shapes from TJ's file;
// the name is traced from it.

import type { CSSProperties } from "react";

const SYMBOL_VIEWBOX = "2 1 238.5 228";
const SYMBOL_PATHS = [
  "M5 2 L39 36.8 L161.5 36.8 C171.5 36.8 180.9 43 180.9 52.4 C180.9 61.8 171.5 68.1 161.5 68.1 L3 68.1 L5.4 98.6 L118.5 98.6 L202.4 181.9 L239.5 173.6 L171.6 105.8 C197.5 100.2 219 82 219 55 C219 24.5 195.5 2 165.6 2 Z",
  "M63 112 L108.8 112 L182.6 186 L144.6 194.8 Z",
  "M4.1 112 L40 112 L69.4 142 L4.1 206.6 Z",
  "M80.1 153.5 L125 198.1 L7.8 228 Z",
];

/** The symbol alone. Decorative unless `label` is given. */
export function RegiaSymbol({
  className = "h-7 w-auto",
  label,
}: {
  className?: string;
  label?: string;
}) {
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

/** The symbol with the name "Regia": black on light pages, white on dark. */
export function RegiaLogo({
  className = "h-7 w-auto",
}: {
  className?: string;
}) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img
        src="/brand/regia-logo-svart.svg"
        alt="Regia"
        width={623}
        height={228}
        className={`brand-on-light ${className}`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img
        src="/brand/regia-logo-vit.svg"
        alt="Regia"
        width={623}
        height={228}
        className={`brand-on-dark ${className}`}
      />
    </>
  );
}

/** The name "Regia" alone, as drawn in the logo: black on light pages, white on dark. */
export function RegiaName({
  className = "",
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img
        src="/brand/regia-namn-svart.svg"
        alt="Regia"
        width={367}
        height={149}
        style={style}
        className={`brand-on-light w-auto ${className}`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img
        src="/brand/regia-namn-vit.svg"
        alt=""
        width={367}
        height={149}
        style={style}
        className={`brand-on-dark w-auto ${className}`}
      />
    </>
  );
}

/** Wordmark proportions: "Regia" with the symbol as its R (viewBox 754.2 x 231.2). */
export const WORDMARK_RATIO = 754.2 / 231.2;

/** The wordmark "Regia", whose R is the symbol: black on light pages, white on dark. */
export function RegiaWordmark({
  className = "h-7 w-auto",
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img
        src="/brand/regia-ordbild-svart.svg"
        alt="Regia"
        width={754}
        height={231}
        style={style}
        className={`brand-on-light ${className}`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here */}
      <img
        src="/brand/regia-ordbild-vit.svg"
        alt=""
        width={754}
        height={231}
        style={style}
        className={`brand-on-dark ${className}`}
      />
    </>
  );
}
