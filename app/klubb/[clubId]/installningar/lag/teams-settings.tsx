"use client";

import { useState, useTransition } from "react";
import { GAME_FORMATS } from "@/lib/onboarding/defaults";
import { AGE_GROUPS, cleanTeamNames, SENIOR_TEAMS, suggestedFormat } from "@/lib/teams/age-groups";
import { addTeams, orderTeams, setAllTeams, setTeamAccess, updateTeam, type ActionResult } from "./actions";

export type SettingsTeam = {
  id: string;
  name: string;
  gameFormat: number;
  hasMinors: boolean;
  /** Has players under 18 and the guardians' information is not confirmed yet. */
  guardianPending: boolean;
  players: number;
};
export type AccessMember = {
  userId: string;
  name: string;
  roleName: string | null;
  isAdmin: boolean;
  isMe: boolean;
  allTeams: boolean;
  access: Record<string, "member" | "viewer">;
};

const input =
  "min-h-11 rounded-lg border border-border bg-surface px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const smallButton =
  "inline-flex size-11 items-center justify-center rounded-lg border border-border text-sm hover:bg-surface-muted disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary-ink";
const chip =
  "min-h-11 rounded-full border border-border px-3 text-sm aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary-ink";

const LEVEL_LABELS = { member: "Arbetar", viewer: "Tittar", none: "–" } as const;

export function TeamsSettings({ clubId, teams, members }: { clubId: string; teams: SettingsTeam[]; members: AccessMember[] }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ActionResult>, after?: () => void) => {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setMessage({ ok: false, text: result.message });
      else {
        if (result.message) setMessage({ ok: true, text: result.message });
        after?.();
      }
    });
  };

  const move = (index: number, by: -1 | 1) => {
    const ids = teams.map((t) => t.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id);
    run(() => orderTeams(clubId, ids));
  };

  return (
    <div className="flex flex-col gap-6">
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`rounded-lg border p-3 text-sm ${message.ok ? "border-primary/40 bg-primary/10" : "border-danger/40 bg-danger/10"}`}
        >
          {message.text}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card p-4" aria-labelledby="teams-heading">
          <h2 id="teams-heading" className="text-lg font-semibold">
            Föreningens lag
          </h2>
          <p className="mt-1 text-sm text-muted">Överst är det lag som visas först. Flytta med pilarna.</p>
          <ol className="mt-3 flex flex-col divide-y divide-border" data-testid="team-order">
            {teams.map((team, i) => (
              <TeamRow
                key={team.id}
                clubId={clubId}
                team={team}
                first={i === 0}
                last={i === teams.length - 1}
                pending={pending}
                onMove={(by) => move(i, by)}
                run={run}
              />
            ))}
          </ol>
        </section>

        <AddTeams clubId={clubId} teams={teams} pending={pending} run={run} />
      </div>

      <section className="card p-4" aria-labelledby="access-heading">
        <h2 id="access-heading" className="text-lg font-semibold">
          Vem når vilket lag
        </h2>
        <p className="mt-1 max-w-prose text-sm text-muted">
          <strong>Arbetar</strong> betyder att personen jobbar i laget med sin roll. <strong>Tittar</strong> betyder att personen
          kan läsa allt men inte ändra något, till exempel när A-lagets tränare vill följa U19. Admins når alltid alla lag.
          Spärren gäller i databasen, inte bara i menyn.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-sm" data-testid="access-table">
            <thead>
              <tr>
                <th scope="col" className="p-2 text-left">
                  Person
                </th>
                <th scope="col" className="p-2 text-center">
                  Alla lag
                </th>
                {teams.map((team) => (
                  <th key={team.id} scope="col" className="p-2 text-center font-semibold whitespace-nowrap">
                    {team.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.userId} className="border-t border-border">
                  <th scope="row" className="p-2 text-left font-normal">
                    <span className="font-medium">{m.name}</span>
                    <span className="block text-xs text-muted">{m.isAdmin ? "Admin" : (m.roleName ?? "Ingen roll")}</span>
                  </th>
                  <td className="p-1 text-center">
                    <input
                      type="checkbox"
                      checked={m.isAdmin || m.allTeams}
                      disabled={m.isAdmin || pending}
                      title={m.isAdmin ? "Admins når alltid alla lag" : undefined}
                      aria-label={`${m.name} når alla lag`}
                      onChange={(e) => run(() => setAllTeams(clubId, m.userId, e.target.checked))}
                      className="h-5 w-5 accent-[var(--primary)]"
                    />
                  </td>
                  {teams.map((team) => {
                    const fixed = m.isAdmin || m.allTeams;
                    const level = (fixed ? "member" : (m.access[team.id] ?? "none")) as keyof typeof LEVEL_LABELS;
                    return (
                      <td key={team.id} className="p-1 text-center">
                        <select
                          value={level}
                          disabled={fixed || pending}
                          aria-label={`${m.name} i ${team.name}`}
                          onChange={(e) => {
                            const value = e.target.value;
                            run(() => setTeamAccess(clubId, m.userId, team.id, value === "none" ? null : (value as "member" | "viewer")));
                          }}
                          className={`${input} w-28 disabled:opacity-60 ${level === "none" ? "text-muted" : level === "viewer" ? "text-sky-700 dark:text-sky-300" : "font-semibold"}`}
                        >
                          <option value="member">{LEVEL_LABELS.member}</option>
                          <option value="viewer">{LEVEL_LABELS.viewer}</option>
                          <option value="none">{LEVEL_LABELS.none}</option>
                        </select>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function TeamRow({
  clubId,
  team,
  first,
  last,
  pending,
  onMove,
  run,
}: {
  clubId: string;
  team: SettingsTeam;
  first: boolean;
  last: boolean;
  pending: boolean;
  onMove: (by: -1 | 1) => void;
  run: (action: () => Promise<ActionResult>, after?: () => void) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(team.name);
  const [format, setFormat] = useState(team.gameFormat);
  const [minors, setMinors] = useState(team.hasMinors);

  if (editing) {
    return (
      <li className="flex flex-wrap items-end gap-2 py-2">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          Namn
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Spelform
          <select value={format} onChange={(e) => setFormat(Number(e.target.value))} className={input}>
            {GAME_FORMATS.map((f) => (
              <option key={f} value={f}>
                {f} mot {f}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={minors} onChange={(e) => setMinors(e.target.checked)} className="h-5 w-5 accent-[var(--primary)]" />
          Spelare under 18
        </label>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => updateTeam(clubId, team.id, { name, gameFormat: format, hasMinors: minors }), () => setEditing(false))}
          className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-on-primary disabled:opacity-50"
        >
          Spara
        </button>
        <button type="button" onClick={() => setEditing(false)} className="min-h-11 px-3 text-sm underline">
          Avbryt
        </button>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-2 py-2">
      <button type="button" disabled={first || pending} onClick={() => onMove(-1)} aria-label={`Flytta upp ${team.name}`} className={smallButton}>
        ↑
      </button>
      <button type="button" disabled={last || pending} onClick={() => onMove(1)} aria-label={`Flytta ner ${team.name}`} className={smallButton}>
        ↓
      </button>
      <div className="min-w-0 flex-1 pl-1">
        <p className="truncate font-semibold">{team.name}</p>
        <p className="text-xs text-muted">
          {team.gameFormat} mot {team.gameFormat} · {team.players} spelare
          {team.hasMinors && " · spelare under 18"}
        </p>
        {team.guardianPending && (
          <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
            Informationen till vårdnadshavarna är inte bekräftad. Byt till laget och gå till Data och integritet.
          </p>
        )}
      </div>
      <button type="button" onClick={() => setEditing(true)} className="min-h-11 rounded-lg px-3 text-sm font-medium text-primary-ink hover:bg-surface-muted">
        Ändra
      </button>
    </li>
  );
}

function AddTeams({
  clubId,
  teams,
  pending,
  run,
}: {
  clubId: string;
  teams: SettingsTeam[];
  pending: boolean;
  run: (action: () => Promise<ActionResult>, after?: () => void) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [copyFrom, setCopyFrom] = useState<string>(teams[0]?.id ?? "");
  const existing = new Set(teams.map((t) => t.name.toLowerCase()));
  const names = cleanTeamNames([...picked, ...own.split(",")], teams.map((t) => t.name));

  const toggle = (name: string) => setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));
  const range = (from: string, to: string) => {
    const a = AGE_GROUPS.indexOf(from as (typeof AGE_GROUPS)[number]);
    const b = AGE_GROUPS.indexOf(to as (typeof AGE_GROUPS)[number]);
    const [lo, hi] = a < b ? [a, b] : [b, a];
    setPicked((p) => [...new Set([...p, ...AGE_GROUPS.slice(lo, hi + 1).filter((n) => !existing.has(n.toLowerCase()))])]);
  };

  return (
    <section className="card p-4" aria-labelledby="add-heading">
      <h2 id="add-heading" className="text-lg font-semibold">
        Lägg till lag
      </h2>
      <p className="mt-1 text-sm text-muted">Tryck på de lag föreningen har. Spelformen och om laget har spelare under 18 föreslås efter åldern.</p>

      <fieldset className="mt-3">
        <legend className="text-sm font-medium">Seniorlag</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {SENIOR_TEAMS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={picked.includes(name)}
              disabled={existing.has(name.toLowerCase())}
              onClick={() => toggle(name)}
              className={chip}
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-3">
        <legend className="text-sm font-medium">Åldersgrupper</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {AGE_GROUPS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={picked.includes(name)}
              disabled={existing.has(name.toLowerCase())}
              onClick={() => toggle(name)}
              className={chip}
              title={`${suggestedFormat(name)} mot ${suggestedFormat(name)}`}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5 text-sm">
          <span className="self-center text-muted">Snabbval:</span>
          <button type="button" onClick={() => range("U19", "U15")} className={chip}>
            U15–U19
          </button>
          <button type="button" onClick={() => range("U14", "U12")} className={chip}>
            U12–U14
          </button>
          <button type="button" onClick={() => range("U11", "U8")} className={chip}>
            U8–U11
          </button>
        </div>
      </fieldset>

      <label className="mt-3 flex flex-col gap-1 text-sm font-medium">
        Eget namn
        <input
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          placeholder="Till exempel P15 Blå, F13 eller Utveckling"
          className={`${input} font-normal`}
        />
        <span className="text-xs font-normal text-muted">Flera namn? Skilj dem med komma.</span>
      </label>

      {teams.length > 0 && (
        <label className="mt-3 flex flex-col gap-1 text-sm font-medium">
          Börja från
          <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} className={`${input} w-full min-w-0 font-normal`}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}s identitet, kravprofil och bedömning
              </option>
            ))}
            <option value="">Appens standard (tom identitet)</option>
          </select>
          <span className="text-xs font-normal text-muted">
            Så får alla lag samma röda tråd. Dolda rader i identiteten och styrelsens mål följer inte med.
          </span>
        </label>
      )}

      <button
        type="button"
        disabled={pending || names.length === 0}
        onClick={() =>
          run(
            () => addTeams(clubId, names, copyFrom || null),
            () => {
              setPicked([]);
              setOwn("");
            },
          )
        }
        className="mt-4 min-h-11 w-full rounded-lg bg-primary px-4 font-semibold text-on-primary disabled:opacity-50"
        data-testid="add-teams"
      >
        {names.length === 0 ? "Välj lag att lägga till" : names.length === 1 ? `Lägg till ${names[0]}` : `Lägg till ${names.length} lag`}
      </button>
    </section>
  );
}
