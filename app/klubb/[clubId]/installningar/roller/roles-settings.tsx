"use client";

import { useState, useTransition } from "react";
import type { Staff } from "@/lib/playing-idea/data";
import {
  canWritePart,
  PART_LABELS,
  IDEA_PARTS,
  STAFF_AREA_LABELS,
  STAFF_AREAS,
  STAFF_LEVEL_LABELS,
  STAFF_LEVELS,
  STAFF_ROLE_DESCRIPTIONS,
  type StaffRole,
} from "@/lib/playing-idea/staff";
import { deleteRole, saveRole, setMayRestrict, setMemberExtraRole, setMemberRole, setPermission, setRule } from "./actions";

const card = "card p-4";
const input =
  "min-h-11 rounded-lg border border-border bg-surface px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

type Result = { ok: true } | { ok: false; message: string };

export function RolesSettings({
  clubId,
  staff,
  confirmers,
  boardReaders = [],
}: {
  clubId: string;
  staff: Staff;
  confirmers: string[];
  /** Roles outside the board that may read Styrelse; the board's own roles always may. */
  boardReaders?: string[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<Result>) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.message);
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}

      <section className={card} aria-labelledby="people">
        <h2 id="people" className="text-lg font-semibold">
          Klubbens personer
        </h2>
        <p className="mt-1 max-w-prose text-sm text-muted">
          En person kan ha flera roller, till exempel huvudtränare och styrelseledamot. Huvudrollen styr hur Hem ser ut. Med fler roller får
          personen allt som varje roll får göra och se, och menyn visar sidorna för alla rollerna.
        </p>
        <ul className="mt-2 flex flex-col divide-y divide-border">
          {staff.members.map((m) => {
            const extras = staff.roles.filter((r) => m.extraRoleIds.includes(r.id));
            const addable = staff.roles.filter((r) => r.id !== m.roleId && !m.extraRoleIds.includes(r.id));
            return (
              <li key={m.userId} className="flex flex-col gap-2 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">{m.name}</span>
                    {m.isAdmin && <span className="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold">Admin</span>}
                  </span>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted" aria-hidden="true">
                      Huvudroll
                    </span>
                    <label className="sr-only" htmlFor={`main-role-${m.userId}`}>
                      Roll för {m.name}
                    </label>
                    <select
                      id={`main-role-${m.userId}`}
                      value={m.roleId ?? ""}
                      disabled={pending}
                      onChange={(e) => run(() => setMemberRole(clubId, m.userId, e.target.value || null))}
                      className={input}
                    >
                      <option value="">Ingen roll</option>
                      {staff.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {(m.roleId || extras.length > 0) && (
                  <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
                    {extras.map((r) => (
                      <span key={r.id} className="inline-flex items-center gap-1 rounded-full bg-surface-muted py-0.5 pl-3 text-sm">
                        {r.name}
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => run(() => setMemberExtraRole(clubId, m.userId, r.id, false))}
                          className="inline-flex size-11 items-center justify-center rounded-full text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
                          aria-label={`Ta bort rollen ${r.name} för ${m.name}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    {addable.length > 0 && (
                      <label className="flex items-center gap-2">
                        <span className="sr-only">Lägg till en roll för {m.name}</span>
                        <select
                          value=""
                          disabled={pending}
                          onChange={(e) => e.target.value && run(() => setMemberExtraRole(clubId, m.userId, e.target.value, true))}
                          className={`${input} text-muted`}
                        >
                          <option value="">+ Lägg till roll</option>
                          {addable.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={card} aria-labelledby="matrix">
        <h2 id="matrix" className="text-lg font-semibold">
          Vem ser vad i identiteten
        </h2>
        <p className="mt-1 max-w-prose text-sm text-muted">
          Bocka i vilka roller som får läsa varje del av identiteten. Den som fyller i en del ser den alltid (grå bock).
        </p>
        <p className="mt-2 max-w-prose text-sm text-muted">
          <span className="font-medium text-foreground">Får gömma enskilda svar:</span> med en bock här kan den som fyller i delen
          välja att ett visst svar bara syns för roller på samma nivå eller högre, även om fler roller är ibockade här. Nivåerna är
          styrelsen högst, sedan sportchef och rekryteringsteam, sedan övriga. Bara de två översta nivåerna kan gömma svar. Till exempel kan styrelsen skriva ett mål om ekonomin som tränarna inte ser. Övriga svar
          syns som vanligt. Spärren gäller i databasen, inte bara på skärmen.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-sm sm:table-fixed">
            <thead>
              <tr>
                <th scope="col" className="p-2 text-left sm:w-40">
                  Del
                </th>
                {staff.roles.map((r) => (
                  <th key={r.id} scope="col" className="p-1 text-center align-bottom text-xs leading-tight font-semibold hyphens-auto [overflow-wrap:anywhere]">
                    {r.name}
                  </th>
                ))}
                <th scope="col" className="p-1 text-center align-bottom text-xs leading-tight hyphens-auto">
                  Får gömma enskilda svar
                </th>
              </tr>
            </thead>
            <tbody>
              {IDEA_PARTS.map((part) => (
                <tr key={part} className="border-t border-border">
                  <th scope="row" className="p-2 text-left font-medium">
                    {PART_LABELS[part]}
                  </th>
                  {staff.roles.map((r) => {
                    const writer = canWritePart(r.area, part);
                    const checked = writer || staff.rules[part].includes(r.id);
                    return (
                      <td key={r.id} className="p-1 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={writer || pending}
                          title={writer ? "Fyller i delen och ser den alltid" : undefined}
                          aria-label={`${r.name} ser ${PART_LABELS[part]}`}
                          onChange={(e) => run(() => setRule(clubId, part, r.id, e.target.checked))}
                          className="h-5 w-5 accent-[var(--primary)]"
                        />
                      </td>
                    );
                  })}
                  <td className="p-1 text-center">
                    <input
                      type="checkbox"
                      checked={staff.mayRestrict[part]}
                      disabled={pending}
                      aria-label={`${PART_LABELS[part]}: får gömma enskilda svar`}
                      onChange={(e) => run(() => setMayRestrict(clubId, part, e.target.checked))}
                      className="h-5 w-5 accent-[var(--primary)]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={card} aria-labelledby="permissions">
        <h2 id="permissions" className="text-lg font-semibold">
          Vem får göra vad
        </h2>
        <p className="mt-1 max-w-prose text-sm text-muted">
          Bocka i vilka roller som får göra det. Att fastställa truppen är att markera vilka spelare som är kvar inför seriestarten,
          och admins får alltid. Styrelsens del (möten, beslut och årshjul) läser bara styrelsen, om ni inte bockar i fler roller
          här. De ser inte det som är märkt bara styrelsen, och aldrig ekonomin. Att vara admin räcker inte.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-sm sm:table-fixed">
            <thead>
              <tr>
                <th scope="col" className="p-2 text-left sm:w-40">
                  Uppgift
                </th>
                {staff.roles.map((r) => (
                  <th key={r.id} scope="col" className="p-1 text-center align-bottom text-xs leading-tight font-semibold hyphens-auto [overflow-wrap:anywhere]">
                    {r.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-border">
                <th scope="row" className="min-w-44 p-2 text-left font-medium sm:min-w-0">
                  Fastställa truppen
                </th>
                {staff.roles.map((r) => (
                  <td key={r.id} className="p-1 text-center">
                    <input
                      type="checkbox"
                      checked={confirmers.includes(r.id)}
                      disabled={pending}
                      aria-label={`${r.name} får fastställa truppen`}
                      onChange={(e) => run(() => setPermission(clubId, "confirm_squad", r.id, e.target.checked))}
                      className="h-5 w-5 accent-[var(--primary)]"
                    />
                  </td>
                ))}
              </tr>
              <tr className="border-t border-border">
                <th scope="row" className="min-w-44 p-2 text-left font-medium sm:min-w-0">
                  Läsa styrelsens del
                </th>
                {staff.roles.map((r) => (
                  <td key={r.id} className="p-1 text-center">
                    <input
                      type="checkbox"
                      checked={r.area === "board" || boardReaders.includes(r.id)}
                      disabled={pending || r.area === "board"}
                      aria-label={`${r.name} får läsa styrelsens del`}
                      onChange={(e) => run(() => setPermission(clubId, "read_board", r.id, e.target.checked))}
                      className="h-5 w-5 accent-[var(--primary)]"
                    />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={card} aria-labelledby="roles">
        <h2 id="roles" className="text-lg font-semibold">
          Roller
        </h2>
        <p className="mt-1 max-w-prose text-sm text-muted">
          Nivå 1 är högst. Området bestämmer vilken del av identiteten rollen fyller i. De inbyggda rollerna kan byta namn, och ni kan
          lägga till egna.
        </p>
        <ul className="mt-2 flex flex-col divide-y divide-border">
          {staff.roles.map((role) => (
            <RoleRow key={role.id} role={role} pending={pending} onSave={(r) => run(() => saveRole(clubId, r))} onDelete={() => run(() => deleteRole(clubId, role.id))} />
          ))}
        </ul>
        <NewRole pending={pending} onAdd={(r) => run(() => saveRole(clubId, r))} />
      </section>
    </div>
  );
}

function RoleRow({
  role,
  pending,
  onSave,
  onDelete,
}: {
  role: StaffRole;
  pending: boolean;
  onSave: (r: { id: string; name: string; level: number; area: string }) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(role.name);
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-col text-sm">
          <span className="sr-only">Namn</span>
          <input
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() !== role.name && onSave({ id: role.id, name, level: role.level, area: role.area })}
            className={`${input} font-medium`}
          />
        </label>
        <label className="text-sm">
          <span className="sr-only">Nivå för {role.name}</span>
          <select
            value={role.level}
            disabled={pending}
            onChange={(e) => onSave({ id: role.id, name: role.name, level: Number(e.target.value), area: role.area })}
            className={input}
          >
            {STAFF_LEVELS.map((l) => (
              <option key={l} value={l}>
                {STAFF_LEVEL_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="sr-only">Område för {role.name}</span>
          <select
            value={role.area}
            disabled={pending}
            onChange={(e) => onSave({ id: role.id, name: role.name, level: role.level, area: e.target.value })}
            className={input}
          >
            {STAFF_AREAS.map((a) => (
              <option key={a} value={a}>
                {STAFF_AREA_LABELS[a]}
              </option>
            ))}
          </select>
        </label>
        {!role.key && (
          <button type="button" disabled={pending} onClick={onDelete} className="min-h-11 px-2 text-sm font-semibold text-danger underline">
            Ta bort
          </button>
        )}
      </div>
      {role.key && STAFF_ROLE_DESCRIPTIONS[role.key] && <p className="text-sm text-muted">{STAFF_ROLE_DESCRIPTIONS[role.key]}</p>}
    </li>
  );
}

function NewRole({ pending, onAdd }: { pending: boolean; onAdd: (r: { name: string; level: number; area: string }) => void }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState(3);
  const [area, setArea] = useState("other");
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd({ name, level, area });
        setName("");
      }}
    >
      <label className="flex flex-col text-sm">
        <span className="font-medium">Ny roll</span>
        <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Till exempel Videoanalytiker" className={input} />
      </label>
      <label className="flex flex-col text-sm">
        <span className="font-medium">Nivå</span>
        <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className={input}>
          {STAFF_LEVELS.map((l) => (
            <option key={l} value={l}>
              {STAFF_LEVEL_LABELS[l]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col text-sm">
        <span className="font-medium">Område</span>
        <select value={area} onChange={(e) => setArea(e.target.value)} className={input}>
          {STAFF_AREAS.map((a) => (
            <option key={a} value={a}>
              {STAFF_AREA_LABELS[a]}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={pending || !name.trim()}
        className="min-h-11 rounded-lg border border-dashed border-border px-4 font-medium hover:bg-surface-muted disabled:opacity-50"
      >
        Lägg till roll
      </button>
    </form>
  );
}
