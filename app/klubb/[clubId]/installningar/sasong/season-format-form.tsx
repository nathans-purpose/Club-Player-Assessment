"use client";

import { useActionState, useState } from "react";
import { MONTHS, nextSeason, seasonLabel, type SeasonFormat } from "@/lib/season/chapter";
import { saveSeasonFormat, type FormatState } from "./actions";

// Inställningar › Säsong och träning: calendar year or autumn to spring.
export function SeasonFormatForm({
  clubId,
  format: initialFormat,
  startMonth: initialMonth,
  endsOn,
}: {
  clubId: string;
  format: SeasonFormat;
  startMonth: number;
  /** When the current season ends, to name the next one. */
  endsOn: string;
}) {
  const [state, action, pending] = useActionState<FormatState, FormData>(saveSeasonFormat.bind(null, clubId), { status: "idle" });
  const [format, setFormat] = useState(initialFormat);
  const [month, setMonth] = useState(initialFormat === "split" ? initialMonth : 7);
  const year = Number(endsOn.slice(0, 4));
  return (
    <form action={action} className="card flex flex-col gap-3 p-4">
      <div>
        <h2 className="font-semibold">Hur går er säsong?</h2>
        <p className="text-sm text-muted">Varje säsong är ett eget kapitel. En ändring gäller från nästa säsong.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["calendar", "split"] as const).map((value) => (
          <label
            key={value}
            className="flex cursor-pointer flex-col gap-0.5 rounded-xl border-2 border-border bg-surface p-3 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:outline-2 has-focus-visible:outline-primary-ink"
          >
            <input
              type="radio"
              name="seasonFormat"
              value={value}
              checked={format === value}
              onChange={() => setFormat(value)}
              className="sr-only"
            />
            <span className="font-semibold">{value === "calendar" ? "Vår till höst" : "Höst till vår"}</span>
            <span className="text-lg font-bold">{seasonLabel(value, year)}</span>
            <span className="text-sm text-muted">
              {value === "calendar" ? "Följer kalenderåret, som i Sverige och Norge." : "Går över två år, som i Danmark och större delen av Europa."}
            </span>
          </label>
        ))}
      </div>
      {format === "split" && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Ny säsong börjar i
          <select
            name="seasonStartMonth"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="min-h-11 rounded-lg border border-border bg-surface px-3"
          >
            {MONTHS.map((m, i) =>
              i === 0 ? null : (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ),
            )}
          </select>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Sparar …" : "Spara"}
        </button>
        <span className="text-sm text-muted">Nästa säsong heter {nextSeason(format, month, endsOn).label}.</span>
        {state.status === "saved" && <span role="status" className="text-sm font-semibold text-primary-ink">Sparat.</span>}
        {state.status === "error" && (
          <span role="alert" className="text-sm font-semibold text-danger">
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}
