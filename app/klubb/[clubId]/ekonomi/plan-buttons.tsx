"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { bookPlanPayment, endPlan } from "./actions";

const small =
  "inline-flex min-h-8 items-center justify-center rounded-lg px-3 text-xs font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-primary-ink disabled:opacity-60";

/** Books one payment of a recurring plan, on its own date and amount, when the money has moved. */
export function BookPayment({
  clubId,
  planId,
  index,
  label,
  aria,
  strong = false,
}: {
  clubId: string;
  planId: string;
  index: number;
  label: string;
  aria: string;
  strong?: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <button
        type="button"
        aria-label={aria}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await bookPlanPayment(clubId, planId, index);
            if (!result.ok) setError(result.message);
          })
        }
        className={`${small} ${strong ? "bg-primary text-on-primary hover:opacity-90" : "border border-border bg-surface hover:bg-surface-muted"}`}
      >
        {pending ? "Bokför …" : label}
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}

/** Ends a plan: nothing more comes after today, what is booked stays. */
export function EndPlan({ clubId, planId, description }: { clubId: string; planId: string; description: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${small} border border-border bg-surface text-danger hover:bg-surface-muted`}>
        Avsluta
      </button>
      <ConfirmDialog
        open={open}
        title="Avsluta den återkommande betalningen?"
        confirmLabel="Avsluta"
        cancelLabel="Avbryt"
        pending={pending}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const result = await endPlan(clubId, planId);
            if (result.ok) setOpen(false);
            else setError(result.message);
          })
        }
      >
        <p>”{description}” kommer inte fler gånger efter i dag. Det som redan är bokfört ligger kvar.</p>
        {error && <p className="mt-2 text-danger">{error}</p>}
      </ConfirmDialog>
    </>
  );
}
