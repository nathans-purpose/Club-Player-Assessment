"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteSponsor, saveOpeningBalance, saveSponsor } from "./actions";

// Small forms for Kassan and Sponsorer: each opens as a window on a computer
// and a sheet from the bottom on a phone, like Ny post.

const field = "min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const label = "flex flex-col gap-1 text-xs font-medium text-muted";
const primary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const quiet =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => () => dialog.current?.close(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-border bg-surface p-0 text-left text-foreground shadow-xl backdrop:bg-black/40 sm:m-auto sm:w-[30rem] sm:max-w-[calc(100vw-2rem)] sm:rounded-3xl"
    >
      {open && (
        <div className="flex flex-col gap-3.5 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Stäng"
              className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:bg-surface-muted"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** "Ingående kassa": what was in the bank when the year began. */
export function OpeningBalanceButton({ clubId, year, label: yearLabel, value }: { clubId: string; year: number; label: string; value: number | null }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-primary-ink hover:underline">
        {value === null ? "Fyll i" : "Ändra"}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Ingående kassa ${yearLabel}`}>
        <form
          action={(data) =>
            start(async () => {
              setError(null);
              const result = await saveOpeningBalance(clubId, year, data).catch(() => ({ ok: false as const, message: "Det gick inte att spara." }));
              if (!result.ok) setError(result.message);
              else setOpen(false);
            })
          }
          className="flex flex-col gap-3.5"
        >
          <label className={label}>
            Pengar på kontot när året började, kr
            <input name="opening" defaultValue={value ?? ""} inputMode="numeric" autoComplete="off" placeholder="0" className={`${field} num text-right`} />
          </label>
          <p className="text-xs text-muted">Kassan räknar sedan med varje post. Lämna tomt för att börja från noll.</p>
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button disabled={pending} className={primary}>
              {pending ? "Sparar …" : "Spara"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={quiet}>
              Avbryt
            </button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

export type SponsorFormValue = {
  id: string;
  name: string;
  level: string | null;
  yearlyAmount: number;
  startsOn: string | null;
  endsOn: string | null;
  note: string | null;
};

/** Ny sponsor, or a sponsor's agreement to change (pressing its name). */
export function SponsorButton({
  clubId,
  sponsor,
  children,
  className,
}: {
  clubId: string;
  sponsor?: SponsorFormValue;
  children: ReactNode;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-label={sponsor ? `Ändra ${sponsor.name}` : undefined}>
        {children}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={sponsor ? sponsor.name : "Ny sponsor"}>
        <form
          action={(data) =>
            start(async () => {
              setError(null);
              const result = await saveSponsor(clubId, data).catch(() => ({ ok: false as const, message: "Det gick inte att spara." }));
              if (!result.ok) setError(result.message);
              else setOpen(false);
            })
          }
          className="flex flex-col gap-3.5"
        >
          {sponsor && <input type="hidden" name="id" value={sponsor.id} />}
          <div className="grid grid-cols-[1fr_10rem] gap-3">
            <label className={label}>
              Namn
              <input name="name" required maxLength={80} defaultValue={sponsor?.name} placeholder="T.ex. Byggfirman Nord" className={field} />
            </label>
            <label className={label}>
              Nivå (valfritt)
              <input name="level" maxLength={40} defaultValue={sponsor?.level ?? ""} list="sponsor-levels" placeholder="Huvudsponsor" className={field} />
              <datalist id="sponsor-levels">
                <option value="Huvudsponsor" />
                <option value="Partner" />
                <option value="Supporter" />
                <option value="Matchvärd" />
              </datalist>
            </label>
          </div>
          <label className={label}>
            Avtalat per år, kr
            <input
              name="yearly_amount"
              inputMode="numeric"
              autoComplete="off"
              defaultValue={sponsor?.yearlyAmount || ""}
              placeholder="0"
              className={`${field} num text-right`}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              Avtalet gäller från
              <input type="date" name="starts_on" defaultValue={sponsor?.startsOn ?? ""} className={field} />
            </label>
            <label className={label}>
              till
              <input type="date" name="ends_on" defaultValue={sponsor?.endsOn ?? ""} className={field} />
            </label>
          </div>
          <label className={label}>
            Anteckning (valfritt)
            <input
              name="note"
              maxLength={300}
              defaultValue={sponsor?.note ?? ""}
              placeholder="T.ex. Logga på matchtröjan, två delbetalningar"
              className={field}
            />
          </label>
          <p className="text-xs text-muted">Betalningar läggs in som poster. Välj sponsorn i Ny post, så räknas de av mot avtalet.</p>
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button disabled={pending} className={primary}>
              {pending ? "Sparar …" : "Spara"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={quiet}>
              Avbryt
            </button>
            {sponsor && (
              <button type="button" onClick={() => setConfirm(true)} className={`${quiet} ml-auto text-danger`}>
                Ta bort
              </button>
            )}
          </div>
        </form>
      </Sheet>
      {sponsor && (
        <ConfirmDialog
          open={confirm}
          title="Ta bort sponsorn?"
          confirmLabel="Ta bort"
          cancelLabel="Avbryt"
          pending={pending}
          onCancel={() => setConfirm(false)}
          onConfirm={() =>
            start(async () => {
              await deleteSponsor(clubId, sponsor.id);
              setConfirm(false);
              setOpen(false);
            })
          }
        >
          {sponsor.name} försvinner från listan. Betalningarna finns kvar som poster.
        </ConfirmDialog>
      )}
    </>
  );
}
