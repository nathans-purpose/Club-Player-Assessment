"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { BudgetKind } from "@/lib/board/model";
import { RECEIPT_ACCEPT, RECEIPT_BUCKET, RECEIPT_MAX_BYTES, receiptPath, type ReceiptType } from "@/lib/board/receipts";
import { toJpeg } from "@/lib/players/import/prepare";
import { createClient } from "@/lib/supabase/client";
import { addFinanceEntry, deleteFinanceEntry } from "./actions";

type Line = { id: string; kind: BudgetKind; name: string };

const field = "min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const label = "flex flex-col gap-1 text-xs font-medium text-muted";
const primary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const quiet =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/** A photo becomes a JPEG no larger than 2400 px (which also drops its GPS position); a PDF goes as it is. */
async function prepareReceipt(file: File): Promise<{ body: Blob; type: ReceiptType } | null> {
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (pdf) return file.size <= RECEIPT_MAX_BYTES ? { body: file, type: "application/pdf" } : null;
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return null;
  const body = await toJpeg(file).catch(() => null);
  return body ? { body, type: "image/jpeg" } : null;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * "Ny post": one payment in or out, added without opening the whole budget.
 * Opens as a window on a computer and a sheet from the bottom on a phone.
 */
export function NewEntry({
  clubId,
  year,
  lines,
  startKind = "income",
  floating = false,
  range = { from: `${year}-01-01`, to: `${year}-12-31` },
  sponsors = [],
  startSponsor = "",
  startLine = "",
  buttonLabel = "Ny post",
  quietButton = false,
}: {
  clubId: string;
  year: number;
  /** The board year's first and last day (lib/board/year.ts). */
  range?: { from: string; to: string };
  lines: Line[];
  startKind?: BudgetKind;
  /** On a phone: a round button at the bottom right, within reach of the thumb. */
  floating?: boolean;
  /** The club's sponsors: a payment in can name the sponsor it came from. */
  sponsors?: { id: string; name: string }[];
  /** Opened from a sponsor: the payment is theirs from the start. */
  startSponsor?: string;
  startLine?: string;
  buttonLabel?: string;
  quietButton?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<BudgetKind>(startKind);
  const [lineId, setLineId] = useState(startLine);
  const [sponsorId, setSponsorId] = useState(startSponsor);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const own = lines.filter((l) => l.kind === kind);
  const now = today();
  const defaultDate = now >= range.from && now <= range.to ? now : now < range.from ? range.from : range.to;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => () => dialog.current?.close(), []);

  function reset() {
    form.current?.reset();
    setLineId(startLine);
    setSponsorId(startSponsor);
    setFile(null);
    setError(null);
  }

  function chose(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!chosen) return;
    if (chosen.size > 40 * 1024 * 1024) return setError("Filen är för stor. Välj en bild eller en PDF under 10 MB.");
    setError(null);
    setFile(chosen);
  }

  function submit(data: FormData) {
    start(async () => {
      setError(null);
      if (file) {
        const prepared = await prepareReceipt(file).catch(() => null);
        if (!prepared) return setError("Kvittot måste vara en bild eller en PDF under 10 MB.");
        const path = receiptPath(clubId, year, crypto.randomUUID(), prepared.type);
        const { error: upload } = await createClient().storage.from(RECEIPT_BUCKET).upload(path, prepared.body, { contentType: prepared.type });
        if (upload) return setError("Kvittot kunde inte laddas upp. Försök igen.");
        data.set("receipt_path", path);
        data.set("receipt_type", prepared.type);
      }
      const result = await addFinanceEntry(clubId, year, data).catch(() => ({
        ok: false as const,
        message: "Det gick inte att spara. Försök igen.",
      }));
      if (!result.ok) return setError(result.message);
      reset();
      setOpen(false);
    });
  }

  return (
    <>
      <button
        type="button"
        className={
          floating
            ? "fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            : quietButton
              ? quiet
              : primary
        }
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
        {buttonLabel}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        className="mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-border bg-surface p-0 text-left text-foreground shadow-xl backdrop:bg-black/40 sm:m-auto sm:w-[32rem] sm:max-w-[calc(100vw-2rem)] sm:rounded-3xl"
      >
        <form ref={form} action={submit} className="flex flex-col gap-3.5 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="text-lg font-semibold">
              Ny post {year}
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Stäng"
              className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:bg-surface-muted"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <fieldset className="grid grid-cols-2 gap-1 rounded-xl bg-surface-muted p-1">
            <legend className="sr-only">Pengar in eller ut</legend>
            {(["income", "expense"] as const).map((k) => (
              <label
                key={k}
                className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-ink ${
                  kind === k ? "bg-surface shadow-sm" : "text-muted"
                }`}
              >
                <input
                  type="radio"
                  name="kind"
                  value={k}
                  checked={kind === k}
                  onChange={() => {
                    setKind(k);
                    setLineId("");
                    setSponsorId("");
                  }}
                  className="sr-only"
                />
                {k === "income" ? "Intäkt (in)" : "Kostnad (ut)"}
              </label>
            ))}
          </fieldset>

          <div className="grid grid-cols-[1fr_9rem] gap-3">
            <label className={label}>
              Rad i budgeten
              <select name="line_id" required value={lineId} onChange={(e) => setLineId(e.target.value)} className={field}>
                <option value="" disabled>
                  Välj rad
                </option>
                {own.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
                <option value="new">+ Ny rad …</option>
              </select>
            </label>
            <label className={label}>
              Belopp, kr
              <input name="amount" required inputMode="numeric" autoComplete="off" placeholder="0" className={`${field} num text-right`} />
            </label>
          </div>
          {lineId === "new" && (
            <label className={label}>
              Namn på den nya raden
              <input
                name="new_line"
                required
                maxLength={60}
                placeholder={kind === "income" ? "T.ex. Sponsor Byggfirman" : "T.ex. Domarkostnader"}
                className={field}
              />
            </label>
          )}

          {kind === "income" && sponsors.length > 0 && (
            <label className={label}>
              Från sponsor (valfritt)
              <select name="sponsor_id" value={sponsorId} onChange={(e) => setSponsorId(e.target.value)} className={field}>
                <option value="">Ingen sponsor</option>
                {sponsors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-[9rem_1fr] gap-3">
            <label className={label}>
              Datum
              <input type="date" name="date" required defaultValue={defaultDate} min={range.from} max={range.to} className={field} />
            </label>
            <label className={label}>
              Vad gäller det?
              <input
                name="description"
                required
                maxLength={120}
                placeholder={kind === "income" ? "T.ex. Ny sponsor, första delen" : "T.ex. Matchställ 20 st"}
                className={field}
              />
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">{kind === "income" ? "Underlag (valfritt)" : "Kvitto (valfritt)"}</span>
            {file ? (
              <div className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted px-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <ReceiptIcon />
                  <span className="truncate">{file.name || "Bild från kameran"}</span>
                </span>
                <button type="button" onClick={() => setFile(null)} className="text-xs font-semibold text-primary-ink hover:underline">
                  Ta bort
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <label className={`${quiet} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-ink sm:hidden`}>
                  <CameraIcon />
                  Ta bild
                  <input type="file" accept="image/*" capture="environment" onChange={chose} className="sr-only" />
                </label>
                <label className={`${quiet} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-ink`}>
                  <ReceiptIcon />
                  Välj bild eller PDF
                  <input type="file" accept={RECEIPT_ACCEPT} onChange={chose} className="sr-only" />
                </label>
              </div>
            )}
            <p className="text-xs text-muted">
              {kind === "income"
                ? "T.ex. avtalet med sponsorn eller ett kontoutdrag."
                : "Kvittot hjälper styrelsen att följa upp. Det ersätter inte föreningens bokföring."}
            </p>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button disabled={pending} className={primary}>
              {pending ? "Sparar …" : "Spara posten"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={quiet}>
              Avbryt
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** The bin on an entry's row: asks first, then removes the entry and its receipt. */
export function DeleteEntry({ clubId, entryId, description }: { clubId: string; entryId: string; description: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Ta bort ${description}`}
        className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-muted hover:text-danger"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" />
        </svg>
      </button>
      <ConfirmDialog
        open={open}
        title="Ta bort posten?"
        confirmLabel="Ta bort"
        cancelLabel="Avbryt"
        pending={pending}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const result = await deleteFinanceEntry(clubId, entryId);
            if (result.ok) setOpen(false);
            else setError(result.message);
          })
        }
      >
        <p>”{description}” och dess kvitto tas bort. Radens utfall räknas om.</p>
        {error && <p className="mt-2 text-danger">{error}</p>}
      </ConfirmDialog>
    </>
  );
}

export function ReceiptIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}
