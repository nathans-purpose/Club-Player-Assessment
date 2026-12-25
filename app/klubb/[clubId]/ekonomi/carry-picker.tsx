"use client";

import { useState, useTransition } from "react";
import { type BudgetKind, kronor } from "@/lib/board/model";
import { type BudgetCarry, budgetChange } from "@/lib/board/year";
import { startBudgetFrom } from "../styrelse/actions";

// The budget for a new year, picked from last year's (TJ, 2026-12-25): which
// kinds of income and costs follow along, and whether each keeps its amount
// or is raised or lowered. Nothing from last year's outcome follows; the new
// year's outcome comes only from its entries. Used in Ekonomi and in the
// board's year-change review (Starta styrelseåret).

export type CarryRow = {
  id: string;
  kind: BudgetKind;
  name: string;
  budget: number;
  actual: number | null;
};
export type CarryState = {
  keep: Record<string, boolean>;
  amount: Record<string, string>;
  change: boolean;
};

const KIND_LABELS: Record<BudgetKind, string> = {
  income: "Intäkter",
  expense: "Kostnader",
};

export function initialCarry(rows: readonly CarryRow[]): CarryState {
  return {
    keep: Object.fromEntries(rows.map((r) => [r.id, true])),
    amount: Object.fromEntries(rows.map((r) => [r.id, String(r.budget || "")])),
    change: false,
  };
}

const kr = (v: string) => {
  const n = Math.round(Number(v.replace(/[\s\u00a0\u202f]|kr/gi, "").replace(",", ".")));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1_000_000_000) : 0;
};

/** The rows that follow, each with its new budget. */
export function carryOf(rows: readonly CarryRow[], state: CarryState): BudgetCarry {
  return rows
    .filter((r) => state.keep[r.id])
    .map((r) => ({
      lineId: r.id,
      budget: state.change ? kr(state.amount[r.id] ?? "") : r.budget,
    }));
}

export function CarryPicker({
  rows,
  previousLabel,
  state,
  onChange,
  compact = false,
}: {
  rows: readonly CarryRow[];
  previousLabel: string;
  state: CarryState;
  onChange: (next: CarryState) => void;
  /** In the review's narrow box: one column, scrolling inside. */
  compact?: boolean;
}) {
  const carry = carryOf(rows, state);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const total = (kind: BudgetKind) => carry.filter((c) => byId.get(c.lineId)?.kind === kind).reduce((s, c) => s + c.budget, 0);
  const income = total("income");
  const expense = total("expense");
  const set = (patch: Partial<CarryState>) => onChange({ ...state, ...patch });
  const mode = (change: boolean, label: string, hint: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={state.change === change}
      onClick={() => set({ change })}
      className={`flex-1 rounded-lg px-3 py-1.5 text-left text-sm ${state.change === change ? "bg-surface font-semibold shadow-sm" : "text-muted hover:text-foreground"}`}
    >
      {label}
      <span className="block text-xs font-normal text-muted">{hint}</span>
    </button>
  );

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div role="radiogroup" aria-label="Budgetens belopp" className="flex gap-1 rounded-xl bg-surface-muted p-1">
        {mode(false, `Samma belopp som ${previousLabel}`, "Raderna behåller fjolårets budget.")}
        {mode(true, "Ändra belopp", "Höj eller sänk det som blir annorlunda.")}
      </div>
      <div className={`grid min-h-0 gap-x-6 gap-y-3 ${compact ? "max-h-[22rem] overflow-y-auto pr-1" : "lg:grid-cols-2"}`}>
        {(["income", "expense"] as const).map((kind) => {
          const own = rows.filter((r) => r.kind === kind);
          if (!own.length) return null;
          const all = own.every((r) => state.keep[r.id]);
          return (
            <table key={kind} className="w-full border-collapse self-start text-sm">
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="w-8 pb-1.5 text-left">
                    <input
                      type="checkbox"
                      checked={all}
                      onChange={() =>
                        set({
                          keep: {
                            ...state.keep,
                            ...Object.fromEntries(own.map((r) => [r.id, !all])),
                          },
                        })
                      }
                      aria-label={`${all ? "Ingen" : "Alla"} ${KIND_LABELS[kind].toLowerCase()} följer med`}
                      className="size-4 accent-[var(--primary)]"
                    />
                  </th>
                  <th scope="col" className="pb-1.5 text-left font-medium">
                    {KIND_LABELS[kind]}
                  </th>
                  <th scope="col" className="px-1 pb-1.5 text-right font-medium whitespace-nowrap">
                    Budget {previousLabel}
                  </th>
                  <th scope="col" className={`px-1 pb-1.5 text-right font-medium max-sm:hidden ${compact ? "hidden" : ""}`}>
                    Utfall
                  </th>
                  <th scope="col" className="pb-1.5 pl-1 text-right font-medium whitespace-nowrap">
                    Ny budget
                  </th>
                </tr>
              </thead>
              <tbody>
                {own.map((r) => {
                  const keep = !!state.keep[r.id];
                  const after = state.change ? kr(state.amount[r.id] ?? "") : r.budget;
                  const change = keep ? budgetChange(r.budget, after) : "";
                  return (
                    <tr key={r.id} className={`border-t border-border ${keep ? "" : "text-muted"}`}>
                      <td className="py-1.5">
                        <input
                          type="checkbox"
                          checked={keep}
                          onChange={() => set({ keep: { ...state.keep, [r.id]: !keep } })}
                          aria-label={`${r.name} följer med`}
                          className="size-4 accent-[var(--primary)]"
                        />
                      </td>
                      <td className={`py-1.5 ${keep ? "" : "line-through"}`}>{r.name}</td>
                      <td className="num px-1 py-1.5 text-right whitespace-nowrap text-muted">{kronor(r.budget).replace(" kr", "")}</td>
                      <td className={`num px-1 py-1.5 text-right whitespace-nowrap text-muted max-sm:hidden ${compact ? "hidden" : ""}`}>
                        {r.actual === null ? "–" : kronor(r.actual).replace(" kr", "")}
                      </td>
                      <td className="py-1.5 pl-1 text-right">
                        {!keep ? (
                          <span className="text-xs">Följer inte med</span>
                        ) : state.change ? (
                          <span className="flex items-center justify-end gap-1.5">
                            {change && (
                              <span className={`num text-xs whitespace-nowrap ${change.startsWith("+") ? "text-primary-ink" : "text-danger"}`}>{change}</span>
                            )}
                            <input
                              value={state.amount[r.id] ?? ""}
                              onChange={(e) =>
                                set({
                                  amount: {
                                    ...state.amount,
                                    [r.id]: e.target.value,
                                  },
                                })
                              }
                              inputMode="numeric"
                              aria-label={`${r.name}, ny budget`}
                              className="num min-h-8 w-24 rounded-md border border-border bg-surface px-2 text-right text-sm focus-visible:outline-2 focus-visible:outline-primary-ink"
                            />
                          </span>
                        ) : (
                          <span className="num whitespace-nowrap">{kronor(r.budget).replace(" kr", "")}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          );
        })}
      </div>
      <p className="num flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-surface-muted px-3 py-2 text-sm">
        <span>
          {carry.length} av {rows.length} rader
        </span>
        <span>Intäkter {kronor(income)}</span>
        <span>Kostnader {kronor(expense)}</span>
        <span className={`font-semibold ${income - expense >= 0 ? "text-primary-ink" : "text-danger"}`}>
          Resultat {kronor(income - expense, { sign: true })}
        </span>
      </p>
      <p className="text-xs text-muted">Utfallet följer inte med. Under året fylls det på med poster, så att varje krona går att följa.</p>
    </div>
  );
}

/** Ekonomi's start of a year that has no budget yet, when last year had one. */
export function StartFromLastYear({
  clubId,
  year,
  label,
  previousLabel,
  rows,
}: {
  clubId: string;
  year: number;
  label: string;
  previousLabel: string;
  rows: CarryRow[];
}) {
  const [state, setState] = useState(() => initialCarry(rows));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const carry = carryOf(rows, state);
  const go = (what: BudgetCarry | "template") =>
    start(async () => {
      setError(null);
      const message = await startBudgetFrom(clubId, year, what).catch(() => "Det gick inte att spara. Försök igen.");
      if (message) setError(message);
    });

  if (rows.length === 0)
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl bg-surface-muted p-4 text-sm">
        <p className="max-w-prose">Ingen budget för {label} ännu. Börja med de rader en förening brukar ha och ändra dem så de passar er.</p>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => go("template")}
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {pending ? "Lägger upp …" : "Lägg upp budgeten"}
        </button>
      </div>
    );

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <p className="max-w-prose text-sm">
        Ingen budget för {label} ännu. Välj vilka intäkter och kostnader från {previousLabel} som följer med, och om beloppen ska vara samma eller ändras.
      </p>
      <CarryPicker rows={rows} previousLabel={previousLabel} state={state} onChange={setState} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || carry.length === 0}
          onClick={() => go(carry)}
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {pending ? "Lägger upp …" : `Lägg upp budgeten för ${label}`}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => go("template")}
          className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          Börja från mallen i stället
        </button>
      </div>
    </div>
  );
}
