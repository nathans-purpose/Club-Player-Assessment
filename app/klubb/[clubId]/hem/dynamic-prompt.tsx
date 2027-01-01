"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setDynamicHome } from "../installningar/hem/actions";

// Dynamiskt Hem (TJ, 2027-01-01): the first time a leader opens Hem, a small
// window asks whether Hem should change with the situation. Ja is the
// suggested answer; Nej keeps Hem as it is. It lies above the meeting reminder.
// Either can be changed later under
// Inställningar > Anpassa Hem.
export function DynamicPrompt({ clubId }: { clubId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const yes = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    yes.current?.focus();
  }, []);

  if (!open) return null;

  const answer = (dynamic: boolean) =>
    start(async () => {
      const result = await setDynamicHome(clubId, dynamic);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOpen(false);
      router.refresh();
    });

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center sm:p-6" data-testid="dynamic-prompt">
      <div aria-hidden className="overlay-fade absolute inset-0 bg-black/35 backdrop-blur-[3px]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dynamic-prompt-title"
        className="overlay-pop card relative flex w-full max-w-md flex-col gap-4 p-5 shadow-2xl"
      >
        <h2 id="dynamic-prompt-title" className="text-lg font-semibold">
          Vill du att Hem ändras efter läget?
        </h2>
        <p className="text-sm text-muted">
          Till exempel under försäsongen, dagen före en match och veckor med två matcher. Två eller tre rutor byts, resten ligger kvar. Du kan
          ändra dig under Inställningar › Anpassa Hem.
        </p>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={pending}
            onClick={() => answer(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-surface-muted px-4 text-sm font-medium hover:bg-surface disabled:opacity-50"
          >
            Nej, behåll som nu
          </button>
          <button
            ref={yes}
            type="button"
            disabled={pending}
            onClick={() => answer(true)}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary disabled:opacity-50"
          >
            Ja, gör Hem dynamiskt
          </button>
        </div>
      </div>
    </div>
  );
}
