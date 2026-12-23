"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

// A part of a card on Hem that opens a little more about itself: a bar, a
// position on the pitch, a training day. It lights up under the mouse (and
// with the keyboard), so it is clear it can be pressed. Pressing it opens a
// small window in the middle of a computer screen, or a sheet from the bottom
// on a phone, where there is no mouse to hover with.

export function Peek({
  label,
  title,
  detail,
  closeLabel,
  className = "",
  style,
  tip,
  children,
}: {
  /** What the button says to a screen reader, e.g. "Teknik 5,3: visa mer". */
  label: string;
  /** The heading of the window. */
  title: ReactNode;
  /** What the window shows. */
  detail: ReactNode;
  closeLabel: string;
  className?: string;
  style?: CSSProperties;
  /** A short label shown above it while the mouse is on it. */
  tip?: string;
  /** What the card shows: the bar or dot itself. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  // Next keeps a page it leaves in the document, hidden; a modal left open would block the next one.
  useEffect(
    () => () => {
      dialog.current?.close();
    },
    [],
  );

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(true)} className={`peek ${className}`} style={style} data-tip={tip}>
        {children}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          // A press beside the window closes it.
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-border bg-surface p-0 text-left text-foreground shadow-xl backdrop:bg-black/40 sm:m-auto sm:w-[24rem] sm:max-w-[calc(100vw-2rem)] sm:rounded-3xl"
      >
        {open && (
          <div className="flex flex-col gap-3 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
            <span className="mx-auto h-1 w-10 rounded-full bg-border sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-2">
              <div id={titleId} className="min-w-0 font-semibold">
                {title}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={closeLabel}
                className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            {detail}
          </div>
        )}
      </dialog>
    </>
  );
}
