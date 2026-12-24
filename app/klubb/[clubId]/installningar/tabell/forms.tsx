"use client";

import { useActionState, useState } from "react";
import { removeFogisKey, saveFogisKey, saveFogisTeam, saveShownTables, setTableShown, type TableSettingsState } from "./actions";

const BUTTON =
  "inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const SECONDARY =
  "inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink";

function Status({ state, pending }: { state: TableSettingsState; pending: boolean }) {
  if (pending || state.status === "idle") return <p role="status" className="sr-only" />;
  return (
    <p role={state.status === "error" ? "alert" : "status"} className={`text-sm font-medium ${state.status === "error" ? "text-danger" : "text-primary-ink"}`}>
      {state.status === "saved" ? `✓ ${state.message ?? "Sparat."}` : state.message}
    </p>
  );
}

export function ShownSwitch({ clubId, on, label, hint }: { clubId: string; on: boolean; label: string; hint: string }) {
  const [state, action, pending] = useActionState<TableSettingsState, FormData>(setTableShown.bind(null, clubId), { status: "idle" });
  const [checked, setChecked] = useState(on);
  return (
    <form action={action} className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="font-semibold" id="table-shown-label">
          {label}
        </p>
        <p className="text-sm text-muted">{hint}</p>
        <Status state={state} pending={pending} />
      </div>
      <button
        type="submit"
        name="on"
        value={String(!checked)}
        role="switch"
        aria-checked={checked}
        aria-labelledby="table-shown-label"
        disabled={pending}
        onClick={() => setChecked((c) => !c)}
        className={`relative h-11 w-16 shrink-0 rounded-full p-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink`}
      >
        <span className={`block h-6 w-11 rounded-full transition-colors ${checked ? "bg-primary" : "bg-border"}`}>
          <span className={`block size-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[1.375rem]" : "translate-x-0.5"}`} />
        </span>
      </button>
    </form>
  );
}

export function KeyForm({
  clubId,
  hint,
  copy,
}: {
  clubId: string;
  /** The saved key's last four characters, when there is one. */
  hint: string | null;
  copy: { label: string; placeholder: string; test: string; testing: string; saved: string; remove: string; note: string };
}) {
  const [state, action, pending] = useActionState<TableSettingsState, FormData>(saveFogisKey.bind(null, clubId), { status: "idle" });
  return (
    <div className="flex flex-col gap-2">
      <form action={action} className="flex flex-col gap-2">
        <label htmlFor="fogis-key" className="text-sm font-semibold">
          {copy.label}
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="fogis-key"
            name="key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={hint ? `•••• •••• ${hint}` : copy.placeholder}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 font-mono text-sm"
            required
          />
          <button type="submit" disabled={pending} className={BUTTON}>
            {pending ? copy.testing : copy.test}
          </button>
        </div>
        <Status state={state} pending={pending} />
        {hint && state.status === "idle" && <p className="text-sm font-medium text-primary-ink">✓ {copy.saved.replace("{hint}", hint)}</p>}
      </form>
      <p className="text-xs text-muted">{copy.note}</p>
      {hint && (
        <form action={removeFogisKey.bind(null, clubId)}>
          <button type="submit" className="inline-flex min-h-11 items-center text-sm text-danger underline">
            {copy.remove}
          </button>
        </form>
      )}
    </div>
  );
}

export function TeamForm({
  clubId,
  teamId,
  teamName,
  current,
  options,
  copy,
}: {
  clubId: string;
  teamId: string;
  teamName: string;
  current: number | null;
  options: { id: number; name: string }[];
  copy: { label: string; none: string; save: string; saving: string };
}) {
  const [state, action, pending] = useActionState<TableSettingsState, FormData>(saveFogisTeam.bind(null, clubId, teamId), { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor={`fogis-team-${teamId}`} className="text-sm font-semibold">
        {copy.label.replace("{team}", teamName)}
      </label>
      <div className="flex flex-wrap gap-2">
        <select
          id={`fogis-team-${teamId}`}
          name="fogisTeamId"
          defaultValue={current ?? ""}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-sm"
        >
          <option value="">{copy.none}</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending} className={SECONDARY}>
          {pending ? copy.saving : copy.save}
        </button>
      </div>
      <Status state={state} pending={pending} />
    </form>
  );
}

export function ShownTablesForm({
  clubId,
  tables,
  copy,
}: {
  clubId: string;
  tables: { id: string; name: string; detail: string; shown: boolean }[];
  copy: { save: string; saving: string };
}) {
  const [state, action, pending] = useActionState<TableSettingsState, FormData>(saveShownTables.bind(null, clubId), { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-1">
      {tables.map((table) => (
        <label key={table.id} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border/60 py-1 text-sm">
          <input type="hidden" name="table" value={table.id} />
          <input type="checkbox" name="shown" value={table.id} defaultChecked={table.shown} className="size-5 accent-[var(--primary)]" />
          <span className="min-w-0 flex-1 font-medium">{table.name}</span>
          <span className="text-xs text-muted">{table.detail}</span>
        </label>
      ))}
      <div className="mt-2 flex items-center gap-3">
        <button type="submit" disabled={pending} className={BUTTON}>
          {pending ? copy.saving : copy.save}
        </button>
        <Status state={state} pending={pending} />
      </div>
    </form>
  );
}
