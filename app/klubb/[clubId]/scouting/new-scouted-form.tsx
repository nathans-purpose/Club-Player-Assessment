"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { PositionGroup } from "@/lib/playing-idea/attributes";
import { buttonPrimary, buttonSecondary, card } from "../spelide/ui";
import { createScouted } from "./actions";
import { ScoutedFieldsEditor, yearOrNull, type ScoutedFields } from "./scouted-fields";

const EMPTY: ScoutedFields = { fullName: "", birthYear: "", currentClub: "", group: "", foot: "" };

export function NewScoutedForm({
  clubId,
  assignment = null,
}: {
  clubId: string;
  /** Opened with "Föreslå spelare" from a player-type assignment: the player points back to it. */
  assignment?: { id: string; title: string; group: PositionGroup | null } | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(Boolean(assignment));
  const [value, setValue] = useState<ScoutedFields>(assignment?.group ? { ...EMPTY, group: assignment.group } : EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Pages stay mounted in the background (cacheComponents), so the form is
  // emptied by hand: after a save and after Avbryt it starts blank again.
  function reset() {
    setOpen(false);
    setValue(EMPTY);
    setError(null);
  }

  if (!open) {
    return (
      <button type="button" className={buttonPrimary} onClick={() => setOpen(true)}>
        + Ny spelare
      </button>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.group) {
      setError("Välj position.");
      return;
    }
    if (value.birthYear && !yearOrNull(value.birthYear)) {
      setError("Skriv födelseåret med fyra siffror.");
      return;
    }
    start(async () => {
      const result = await createScouted(clubId, {
        fullName: value.fullName,
        birthYear: yearOrNull(value.birthYear),
        currentClub: value.currentClub.trim() || null,
        group: value.group as Exclude<ScoutedFields["group"], "">,
        foot: value.foot || null,
      }, assignment?.id ?? null);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      reset();
      router.push(`/klubb/${clubId}/scouting/${result.id}?rapport=ny`);
    });
  }

  return (
    <form onSubmit={submit} className={`${card} w-full`} aria-labelledby="new-scouted">
      <h2 id="new-scouted" className="mb-3 text-lg font-semibold">
        {assignment ? `Föreslå spelare för: ${assignment.title}` : "Ny spelare"}
      </h2>
      <ScoutedFieldsEditor value={value} onChange={(patch) => setValue((v) => ({ ...v, ...patch }))} />
      <p role="alert" className="mt-2 text-sm text-danger">
        {error}
      </p>
      <div className="mt-3 flex gap-2">
        <button type="submit" className={buttonPrimary} disabled={pending}>
          Lägg till
        </button>
        <button type="button" className={buttonSecondary} onClick={reset}>
          Avbryt
        </button>
      </div>
    </form>
  );
}
