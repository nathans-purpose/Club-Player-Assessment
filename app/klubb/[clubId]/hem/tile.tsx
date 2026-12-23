"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

// One card on Hem. On a computer or tablet it shows everything at once. On a
// phone it starts as a small tile with one key number, so all of Hem fits one
// screen; pressing the tile opens the details in a sheet from the bottom.

export function HomeTile({
  title,
  shortTitle,
  icon,
  href,
  linkLabel,
  compact,
  labels,
  bare = false,
  children,
}: {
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
    <section
      data-testid="home-tile"
      className={`card card-glow relative flex min-w-0 flex-col gap-2 p-3 ${bare ? "sm:p-2" : "sm:gap-3 sm:p-4"}`}
    >
      <div className={`relative flex flex-col gap-1.5 max-sm:flex-1 sm:gap-0 ${bare ? "sm:static" : ""}`}>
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
          {bare ? (
            <Link
              href={href}
              aria-label={`${title}: ${linkLabel}`}
              title={linkLabel}
              className="glass hidden size-11 items-center justify-center rounded-full text-base font-semibold text-primary-ink shadow-md hover:scale-105 focus-visible:outline-2 focus-visible:outline-primary-ink sm:inline-flex"
            >
              <span aria-hidden="true">↗</span>
            </Link>
          ) : (
            <Link
              href={href}
              className="-my-2 hidden min-h-11 items-center gap-1 rounded-full px-2 text-[13px] font-medium text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink sm:inline-flex"
            >
              {linkLabel}
              <span aria-hidden="true">↗</span>
            </Link>
          )}
          <span className="text-muted sm:hidden" aria-hidden="true">
            ›
          </span>
        </div>
        {/* At the bottom of the tile, which grows with the phone's screen. */}
        <div className="my-auto pt-2 sm:hidden">{compact}</div>
        {/* On a phone the whole tile is one button that opens the details. */}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`${title}: ${labels.more}`}
          onClick={() => setOpen(true)}
          className="absolute -inset-1 min-h-11 rounded-xl focus-visible:outline-2 focus-visible:outline-primary-ink sm:hidden"
        />
      </div>
      <div className="hidden flex-1 flex-col gap-3 sm:flex">{!open && children}</div>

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

/** A collapsible list of to-dos on a phone; always open on bigger screens. */
export function TodoStrip({ summary, children }: { summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="card flex min-h-11 items-center gap-2.5 rounded-2xl px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-primary-ink sm:hidden"
      >
        <span className="size-2 shrink-0 rounded-full bg-danger shadow-[0_0_0_4px_color-mix(in_srgb,var(--danger)_18%,transparent)]" aria-hidden="true" />
        <span className="flex-1 font-medium">{summary}</span>
        <svg viewBox="0 0 24 24" className={`size-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div id={listId} className={`${open ? "block" : "hidden"} sm:block`}>
        {children}
      </div>
    </div>
  );
}
