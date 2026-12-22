"use client";

import { useState, useTransition } from "react";
import type { ButtonKind } from "@/lib/opponent-scouting/model";
import { Choice, Status } from "../../../staff-ui";
import { buttonPrimary, card, input } from "../../../spelide/ui";
import { addOpponentButton, removeOpponentButton } from "../actions";

const KINDS: { value: ButtonKind; label: string }[] = [
  { value: "team", label: "Om laget" },
  { value: "player", label: "Om en spelare" },
];

export function OwnButtonsForm({ clubId, own }: { clubId: string; own: { id: string; kind: ButtonKind; label: string }[] }) {
  const [kind, setKind] = useState<ButtonKind>("team");
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: true } | { ok: false; message: string }>, after?: () => void) =>
    start(async () => {
      setState("saving");
      const result = await fn();
      if (result.ok) {
        setState("saved");
        after?.();
      } else {
        setState("error");
        setError(result.message);
      }
    });

  return (
    <section aria-labelledby="own-buttons" className={card}>
      <h2 id="own-buttons" className="text-lg font-semibold">
        Lägg till en knapp
      </h2>
      <form
        className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          run(() => addOpponentButton(clubId, { kind, label: text.trim() }), () => setText(""));
        }}
      >
        <Choice value={kind} options={KINDS} onChange={setKind} label="Knappen gäller" />
        <input
          className={`${input} sm:max-w-xs`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={40}
          aria-label="Knappens text"
          placeholder={kind === "team" ? "t.ex. Kort hörna" : "t.ex. Vänsterfotad"}
        />
        <button type="submit" className={buttonPrimary} disabled={pending}>
          Lägg till
        </button>
      </form>
      <Status state={state} saved="Sparat" error={error} />
      {own.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Era knappar">
          {own.map((b) => (
            <li key={b.id} className="flex items-center gap-1 rounded-full border border-dashed border-border py-0.5 pr-1 pl-3 text-sm">
              <span>
                {b.label} <span className="text-muted">({b.kind === "team" ? "laget" : "spelare"})</span>
              </span>
              <button
                type="button"
                className="min-h-9 min-w-9 rounded-full text-danger hover:bg-surface-muted"
                aria-label={`Ta bort ${b.label}`}
                disabled={pending}
                onClick={() => run(() => removeOpponentButton(clubId, b.id))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
