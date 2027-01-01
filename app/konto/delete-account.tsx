"use client";

import { useId, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteMyAccount } from "./actions";

type Copy = {
  open: string;
  confirmTitle: string;
  confirmBody: string;
  wordLabel: string;
  confirm: string;
  cancel: string;
};

/** "Radera mitt konto" behind a confirmation where the person types RADERA. */
export function DeleteAccount({ word, disabled, copy }: { word: string; disabled: boolean; copy: Copy }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputId = useId();

  function confirm() {
    setError(null);
    startTransition(async () => {
      // Redirects to the login page when it succeeds.
      const result = await deleteMyAccount(typed);
      if (!result.ok) setError(result.message);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="min-h-11 self-start rounded-lg border border-danger px-4 font-semibold text-danger hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-danger disabled:cursor-not-allowed disabled:opacity-50"
        data-testid="delete-account"
      >
        {copy.open}
      </button>
      <ConfirmDialog
        open={open}
        title={copy.confirmTitle}
        confirmLabel={copy.confirm}
        cancelLabel={copy.cancel}
        pending={pending}
        confirmDisabled={typed.trim().toUpperCase() !== word}
        onConfirm={confirm}
        onCancel={() => {
          setOpen(false);
          setTyped("");
          setError(null);
        }}
      >
        <p>{copy.confirmBody}</p>
        <label htmlFor={inputId} className="text-sm font-medium">
          {copy.wordLabel.replace("{word}", word)}
        </label>
        <input
          id={inputId}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          className="min-h-11 rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-primary-ink"
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
