"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Snapshot } from "@/lib/messages/snapshot-model";

const takenFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * "Skicka som bild" (TJ, 2026-12-29): for a reader whose role can't open the
 * attachment, the card opens a read-only copy of just that thing, as it was
 * when it was sent. Plain text, no links.
 */
export function SnapshotOpener({ snapshot, sender, className, children }: { snapshot: Snapshot; sender: string; className: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} data-testid="message-snapshot">
        {children}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        aria-label={snapshot.title}
        className="m-auto w-[min(32rem,calc(100vw-1.5rem))] max-h-[85dvh] overflow-hidden rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-sm"
        data-testid="snapshot-dialog"
      >
        {open && (
          <div className="flex max-h-[85dvh] flex-col">
            <div className="flex items-start gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">Bild från {sender}</p>
                <h2 className="text-lg leading-tight font-bold">{snapshot.title}</h2>
                {snapshot.subtitle && <p className="text-sm text-muted">{snapshot.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Stäng"
                className="grid size-11 shrink-0 place-items-center rounded-full text-xl hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                ×
              </button>
            </div>
            <div className="flex flex-col gap-4 overflow-y-auto px-4 py-4 text-sm">
              {snapshot.sections.map((sec, i) => (
                <section key={i} className="flex flex-col gap-1.5">
                  {sec.title && <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{sec.title}</h3>}
                  {sec.rows && sec.rows.length > 0 && (
                    <dl className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-3 gap-y-1">
                      {sec.rows.map((r, k) => (
                        <div key={k} className="contents">
                          <dt className="text-muted">{r.label}</dt>
                          <dd className="font-semibold break-words">{r.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {sec.text && <p className="leading-relaxed whitespace-pre-wrap">{sec.text}</p>}
                </section>
              ))}
            </div>
            <p className="border-t border-border px-4 py-2.5 text-xs text-muted">
              Så såg det ut {snapshot.takenAt ? takenFormat.format(new Date(snapshot.takenAt)) : "när det skickades"}. Bara att läsa, det öppnar inget annat.
            </p>
          </div>
        )}
      </dialog>
    </>
  );
}
