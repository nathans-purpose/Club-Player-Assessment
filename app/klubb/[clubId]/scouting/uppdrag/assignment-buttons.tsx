"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { AssignmentKind, AssignmentStatus } from "@/lib/staff-tabs/assignments";
import { setAssignmentPartDone, setAssignmentStatus, takeAssignment, type ActionResult } from "../actions";

const small =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink";
const smallPrimary =
  "inline-flex min-h-9 items-center justify-center rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/** What the signed-in member can do with one assignment. */
export function AssignmentButtons({
  clubId,
  id,
  kind,
  status,
  canClose,
  canTake,
  myPart,
  proposeHref,
  reportHref,
}: {
  clubId: string;
  id: string;
  kind: AssignmentKind;
  status: AssignmentStatus;
  canClose: boolean;
  canTake: boolean;
  myPart: "open" | "done" | null;
  proposeHref: string | null;
  reportHref: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const open = status === "new" || status === "active";

  function run(action: () => Promise<ActionResult>) {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  const buttons = [
    canTake && (
      <button key="take" type="button" className={smallPrimary} disabled={pending} onClick={() => run(() => takeAssignment(clubId, id))}>
        Ta uppdraget
      </button>
    ),
    proposeHref && myPart === "open" && (
      <Link key="propose" href={proposeHref} className={small}>
        Föreslå spelare
      </Link>
    ),
    reportHref && myPart === "open" && (
      <Link key="report" href={reportHref} className={small}>
        Skriv rapport
      </Link>
    ),
    myPart === "open" && open && (
      <button key="done" type="button" className={smallPrimary} disabled={pending} onClick={() => run(() => setAssignmentPartDone(clubId, id, true))}>
        Markera min del klar
      </button>
    ),
    myPart === "done" && (
      <button key="undo" type="button" className={small} disabled={pending} onClick={() => run(() => setAssignmentPartDone(clubId, id, false))}>
        Ångra klar
      </button>
    ),
    canClose && open && (
      <button key="close" type="button" className={small} disabled={pending} onClick={() => run(() => setAssignmentStatus(clubId, id, "done"))}>
        Avsluta
      </button>
    ),
    canClose && open && kind !== "priority" && (
      <button key="cancel" type="button" className={`${small} text-danger`} disabled={pending} onClick={() => setConfirmCancel(true)}>
        Avbryt uppdraget
      </button>
    ),
    canClose && status === "done" && (
      <button key="reopen" type="button" className={small} disabled={pending} onClick={() => run(() => setAssignmentStatus(clubId, id, "active"))}>
        Öppna igen
      </button>
    ),
  ].filter(Boolean);

  if (buttons.length === 0 && !error) return null;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">{buttons}</div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirmCancel}
        title="Avbryta uppdraget?"
        confirmLabel="Avbryt uppdraget"
        cancelLabel="Behåll det"
        pending={pending}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          run(() => setAssignmentStatus(clubId, id, "cancelled"));
        }}
      >
        Uppdraget försvinner från listorna. Rapporter som redan är skrivna finns kvar på spelarna.
      </ConfirmDialog>
    </div>
  );
}
