"use client";

import { forwardRef, useState, useTransition, type ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import {
  ABSENCE_LABELS,
  ABSENCE_REASONS,
  isCurrent,
  type Absence,
  type AbsenceReason,
} from "@/lib/staff-tabs/absences";
import {
  buttonPrimary,
  buttonSecondary,
  card,
  input,
  label,
  segment,
  segments,
} from "../../spelide/ui";
import { deleteAbsence, saveAbsence } from "../actions";
import { shortDate, todayIso } from "./dates";

// Frånvaro (TJ, 2026-12-26): a player can be away for a holiday, studies,
// work or otherwise busy, not only an injury. Coaches, the sporting
// director and admins add it; every leader sees it on Hem's Tillgänglighet.

export const AbsencePanel = forwardRef<
  HTMLElement,
  {
    clubId: string;
    canEdit: boolean;
    players: { id: string; name: string }[];
    absences: Absence[];
    /**
     * The player picked in the list beside it (Fys › Tillgänglighet): the card
     * is for that player only, and with none picked it lists every absence.
     * Left out (Trupp › Frånvaro), the card has its own player list.
     */
    selected?: string | null;
    /** More for the "i" (what the statuses mean). */
    info?: ReactNode;
  }
>(function AbsencePanel(
  { clubId, canEdit, players, absences, selected, info },
  ref,
) {
  const today = todayIso();
  const picked = selected !== undefined;
  const [ownPlayerId, setPlayerId] = useState("");
  const playerId = picked ? (selected ?? "") : ownPlayerId;
  const [reason, setReason] = useState<AbsenceReason>("vacation");
  const [fromOn, setFromOn] = useState(today);
  const [untilOn, setUntilOn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const names = new Map(players.map((p) => [p.id, p.name]));

  function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const result = await saveAbsence(clubId, {
        playerId,
        reason,
        fromOn,
        untilOn: untilOn || null,
      });
      if (!result.ok) return setError(result.message);
      if (!picked) setPlayerId("");
      setUntilOn("");
    });
  }

  function remove(id: string) {
    setError(null);
    start(async () => {
      const result = await deleteAbsence(clubId, id);
      if (!result.ok) setError(result.message);
    });
  }

  const when = (a: Absence) =>
    a.untilOn
      ? a.fromOn === a.untilOn
        ? shortDate(a.fromOn)
        : `${shortDate(a.fromOn)} – ${shortDate(a.untilOn)}`
      : isCurrent(a, today)
        ? `från ${shortDate(a.fromOn)}, tills vidare`
        : `från ${shortDate(a.fromOn)}`;

  const shown =
    picked && selected
      ? absences.filter((a) => a.playerId === selected)
      : absences;
  const showForm =
    canEdit && players.length > 0 && (!picked || Boolean(selected));

  return (
    <section
      ref={ref}
      aria-labelledby="absences"
      className={`${card} scroll-mt-4`}
    >
      <div className="flex items-center gap-2">
        <h2 id="absences" className="min-w-0 truncate text-lg font-semibold">
          {picked && selected
            ? `Frånvaro · ${names.get(selected) ?? "Spelare"}`
            : "Frånvaro"}
        </h2>
        <InfoTip label="Om frånvaro">
          {picked && (
            <p>
              Tryck på en spelare i listan, eller på Ej spelbar eller Begränsad,
              för att lägga in frånvaro.
            </p>
          )}
          <p>
            Semester, plugg, jobb eller annat som gör att en spelare inte kan
            vara med. Skälet syns för alla ledare på Hem. Tränare, sportchef och
            admins lägger in det.
          </p>
          {info}
        </InfoTip>
      </div>
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
      {showForm && (
        <form onSubmit={add} className="mt-2 flex flex-col gap-3">
          {!picked && (
            <label className={`${label} flex flex-col gap-1`}>
              Spelare
              <select
                className={input}
                required
                value={playerId}
                onChange={(e) => setPlayerId(e.target.value)}
              >
                <option value="">Välj spelare</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div role="group" aria-label="Skäl" className={segments}>
            {ABSENCE_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                className={segment}
                aria-pressed={reason === r}
                onClick={() => setReason(r)}
              >
                {ABSENCE_LABELS[r]}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={`${label} flex flex-col gap-1`}>
              Första dagen
              <input
                type="date"
                className={input}
                required
                value={fromOn}
                onChange={(e) => setFromOn(e.target.value)}
              />
            </label>
            <label className={`${label} flex flex-col gap-1`}>
              Sista dagen
              <input
                type="date"
                className={input}
                value={untilOn}
                min={fromOn}
                onChange={(e) => setUntilOn(e.target.value)}
              />
            </label>
          </div>
          <button
            type="submit"
            className={`${buttonPrimary} self-start`}
            disabled={pending || !playerId}
          >
            Lägg till frånvaro
          </button>
        </form>
      )}
      {shown.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Ingen frånvaro inlagd.</p>
      ) : (
        <ul
          className="mt-3 divide-y divide-border"
          aria-label="Inlagd frånvaro"
        >
          {shown.map((a) => (
            <li
              key={a.id}
              className="flex min-h-11 items-center gap-2 py-1 text-sm"
            >
              <span
                className={`size-2 shrink-0 rounded-full ${isCurrent(a, today) ? "bg-scale-low" : "bg-surface-muted"}`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">
                  {names.get(a.playerId) ?? "Spelare"}
                </span>
                <span className="text-muted">
                  {" "}
                  · {ABSENCE_LABELS[a.reason]} · {when(a)}
                </span>
              </span>
              {canEdit && (
                <button
                  type="button"
                  className={buttonSecondary}
                  disabled={pending}
                  onClick={() => remove(a.id)}
                  aria-label={`Ta bort frånvaro för ${names.get(a.playerId) ?? "spelaren"}`}
                >
                  Ta bort
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});
