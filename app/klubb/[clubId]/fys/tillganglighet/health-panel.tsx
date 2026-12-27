"use client";

import { InfoTip } from "@/components/info-tip";
import { useState, useTransition } from "react";
import type { PlayerInjury } from "@/lib/staff-tabs/data";
import {
  addDays,
  formatDays,
  INJURY_SOURCES,
  INJURY_TYPES,
  injuryLabel,
  injuryType,
  OTHER_TYPE,
  SIDE_LABELS,
  type InjuryKind,
  type Side,
} from "@/lib/staff-tabs/injuries";
import {
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  card,
  input,
  label,
  segment,
  segments,
} from "../../spelide/ui";
import {
  deleteInjury,
  deletePlayerInjuries,
  markInjuryBack,
  saveInjury,
} from "../actions";
import { shortDate, todayIso } from "./dates";

export type HealthPlayer = {
  id: string;
  name: string;
  birthYear: number | null;
  injuries: PlayerInjury[];
};

const GROUPS = [...new Set(INJURY_TYPES.map((t) => t.group))];

export function HealthPanel({
  clubId,
  player,
}: {
  clubId: string;
  player: HealthPlayer;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<PlayerInjury | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const run = (
    fn: () => Promise<{ ok: boolean; message?: string }>,
    after?: () => void,
  ) => {
    setError(null);
    start(async () => {
      const result = await fn();
      if (!result.ok) setError(result.message ?? "Det gick inte att spara.");
      else after?.();
    });
  };

  const open = player.injuries.filter((i) => !i.backOn);
  const closed = player.injuries.filter((i) => i.backOn);

  return (
    <section aria-labelledby="health" className={`${card} flex flex-col gap-4`}>
      <h2 id="health" className="text-lg font-semibold">
        {player.name}
      </h2>
      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>

      <>
        {editing ? (
          <InjuryForm
            key={editing === "new" ? "new" : editing.id}
            injury={editing === "new" ? null : editing}
            pending={pending}
            onCancel={() => setEditing(null)}
            onSave={(values) =>
              run(
                () => saveInjury(clubId, { ...values, playerId: player.id }),
                () => setEditing(null),
              )
            }
          />
        ) : (
          <>
            {open.length === 0 ? (
              <p className="text-sm">Ingen pågående skada eller sjukdom.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {open.map((i) => (
                  <InjuryCard key={i.id} injury={i}>
                    <button
                      type="button"
                      className={buttonPrimary}
                      disabled={pending}
                      onClick={() =>
                        run(() => markInjuryBack(clubId, i.id, player.id))
                      }
                    >
                      Tillbaka i träning
                    </button>
                    <button
                      type="button"
                      className={buttonSecondary}
                      disabled={pending}
                      onClick={() => setEditing(i)}
                    >
                      Ändra
                    </button>
                  </InjuryCard>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={buttonSecondary}
                onClick={() => setEditing("new")}
              >
                Ny skada eller sjukdom
              </button>
              <InfoTip label="Om skador och sjukdom">
                <p>
                  Skador och sjukdom. Bara du och andra medicinskt ansvariga ser
                  det här.
                </p>
              </InfoTip>
            </div>
          </>
        )}

        {closed.length > 0 && !editing && (
          <div>
            <h3 className="text-sm font-semibold">Tidigare</h3>
            <ul className="mt-1 divide-y divide-border text-sm">
              {closed.map((i) => (
                <li
                  key={i.id}
                  className="flex items-center justify-between gap-2 py-1.5"
                >
                  <span>
                    {injuryLabel(i.typeKey, i.label)}
                    {i.side ? `, ${SIDE_LABELS[i.side].toLowerCase()}` : ""}
                    <span className="text-muted">
                      {" "}
                      · {shortDate(i.startedOn)}–{shortDate(i.backOn!)}
                    </span>
                  </span>
                  <button
                    type="button"
                    className={buttonDanger}
                    disabled={pending}
                    onClick={() => run(() => deleteInjury(clubId, i.id))}
                  >
                    Ta bort
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-muted">
              Raderas av sig själv 12 månader efter att spelaren kom tillbaka.
            </p>
          </div>
        )}

        {player.injuries.length > 0 && (
          <div className="border-t border-border pt-3 text-sm text-muted">
            {confirmDelete ? (
              <span className="text-foreground">
                Alla skador och sjukdomar för {player.name} raderas.{" "}
                <button
                  type="button"
                  className={buttonDanger}
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => deletePlayerInjuries(clubId, player.id),
                      () => setConfirmDelete(false),
                    )
                  }
                >
                  Ja, radera
                </button>
                <button
                  type="button"
                  className="min-h-11 px-2 underline"
                  onClick={() => setConfirmDelete(false)}
                >
                  Avbryt
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="min-h-11 underline"
                onClick={() => setConfirmDelete(true)}
              >
                Radera alla uppgifter om {player.name}s skador
              </button>
            )}
          </div>
        )}
      </>
    </section>
  );
}

function InjuryCard({
  injury,
  children,
}: {
  injury: PlayerInjury;
  children: React.ReactNode;
}) {
  const type = injuryType(injury.typeKey);
  return (
    <li className="rounded-lg border border-border p-3">
      <p className="font-semibold">
        {injuryLabel(injury.typeKey, injury.label)}
        {injury.side ? `, ${SIDE_LABELS[injury.side].toLowerCase()}` : ""}
      </p>
      <p className="text-sm text-muted">
        Sedan {shortDate(injury.startedOn)}
        {injury.expectedBack
          ? ` · tillbaka ca ${shortDate(injury.expectedBack)}`
          : " · ingen tid satt"}
        {type ? ` · brukar ta ${formatDays(type.min, type.max)}` : ""}
      </p>
      {injury.note && <p className="mt-1 text-sm">{injury.note}</p>}
      <div className="mt-2 flex flex-wrap gap-2">{children}</div>
    </li>
  );
}

type InjuryValues = {
  id: string | null;
  kind: InjuryKind;
  typeKey: string;
  label: string | null;
  side: Side | null;
  note: string | null;
  startedOn: string;
  expectedBack: string | null;
  status: "limited" | "unavailable";
};

function InjuryForm({
  injury,
  pending,
  onSave,
  onCancel,
}: {
  injury: PlayerInjury | null;
  pending: boolean;
  onSave: (values: InjuryValues) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<InjuryKind>(injury?.kind ?? "injury");
  const [typeKey, setTypeKey] = useState(injury?.typeKey ?? "");
  const [ownLabel, setOwnLabel] = useState(injury?.label ?? "");
  const [side, setSide] = useState<Side | null>(injury?.side ?? null);
  const [startedOn, setStartedOn] = useState(injury?.startedOn ?? todayIso());
  const [expectedBack, setExpectedBack] = useState(injury?.expectedBack ?? "");
  const [status, setStatus] = useState<"limited" | "unavailable">(
    "unavailable",
  );
  const [note, setNote] = useState(injury?.note ?? "");

  const type = injuryType(typeKey);
  const suggested = type ? addDays(startedOn, type.typical) : null;

  function pickType(key: string) {
    setTypeKey(key);
    const t = injuryType(key);
    if (t) {
      setExpectedBack(addDays(startedOn, t.typical));
      if (!t.sided) setSide(null);
    }
  }

  function pickStart(value: string) {
    setStartedOn(value);
    if (type && value) setExpectedBack(addDays(value, type.typical));
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          id: injury?.id ?? null,
          kind,
          typeKey,
          label: typeKey === OTHER_TYPE ? ownLabel : null,
          side: type?.sided || typeKey === OTHER_TYPE ? side : null,
          note: note || null,
          startedOn,
          expectedBack: expectedBack || null,
          status,
        });
      }}
    >
      <h3 className="font-semibold">
        {injury ? "Ändra" : "Ny skada eller sjukdom"}
      </h3>
      <div
        role="group"
        aria-label="Skada eller sjukdom"
        className={`${segments} self-start`}
      >
        {(["injury", "illness"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            className={segment}
            onClick={() => {
              setKind(k);
              setTypeKey("");
            }}
          >
            {k === "injury" ? "Skada" : "Sjukdom"}
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1">
        <span className={label}>Vad är det?</span>
        <select
          className={input}
          required
          value={typeKey}
          onChange={(e) => pickType(e.target.value)}
        >
          <option value="" disabled>
            Välj …
          </option>
          {GROUPS.map((g) => {
            const types = INJURY_TYPES.filter(
              (t) => t.group === g && t.kind === kind,
            );
            return types.length === 0 ? null : (
              <optgroup key={g} label={g}>
                {types.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            );
          })}
          <option value={OTHER_TYPE}>Annat, skriv själv</option>
        </select>
      </label>
      {typeKey === OTHER_TYPE && (
        <label className="flex flex-col gap-1">
          <span className={label}>Namn</span>
          <input
            className={input}
            required
            maxLength={80}
            value={ownLabel}
            onChange={(e) => setOwnLabel(e.target.value)}
          />
        </label>
      )}

      {(type?.sided || (typeKey === OTHER_TYPE && kind === "injury")) && (
        <div
          role="group"
          aria-label="Sida"
          className={`${segments} self-start`}
        >
          {(["left", "right"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              className={segment}
              onClick={() => setSide(side === s ? null : s)}
            >
              {SIDE_LABELS[s]}
            </button>
          ))}
        </div>
      )}

      {type && (
        <div className="rounded-lg bg-surface-muted p-3 text-sm">
          <p>
            <b>Brukar ta ungefär {formatDays(type.min, type.max)}.</b>{" "}
            {type.source === "uefa"
              ? `Hälften är tillbaka inom ${formatDays(type.typical, type.typical)}.`
              : ""}
          </p>
          {type.advice && <p className="mt-1">{type.advice}</p>}
          <p className="mt-1 text-xs text-muted">
            Ett ungefär, varje skada är olika.{" "}
            {type.source === "uefa" &&
              "Tiderna kommer från elitfotboll; i lägre serier tar det ofta längre. "}
            Källa:{" "}
            <a
              className="underline"
              href={INJURY_SOURCES[type.source].url}
              target="_blank"
              rel="noreferrer"
            >
              {INJURY_SOURCES[type.source].name}
            </a>
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className={label}>Sedan</span>
          <input
            type="date"
            className={input}
            required
            value={startedOn}
            max={todayIso()}
            onChange={(e) => pickStart(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={label}>Tillbaka ca</span>
          <input
            type="date"
            className={input}
            value={expectedBack}
            min={startedOn}
            onChange={(e) => setExpectedBack(e.target.value)}
          />
        </label>
      </div>
      {suggested && expectedBack !== suggested && (
        <button
          type="button"
          className="self-start text-sm underline"
          onClick={() => setExpectedBack(suggested)}
        >
          Använd förslaget, {shortDate(suggested)}
        </button>
      )}

      <div
        role="group"
        aria-label="Status för tränarna"
        className="flex flex-col gap-1"
      >
        <span className={label}>Det här ser tränarna</span>
        <div className={`${segments} self-start`}>
          {(["unavailable", "limited"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              className={segment}
              onClick={() => setStatus(s)}
            >
              {s === "unavailable" ? "Ej spelbar" : "Begränsad"}
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1">
        <span className={label}>Anteckning (valfri)</span>
        <textarea
          className={`${input} min-h-16 py-2`}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Bara det som behövs, till exempel rehab-plan."
        />
      </label>

      <div className="flex gap-2">
        <button
          type="submit"
          className={buttonPrimary}
          disabled={pending || !typeKey}
        >
          Spara
        </button>
        <button type="button" className={buttonSecondary} onClick={onCancel}>
          Avbryt
        </button>
      </div>
    </form>
  );
}
