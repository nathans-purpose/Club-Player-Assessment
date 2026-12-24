"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { SQUAD_GROUP_LABELS, SQUAD_GROUPS, type SquadGroup } from "@/lib/players/squad-groups";
import { setSquadDecision } from "./actions";

export type SquadRow = {
  id: string;
  number: string | null;
  name: string;
  group: SquadGroup | string | null;
  decision: "staying" | "leaving" | null;
};

// The squad by line, each player with Kvar / Inte kvar. Marks save at once.
export function SquadConfirm({
  clubId,
  rows,
  readOnly,
  nextStep,
}: {
  clubId: string;
  rows: SquadRow[];
  readOnly: boolean;
  /** Once every player is marked: rate the squad again for the season. */
  nextStep: { href: string; text: string; action: string } | null;
}) {
  const [optimistic, setOptimistic] = useOptimistic(rows, (current, change: { id: string; decision: SquadRow["decision"] }) =>
    current.map((r) => (r.id === change.id ? { ...r, decision: change.decision } : r)),
  );
  const [pending, start] = useTransition();
  const [savedOnce, setSavedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);

  const mark = (id: string, decision: SquadRow["decision"]) => {
    setError(null);
    start(async () => {
      setOptimistic({ id, decision });
      const result = await setSquadDecision(clubId, id, decision);
      if (!result.ok) setError(result.message);
      else setSavedOnce(true);
    });
  };

  const staying = optimistic.filter((r) => r.decision === "staying").length;
  const leaving = optimistic.filter((r) => r.decision === "leaving").length;
  const open = optimistic.length - staying - leaving;
  const groups: { key: string; label: string; rows: SquadRow[] }[] = [
    ...SQUAD_GROUPS.map((g) => ({ key: g, label: SQUAD_GROUP_LABELS[g], rows: optimistic.filter((r) => r.group === g) })),
    { key: "none", label: "Utan lagdel", rows: optimistic.filter((r) => !SQUAD_GROUPS.includes(r.group as SquadGroup)) },
  ].filter((g) => g.rows.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 card p-3">
        <Stat value={staying} label="kvar" tone="bg-primary" />
        <Stat value={leaving} label="inte kvar" tone="bg-danger" />
        <Stat value={open} label="att markera" tone="bg-border" />
        <div className="flex h-3 min-w-40 flex-1 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
          <span className="bg-primary" style={{ width: `${(staying / Math.max(1, optimistic.length)) * 100}%` }} />
          <span className="bg-danger" style={{ width: `${(leaving / Math.max(1, optimistic.length)) * 100}%` }} />
        </div>
        <p role="status" className="min-w-24 text-sm text-muted">
          {pending ? "Sparar …" : savedOnce ? "Sparat" : ""}
        </p>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} className="size-5 accent-[var(--primary)]" />
          Bara omarkerade
        </label>
        <p className="basis-full text-xs text-muted">✓ = kvar i truppen, ✕ = inte kvar. Tryck igen för att ångra.</p>
      </div>
      {open === 0 && optimistic.length > 0 && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm sm:flex-row sm:items-center"
        >
          <p className="flex-1">
            <span className="font-medium">Truppen är fastställd: {staying} spelare är kvar.</span>
            {nextStep && <span className="block text-muted">{nextStep.text}</span>}
          </p>
          {nextStep && (
            <Link
              href={nextStep.href}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90"
            >
              {nextStep.action}
            </Link>
          )}
        </div>
      )}
      {readOnly && (
        <p className="text-sm text-muted">Du kan se läget men inte markera. En admin väljer vilka roller som fastställer truppen.</p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      {optimistic.length === 0 ? (
        <p className="text-muted">Truppen är tom. Lägg till spelare under Bedöm spelare.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {groups.map((g) => {
            const shown = onlyOpen ? g.rows.filter((r) => !r.decision) : g.rows;
            return (
              <section key={g.key} aria-labelledby={`group-${g.key}`} className="card p-3">
                <h2 id={`group-${g.key}`} className="flex items-baseline justify-between text-sm font-medium text-muted">
                  {g.label}
                  <span className="tabular-nums normal-case">
                    {g.rows.filter((r) => r.decision === "staying").length} av {g.rows.length} kvar
                  </span>
                </h2>
                <ul className="mt-1 flex flex-col divide-y divide-border">
                  {shown.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 py-1">
                      <span className={`min-w-0 flex-1 truncate ${r.decision === "leaving" ? "text-muted line-through" : ""}`}>
                        <span className="inline-block w-7 text-right tabular-nums text-muted">{r.number ?? ""}</span> {r.name}
                      </span>
                      {readOnly ? (
                        <span className="text-sm font-medium">{r.decision === "staying" ? "Kvar" : r.decision === "leaving" ? "Inte kvar" : "–"}</span>
                      ) : (
                        <span className="inline-flex shrink-0 overflow-hidden rounded-lg border border-border" role="group" aria-label={r.name}>
                          <button
                            type="button"
                            aria-pressed={r.decision === "staying"}
                            onClick={() => mark(r.id, r.decision === "staying" ? null : "staying")}
                            aria-label="Kvar"
                            title="Kvar"
                            className="inline-flex size-11 items-center justify-center border-r border-border hover:bg-surface-muted aria-pressed:bg-primary aria-pressed:text-on-primary"
                          >
                            <Icon d="M5 12.5l4.5 4.5L19 7.5" />
                          </button>
                          <button
                            type="button"
                            aria-pressed={r.decision === "leaving"}
                            onClick={() => mark(r.id, r.decision === "leaving" ? null : "leaving")}
                            aria-label="Inte kvar"
                            title="Inte kvar"
                            className="inline-flex size-11 items-center justify-center hover:bg-surface-muted aria-pressed:bg-danger aria-pressed:text-white"
                          >
                            <Icon d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
                  {shown.length === 0 && <li className="py-2 text-sm text-muted">Alla är markerade.</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={`size-2.5 rounded-full ${tone}`} aria-hidden="true" />
      <span className="text-2xl font-bold tabular-nums">{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </span>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
