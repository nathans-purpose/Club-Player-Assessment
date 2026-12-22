"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AttributeKey } from "@/lib/playing-idea/attributes";
import type { ScoutReport } from "@/lib/staff-tabs/data";
import { Choice, Scale, Status } from "../../staff-ui";
import { buttonPrimary, buttonSecondary, card, input } from "../../spelide/ui";
import { VoiceInput } from "../../spelide/voice-input";
import { saveScoutReport } from "../actions";

type Attr = { key: AttributeKey; name: string; question: string; important: boolean };

export function ReportForm({
  clubId,
  scoutedId,
  positionLabel,
  attributes,
  initial,
  hasOwnReports,
}: {
  clubId: string;
  scoutedId: string;
  positionLabel: string;
  attributes: Attr[];
  initial: ScoutReport | null;
  /** The signed-in scout already has reports on this player. */
  hasOwnReports: boolean;
}) {
  const router = useRouter();
  const [watchedOn, setWatchedOn] = useState(initial?.watchedOn ?? new Date().toISOString().slice(0, 10));
  const [matchLabel, setMatchLabel] = useState(initial?.matchLabel ?? "");
  const [method, setMethod] = useState<"live" | "video" | null>(initial?.method ?? "live");
  const [ratings, setRatings] = useState<Partial<Record<AttributeKey, number>>>(initial?.ratings ?? {});
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setState("saving");
    start(async () => {
      const result = await saveScoutReport(clubId, scoutedId, {
        id: initial?.id ?? null,
        watchedOn: watchedOn || null,
        matchLabel: matchLabel.trim() || null,
        method,
        ratings: Object.fromEntries(Object.entries(ratings).filter(([, v]) => v !== undefined)) as Record<string, number>,
        summary: summary.trim() || null,
      });
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      // Done with the player: back to the board, which confirms the save.
      // The page stays mounted in the background, so a new report starts blank next time.
      if (!initial) {
        setRatings({});
        setSummary("");
        setMatchLabel("");
      }
      setState("idle");
      router.push(`/klubb/${clubId}/scouting?sparad=${scoutedId}`);
    });
  }

  return (
    <section aria-labelledby="report" className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="report" className="text-lg font-semibold">
          {initial ? "Din rapport" : "Ny scoutrapport"}
        </h2>
        {initial ? (
          <Link href="?rapport=ny" className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline">
            + Ny rapport från en annan match
          </Link>
        ) : (
          hasOwnReports && (
            <Link href="?" className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline">
              Visa din senaste rapport
            </Link>
          )
        )}
      </div>
      <p className="mb-3 text-sm text-muted">
        {initial
          ? "Här är dina betyg och ditt omdöme. Ändra det du vill och spara."
          : `Du bedömer bara det som kravprofilen för ${positionLabel} tar upp, på samma skala 1–10 som den egna truppen. Lämna tomt det du inte såg.`}
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Match
          <input className={input} placeholder="Till exempel Norrby – Ekby" maxLength={100} value={matchLabel} onChange={(e) => setMatchLabel(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Datum
          <input type="date" className={input} value={watchedOn} onChange={(e) => setWatchedOn(e.target.value)} />
        </label>
        <Choice
          label="Hur du såg spelaren"
          value={method}
          options={[
            { value: "live", label: "På plats" },
            { value: "video", label: "Video" },
          ]}
          onChange={setMethod}
        />
      </div>
      <ul className="mt-3 flex flex-col">
        {attributes.map((a) => (
          <li key={a.key} className={`flex flex-col gap-1 border-t border-border py-3 ${a.important ? "-mx-4 border-l-4 border-l-primary bg-surface-muted px-4" : ""}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{a.name}</span>
              {a.important && <span className="text-xs font-semibold text-primary-ink">Viktigt för positionen</span>}
            </div>
            <span className="text-xs text-muted">{a.question}</span>
            <Scale
              label={a.name}
              max={10}
              value={ratings[a.key] ?? null}
              onChange={(v) => {
                setRatings((cur) => {
                  const next = { ...cur };
                  if (v === null) delete next[a.key];
                  else next[a.key] = v;
                  return next;
                });
                setState("idle");
              }}
            />
          </li>
        ))}
      </ul>
      <label className="mt-2 flex flex-col gap-1 font-semibold">
        Kort omdöme
        <textarea className={`${input} min-h-24 py-2 font-normal`} maxLength={1000} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>
      <div className="mt-2">
        <VoiceInput onText={(text) => setSummary((cur) => (cur ? `${cur} ${text}` : text).slice(0, 1000))} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={buttonPrimary} onClick={save} disabled={pending}>
          {initial ? "Spara ändringen" : "Spara rapporten"}
        </button>
        <Link href={`/klubb/${clubId}/scouting`} className={buttonSecondary}>
          Avbryt
        </Link>
        <Status state={state} saved="Rapporten är sparad" error={error} />
      </div>
    </section>
  );
}
