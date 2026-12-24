"use client";

import { useState, useTransition } from "react";
import type { MatchReport } from "@/lib/staff-tabs/data";
import { ASPECT_LABELS, ASPECTS, OPPONENT_SCALES, type Aspect, type Opponent } from "@/lib/staff-tabs/matches";
import { Choice, Scale, Status } from "../../staff-ui";
import { buttonPrimary, card, input } from "../../spelide/ui";
import { saveMatchReport } from "../actions";

type SquadRow = { id: string; name: string; number: string | null; unavailable: boolean; limited: boolean };
type Played = "started" | "sub" | "no";
type PlayerState = { played: Played; minutes: string; rating: number | null; note: string };

const PLAYED_OPTIONS: { value: Played; label: string }[] = [
  { value: "started", label: "Startade" },
  { value: "sub", label: "Byttes in" },
  { value: "no", label: "Spelade inte" },
];

export function MatchReportForm({
  clubId,
  matchId,
  readOnly,
  initial,
  previousPlayers,
  squad,
}: {
  clubId: string;
  matchId: string;
  readOnly: boolean;
  initial: MatchReport | null;
  previousPlayers: MatchReport["players"] | null;
  squad: SquadRow[];
}) {
  const [opponent, setOpponent] = useState<Opponent>(
    initial?.opponent ?? { oppLongShort: null, oppPressBlock: null, oppTallShort: null, oppDirectPatient: null },
  );
  const [formation, setFormation] = useState(initial?.oppFormation ?? "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [aspects, setAspects] = useState<Record<Aspect, { score: number | null; note: string }>>(
    () =>
      Object.fromEntries(
        ASPECTS.map((a) => [a, { score: initial?.aspects[a]?.score ?? null, note: initial?.aspects[a]?.note ?? "" }]),
      ) as Record<Aspect, { score: number | null; note: string }>,
  );
  const [players, setPlayers] = useState<Record<string, PlayerState>>(() => {
    const source = initial?.players ?? previousPlayers ?? [];
    return Object.fromEntries(
      squad.map((p) => {
        const s = source.find((x) => x.playerId === p.id);
        const played: Played = !s || s.minutes === 0 ? "no" : s.started ? "started" : "sub";
        return [
          p.id,
          {
            played: p.unavailable && !initial ? "no" : played,
            minutes: s && s.minutes > 0 && !(p.unavailable && !initial) ? String(s.minutes) : "",
            // Ratings and notes belong to one match: never carried over.
            rating: initial ? (s?.rating ?? null) : null,
            note: initial ? (s?.note ?? "") : "",
          },
        ];
      }),
    );
  });
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const setPlayer = (id: string, patch: Partial<PlayerState>) => {
    setPlayers((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } }));
    setState("idle");
  };
  const touch = () => setState("idle");

  // Who is listed up front is fixed when the page opens, so rows don't jump
  // while you fill in. With no line-up yet, everyone is listed.
  const [upFront] = useState(() => {
    const playing = squad.filter((p) => players[p.id].played !== "no").map((p) => p.id);
    return new Set(playing.length ? playing : squad.map((p) => p.id));
  });
  const onField = squad.filter((p) => upFront.has(p.id) || players[p.id].played !== "no");
  const bench = squad.filter((p) => !onField.includes(p));

  function save() {
    setState("saving");
    start(async () => {
      const result = await saveMatchReport(clubId, matchId, {
        ...opponent,
        oppFormation: formation.trim() || null,
        summary: summary.trim() || null,
        aspects: ASPECTS.map((a) => ({ aspect: a, score: aspects[a].score, note: aspects[a].note.trim() || null })),
        players: squad.map((p) => {
          const s = players[p.id];
          const minutes = s.played === "no" ? 0 : Number.parseInt(s.minutes, 10) || (s.played === "started" ? 90 : 0);
          return {
            playerId: p.id,
            started: s.played === "started",
            minutes,
            rating: s.played === "no" ? null : s.rating,
            note: s.note.trim() || null,
          };
        }),
      });
      if (result.ok) setState("saved");
      else {
        setError(result.message);
        setState("error");
      }
    });
  }

  const playerRow = (p: SquadRow) => {
    const s = players[p.id];
    return (
      <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
        <div className="flex w-full items-center gap-2 sm:w-56">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-muted text-xs font-bold">{p.number ?? "–"}</span>
          <span className="font-semibold">{p.name}</span>
          {p.unavailable && <span className="rounded bg-surface-muted px-1.5 text-xs text-danger">Ej spelbar</span>}
          {p.limited && <span className="rounded bg-surface-muted px-1.5 text-xs">Begränsad</span>}
        </div>
        <Choice
          label={`${p.name}: spelade`}
          value={s.played}
          options={PLAYED_OPTIONS}
          disabled={readOnly}
          onChange={(played) => setPlayer(p.id, { played, minutes: played === "no" ? "" : s.minutes })}
        />
        {s.played !== "no" && (
          <>
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">{p.name}: </span>Min
              <input
                className={`${input} w-20`}
                inputMode="numeric"
                placeholder={s.played === "started" ? "90" : ""}
                value={s.minutes}
                disabled={readOnly}
                onChange={(e) => setPlayer(p.id, { minutes: e.target.value.replace(/\D/g, "").slice(0, 3) })}
              />
            </label>
            <div className="w-full xl:w-auto">
              <Scale label={`${p.name}: matchbetyg`} max={10} value={s.rating} disabled={readOnly} onChange={(rating) => setPlayer(p.id, { rating })} />
            </div>
            <input
              className={`${input} flex-1 sm:min-w-48`}
              aria-label={`${p.name}: notering`}
              placeholder="Notering, valfri"
              maxLength={120}
              value={s.note}
              disabled={readOnly}
              onChange={(e) => setPlayer(p.id, { note: e.target.value })}
            />
          </>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="opponent" className={card}>
          <h2 id="opponent" className="text-lg font-semibold">
            Motståndaren den här matchen
          </h2>
          <p className="mb-3 text-sm text-muted">Hur de faktiskt spelade i dag, inte hur de brukar spela.</p>
          <div className="flex flex-col gap-3">
            {OPPONENT_SCALES.map((s) => (
              <div key={s.key}>
                <div className="flex justify-between text-sm">
                  <span>{s.left}</span>
                  <span>{s.right}</span>
                </div>
                <Scale
                  label={`${s.left} eller ${s.right}`}
                  max={5}
                  value={opponent[s.key]}
                  disabled={readOnly}
                  onChange={(v) => {
                    setOpponent((o) => ({ ...o, [s.key]: v }));
                    touch();
                  }}
                />
              </div>
            ))}
            <label className="flex flex-col gap-1 text-sm font-medium">
              Motståndarens formation
              <input
                className={input}
                placeholder="Till exempel 4-4-2"
                maxLength={20}
                value={formation}
                disabled={readOnly}
                onChange={(e) => {
                  setFormation(e.target.value);
                  touch();
                }}
              />
            </label>
          </div>
        </section>

        <section aria-labelledby="idea" className={card}>
          <h2 id="idea" className="text-lg font-semibold">
            Vi mot identiteten
          </h2>
          <p className="mb-3 text-sm text-muted">1 = långt ifrån, 5 = precis som vi vill spela.</p>
          <ul className="flex flex-col gap-3">
            {ASPECTS.map((a) => (
              <li key={a} className="flex flex-col gap-1">
                <span className="font-medium">{ASPECT_LABELS[a]}</span>
                <Scale
                  label={ASPECT_LABELS[a]}
                  max={5}
                  value={aspects[a].score}
                  disabled={readOnly}
                  onChange={(score) => {
                    setAspects((cur) => ({ ...cur, [a]: { ...cur[a], score } }));
                    touch();
                  }}
                />
                <input
                  className={input}
                  aria-label={`${ASPECT_LABELS[a]}: notering`}
                  placeholder="Notering, valfri"
                  maxLength={200}
                  value={aspects[a].note}
                  disabled={readOnly}
                  onChange={(e) => {
                    setAspects((cur) => ({ ...cur, [a]: { ...cur[a], note: e.target.value } }));
                    touch();
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="players" className={card}>
        <h2 id="players" className="text-lg font-semibold">
          Spelarna
        </h2>
        <p className="text-sm text-muted">
          Matchbetyg 1–10. Minuterna går vidare till Fys. Startande utan minuter räknas som 90.
        </p>
        {squad.length === 0 ? (
          <p className="mt-3">Laget har inga spelare än.</p>
        ) : (
          <>
            <ul className="divide-y divide-border">{onField.map(playerRow)}</ul>
            {bench.length > 0 && (
              <details className="mt-2">
                <summary className="min-h-11 cursor-pointer py-2 font-medium">
                  Spelade inte ({bench.length})
                </summary>
                <ul className="divide-y divide-border">{bench.map(playerRow)}</ul>
              </details>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="summary" className={card}>
        <label id="summary" className="flex flex-col gap-1 font-semibold">
          Sammanfattning
          <textarea
            className={`${input} min-h-24 py-2 font-normal`}
            maxLength={1000}
            value={summary}
            disabled={readOnly}
            onChange={(e) => {
              setSummary(e.target.value);
              touch();
            }}
          />
        </label>
      </section>

      {!readOnly && (
        <div className="sticky bottom-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-sm">
          <button type="button" className={buttonPrimary} onClick={save} disabled={pending}>
            Spara utvärderingen
          </button>
          <Status state={state} saved="Sparat" error={error} />
        </div>
      )}
    </div>
  );
}
