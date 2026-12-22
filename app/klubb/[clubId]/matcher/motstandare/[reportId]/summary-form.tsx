"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ReportHead } from "@/lib/opponent-scouting/model";
import { Status } from "../../../staff-ui";
import { buttonDanger, buttonPrimary, input, label } from "../../../spelide/ui";
import { deleteOpponentReport, syncOpponentReport } from "../actions";

/** The scout's own words afterwards: formation and a short summary. Also finishes a live report. */
export function ReportSummaryForm({ clubId, head }: { clubId: string; head: ReportHead }) {
  const router = useRouter();
  const [formation, setFormation] = useState(head.formation ?? "");
  const [summary, setSummary] = useState(head.summary ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setState("saving");
      const result = await syncOpponentReport(clubId, {
        head: { ...head, status: "done", formation: formation.trim() || null, summary: summary.trim() || null },
        events: [],
        deleted: [],
      }).catch(() => ({ ok: false as const, message: "Ingen kontakt med servern. Försök igen när du har täckning." }));
      if (result.ok) {
        setState("saved");
        router.refresh();
      } else {
        setState("error");
        setError(result.message);
      }
    });

  return (
    <form
      className="mt-2 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="flex flex-col gap-1">
        <span className={label}>Formation</span>
        <input className={`${input} max-w-40`} value={formation} onChange={(e) => setFormation(e.target.value)} maxLength={20} placeholder="t.ex. 4-3-3" />
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>Sammanfattning för tränarna</span>
        <textarea
          className={`${input} py-2`}
          rows={4}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          maxLength={1500}
          placeholder="Det viktigaste att tänka på mot dem"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={buttonPrimary} disabled={pending}>
          {head.status === "live" ? "Spara och avsluta rapporten" : "Spara"}
        </button>
        <Status state={state} saved="Sparat" error={error} />
        <button
          type="button"
          className={`${buttonDanger} ml-auto`}
          disabled={pending}
          onClick={() => {
            if (!window.confirm("Ta bort rapporten? Det går inte att ångra.")) return;
            start(async () => {
              const result = await deleteOpponentReport(clubId, head.id);
              if (result.ok) {
                try {
                  window.localStorage.removeItem(`cpa:opponent-report:${head.id}`);
                } catch {}
                router.push(`/klubb/${clubId}/matcher/motstandare`);
              } else {
                setState("error");
                setError(result.message);
              }
            });
          }}
        >
          Ta bort rapporten
        </button>
      </div>
    </form>
  );
}
