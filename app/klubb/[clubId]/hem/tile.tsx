"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";

// One card on Hem. On a computer or tablet it shows everything at once. On a
// phone it starts as a small tile with one key number, so all of Hem fits one
// screen; pressing the tile opens the details in a sheet from the bottom.
// Hem can instead show a card whole on a phone too (`.home-full` on its
// place, TJ 2026-12-30): then the details show in the card and a link in its
// heading opens the page (globals.css).
//
// On a computer a press anywhere on the tile opens its page (TJ, 2026-12-27),
// so there is no arrow link in the corner. Buttons and links inside the tile
// (a bar, a dot, a row) still do their own thing. Keyboard and screen readers
// reach the page through a hidden link; the tile shows a ring when it has focus.

/** Parts of a tile that do something of their own when pressed. */
const OWN_ACTION = "a, button, input, select, textarea, label, summary, dialog, [role='button'], [role='link'], [role='menuitem']";

export function HomeTile({
  title,
  shortTitle,
  icon,
  href,
  linkLabel,
  compact,
  labels,
  bare = false,
  whole = true,
  children,
}: {
  /** false keeps the arrow link in the corner and the tile itself does nothing (Tillgänglighet, which has its own buttons). */
  whole?: boolean;
  /** On a computer only a small arrow in the corner shows, and the content fills the whole tile (Planen). */
  bare?: boolean;
  title: string;
  /** A shorter name for the small tile on a phone, when the title doesn't fit. */
  shortTitle?: string;
  icon: ReactNode;
  href: string;
  linkLabel: string;
  /** What the closed tile shows on a phone: a number and a word or two. */
  compact: ReactNode;
  /** Texts for the phone: "visa mer" and "Stäng". */
  labels: { more: string; close: string };
  children: ReactNode;
}) {
  // Only a phone can open the sheet; the button is hidden on bigger screens.
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const sheetTitleId = useId();
  const router = useRouter();
  const tile = useRef<HTMLElement>(null);

  // A new place for the tile's light spot on every visit, so Hem doesn't
  // light the same corner of every tile. Set after the first paint (the
  // server can't pick at random without a mismatch); the glow then fades in.
  useEffect(() => {
    const el = tile.current;
    if (!el) return;
    for (const [name, value] of Object.entries(randomGlow(Math.random))) el.style.setProperty(name, value);
    const frame = requestAnimationFrame(() => el.setAttribute("data-glow", ""));
    return () => cancelAnimationFrame(frame);
  }, []);

  function openPage(e: MouseEvent<HTMLElement>) {
    if (!whole || e.defaultPrevented || e.button !== 0) return;
    // On a phone the tile opens its sheet instead.
    if (!window.matchMedia("(min-width: 40rem)").matches) return;
    const target = e.target as Element;
    if (target.closest(OWN_ACTION)) return;
    // Selecting text is not a press.
    if (window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank", "noopener");
    else router.push(href);
  }

  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  // A modal sheet left open would make the next page unusable: Next keeps a
  // page it leaves in the document, hidden, and runs this cleanup when it does.
  useEffect(
    () => () => {
      sheet.current?.close();
    },
    [],
  );

  return (
    // The hidden link below is the keyboard's way in; a mouse press anywhere opens the same page.
    <section
      data-testid="home-tile"
      data-whole={whole || undefined}
      onClick={openPage}
      ref={tile}
      className={`card card-glow-random relative flex min-w-0 flex-col gap-2 p-3 ${bare ? "sm:p-2" : "sm:gap-3 sm:p-4"} ${
        whole
          ? "[transition:box-shadow_200ms,transform_200ms,--glow-on_700ms_ease-out] sm:cursor-pointer sm:hover:-translate-y-px sm:hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          : "[transition:--glow-on_700ms_ease-out] motion-reduce:transition-none"
      }`}
    >
      {whole && (
        // The keyboard's and screen reader's way to the page: it covers the
        // whole tile (so its ring is the tile's) but lets presses through to
        // the parts below; a press on the tile itself is handled above.
        <Link
          href={href}
          data-tile-link
          className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink max-sm:hidden"
        >
          <span className="sr-only">{`${title}: ${linkLabel}`}</span>
        </Link>
      )}
      <div data-tile-head className={`relative flex flex-col gap-1.5 max-sm:flex-1 sm:gap-0 ${bare ? "sm:static" : ""}`}>
        <div className={`flex items-center justify-between gap-2 sm:gap-3 ${bare ? "sm:absolute sm:top-3 sm:right-3 sm:z-10" : ""}`}>
          <div className={`flex min-w-0 items-center gap-1.5 sm:gap-2.5 ${bare ? "sm:sr-only" : ""}`}>
            <span className="icon-tile size-5 sm:size-6 [&_svg]:size-4 sm:[&_svg]:size-5" aria-hidden="true">
              {icon}
            </span>
            <h2 className="truncate text-[13px] font-medium sm:text-sm">
              {shortTitle ? (
                <>
                  <span className="sm:hidden" aria-hidden="true">
                    {shortTitle}
                  </span>
                  <span className="max-sm:sr-only">{title}</span>
                </>
              ) : (
                title
              )}
            </h2>
          </div>
          {whole ? null : bare ? null /* The whole tile is the picture: its parts open on a press. */ : (
            <Link
              href={href}
              className="-my-2 hidden min-h-11 items-center gap-1 rounded-full px-2 text-[13px] font-medium text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink sm:inline-flex"
            >
              {linkLabel}
              <span aria-hidden="true">↗</span>
            </Link>
          )}
          <span data-tile-chevron className="text-muted sm:hidden" aria-hidden="true">
            ›
          </span>
          {/* A whole card on a phone (TJ, 2026-12-30) has no sheet: this link opens its page. */}
          <Link
            href={href}
            data-tile-phone-link
            className="-my-2 -mr-1 hidden min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-[13px] font-medium text-primary-ink focus-visible:outline-2 focus-visible:outline-primary-ink"
          >
            {linkLabel}
            <span aria-hidden="true">›</span>
          </Link>
        </div>
        {/* At the bottom of the tile, which grows with the phone's screen. */}
        <div data-tile-compact className="my-auto pt-2 sm:hidden">{compact}</div>
        {/* On a phone the whole tile is one button that opens the details. */}
        <button
          type="button"
          aria-haspopup="dialog"
          data-tile-sheet-button
          aria-label={`${title}: ${labels.more}`}
          onClick={() => setOpen(true)}
          className="absolute -inset-1 min-h-11 rounded-xl focus-visible:outline-2 focus-visible:outline-primary-ink sm:hidden"
        />
      </div>
      <div className="home-tile-body hidden flex-1 flex-col gap-3 sm:flex">{!open && children}</div>

      {/* The details on a phone: a sheet from the bottom of the screen. */}
      <dialog
        ref={sheet}
        aria-labelledby={sheetTitleId}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          // A press on the dimmed background closes the sheet.
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="mx-0 mt-auto mb-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-t border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/45 sm:hidden"
      >
        {open && (
          <div className="flex flex-col gap-3 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <span className="mx-auto h-1 w-10 rounded-full bg-border" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="icon-tile size-6 [&_svg]:size-5" aria-hidden="true">
                  {icon}
                </span>
                <p id={sheetTitleId} className="truncate font-semibold">
                  {title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={labels.close}
                className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            {children}
            <Link
              href={href}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            >
              {linkLabel}
              <span aria-hidden="true">&nbsp;›</span>
            </Link>
          </div>
        )}
      </dialog>
    </section>
  );
}

/** The closed tile's content: a big number with a short label, and an optional small picture under it. */
export function TileValue({ value, label, children }: { value: ReactNode; label: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-w-0 items-baseline gap-1.5">
        <span className="num text-2xl leading-none">{value}</span>
        <span className="truncate text-xs text-muted">{label}</span>
      </div>
      {children}
    </div>
  );
}

/**
 * Where a tile's glow goes: the main spot somewhere along the tile's edge (any
 * side, corners included), a softer second one on roughly the opposite side,
 * and which of the club's two colours leads. Spots sit on the edge so the
 * glow fades out before the middle, where the numbers are.
 */
export function randomGlow(random: () => number): Record<string, string> {
  const between = (min: number, max: number) => min + random() * (max - min);
  const pct = (n: number) => `${Math.round(n)}%`;
  // A point on the edge: pick a side, then a place along it.
  const side = Math.floor(random() * 4);
  const along = between(-5, 105);
  const out = between(-12, 2);
  const [x, y] =
    side === 0 ? [along, out] : side === 1 ? [100 - out, along] : side === 2 ? [along, 100 - out] : [out, along];
  // The second spot: across the tile, nudged a little so it isn't a mirror.
  const x2 = Math.min(110, Math.max(-10, 100 - x + between(-25, 25)));
  const y2 = Math.min(110, Math.max(-10, 100 - y + between(-25, 25)));
  const firstLeads = random() < 0.5;
  return {
    "--glow-x": pct(x),
    "--glow-y": pct(y),
    "--glow-w": `${between(11, 17).toFixed(1)}rem`,
    "--glow-h": `${between(6.5, 9.5).toFixed(1)}rem`,
    "--glow-x2": pct(x2),
    "--glow-y2": pct(y2),
    "--glow-w2": `${between(8, 12).toFixed(1)}rem`,
    "--glow-h2": `${between(5, 8).toFixed(1)}rem`,
    "--glow-k2": between(0.35, 0.7).toFixed(2),
    "--glow-c1": firstLeads ? "var(--glow-1)" : "var(--glow-2)",
    "--glow-c2": firstLeads ? "var(--glow-2)" : "var(--glow-1)",
  };
}
