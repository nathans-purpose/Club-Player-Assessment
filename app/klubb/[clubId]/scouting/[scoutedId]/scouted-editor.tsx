"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ScoutedPlayer } from "@/lib/staff-tabs/data";
import { SCOUT_STATUS_LABELS, SCOUT_STATUSES, type ScoutStatus } from "@/lib/staff-tabs/scouting";
import { Choice, Status } from "../../staff-ui";
import { buttonDanger, buttonPrimary, card, input } from "../../spelide/ui";
import { deleteScouted, updateScouted } from "../actions";
import { ScoutedFieldsEditor, yearOrNull, type ScoutedFields } from "../scouted-fields";

export function ScoutedEditor({ clubId, player, years }: { clubId: string; player: ScoutedPlayer; years: number[] }) {
  const router = useRouter();
  const [fields, setFields] = useState<ScoutedFields>({
    fullName: player.fullName,
    birthYear: player.birthYear ? String(player.birthYear) : "",
    currentClub: player.currentClub ?? "",
    group: player.group,
    foot: player.foot ?? "",
  });
  const [status, setStatus] = useState<ScoutStatus>(player.status);
  const [targetYear, setTargetYear] = useState<number | null>(player.targetYear);
  const [closedReason, setClosedReason] = useState(player.closedReason ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const yearOptions = [...new Set([...(player.targetYear ? [player.targetYear] : []), ...years])].sort();

  function save() {
    if (!fields.group || !fields.fullName.trim()) {
      setError("Skriv namnet och välj position.");
      setState("error");
      return;
    }
    setState("saving");
    start(async () => {
      const result = await updateScouted(clubId, player.id, {
        fullName: fields.fullName,
        birthYear: yearOrNull(fields.birthYear),
        currentClub: fields.currentClub.trim() || null,
        group: fields.group as Exclude<ScoutedFields["group"], "">,
        foot: fields.foot || null,
        status,
        targetYear,
        closedReason: closedReason.trim() || null,
      });
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      setState("idle");
      router.push(`/klubb/${clubId}/scouting?sparad=${player.id}`);
    });
  }

  function remove() {
    start(async () => {
      const result = await deleteScouted(clubId, player.id);
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      router.push(`/klubb/${clubId}/scouting`);
    });
  }

  return (
    <section aria-labelledby="follow-up" className={card}>
      <h2 id="follow-up" className="text-lg font-semibold">
        Uppföljning
      </h2>
      <div className="mt-2 flex flex-col gap-3">
        <Choice
          label="Status"
          wrap
          value={status}
          options={SCOUT_STATUSES.map((s) => ({ value: s, label: SCOUT_STATUS_LABELS[s] }))}
          onChange={(s) => {
            setStatus(s);
            setState("idle");
          }}
        />
        <label className="flex flex-col gap-1 text-sm font-medium">
          Aktuell inför säsong
          <select
            className={input}
            value={targetYear ?? ""}
            onChange={(e) => {
              setTargetYear(e.target.value ? Number(e.target.value) : null);
              setState("idle");
            }}
          >
            <option value="">Inte bestämt</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        {status === "target" && targetYear && (
          <p className="text-xs text-muted">Finns säsongen {targetYear} under Säsong hamnar spelaren också i Rekrytering där.</p>
        )}
        {status === "closed" && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            Varför avslutad
            <input className={input} maxLength={200} value={closedReason} onChange={(e) => setClosedReason(e.target.value)} />
          </label>
        )}
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Ändra uppgifter om spelaren</summary>
          <ScoutedFieldsEditor value={fields} onChange={(patch) => setFields((f) => ({ ...f, ...patch }))} />
        </details>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={buttonPrimary} onClick={save} disabled={pending}>
            Spara
          </button>
          {confirmDelete ? (
            <button type="button" className={buttonDanger} onClick={remove} disabled={pending}>
              Ja, ta bort spelaren och rapporterna
            </button>
          ) : (
            <button type="button" className={buttonDanger} onClick={() => setConfirmDelete(true)}>
              Ta bort
            </button>
          )}
          <Status state={state} saved="Sparat" error={error} />
        </div>
      </div>
    </section>
  );
}
