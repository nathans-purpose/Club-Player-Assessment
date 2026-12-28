"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { usePlayerSearch } from "@/components/player-search";
import type { Session } from "@/lib/staff-tabs/data";
import { Choice, Status } from "../../staff-ui";
import {
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  card,
  input,
} from "../../spelide/ui";
import { deleteSession, saveSession } from "../actions";

/** Absences (holiday, studies …) from Tillgänglighet, so a player away on the session's day starts as absent (TJ, 2026-12-27). */
type Away = { label: string; fromOn: string; untilOn: string | null };
type Row = {
  id: string;
  name: string;
  unavailable: boolean;
  why?: string | null;
  away?: Away[];
};

const awayOn = (p: Row, day: string) =>
  p.away?.find(
    (a) => a.fromOn <= day && (a.untilOn === null || a.untilOn >= day),
  )?.label ?? null;

/** Where a new session starts: everyone ticked as present, or nobody. */
type Start = "all" | "none";

// The choice is remembered on this device, so it holds for the next session.
const START_KEY = "regia.attendance.start";
const startListeners = new Set<() => void>();
function subscribeStart(listener: () => void) {
  startListeners.add(listener);
  return () => startListeners.delete(listener);
}
function readStart(): Start {
  try {
    return window.localStorage.getItem(START_KEY) === "none" ? "none" : "all";
  } catch {
    return "all";
  }
}
function rememberStart(start: Start) {
  try {
    window.localStorage.setItem(START_KEY, start);
  } catch {
    // Private mode or full storage: the choice still applies to this session.
  }
  startListeners.forEach((l) => l());
}

export function SessionForm({
  clubId,
  session,
  players,
}: {
  clubId: string;
  session: Session | null;
  players: Row[];
}) {
  const router = useRouter();
  const [heldOn, setHeldOn] = useState(
    session?.heldOn ?? new Date().toISOString().slice(0, 10),
  );
  const [kind, setKind] = useState<Session["kind"]>(
    session?.kind ?? "training",
  );
  // The server draws "all"; the browser then reads the remembered choice.
  const start = useSyncExternalStore(
    subscribeStart,
    readStart,
    () => "all" as Start,
  );
  // The players the leader has tapped (true = absent). Everyone else follows
  // the starting point, so switching it never undoes a tap. A saved session
  // starts with every player as it was saved.
  const [marks, setMarks] = useState<Map<string, boolean>>(
    () =>
      new Map(
        session
          ? players.map((p) => [p.id, session.absent.includes(p.id)])
          : [],
      ),
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isAbsent = (p: Row) =>
    marks.get(p.id) ??
    (start === "none" || p.unavailable || awayOn(p, heldOn) !== null);
  const absent = players.filter(isAbsent).map((p) => p.id);
  const { shown, controls } = usePlayerSearch(players, isAbsent);

  function changeStart(next: Start) {
    rememberStart(next);
    setState("idle");
  }

  const toggle = (p: Row) => {
    setMarks((cur) => new Map(cur).set(p.id, !isAbsent(p)));
    setState("idle");
  };

  function save() {
    setState("saving");
    startTransition(async () => {
      const result = await saveSession(clubId, {
        id: session?.id ?? null,
        heldOn,
        kind,
        absent,
      });
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      setState("saved");
      if (!session) {
        // Ready for the next session.
        setMarks(new Map());
      }
      router.refresh();
    });
  }

  function remove() {
    if (!session) return;
    startTransition(async () => {
      const result = await deleteSession(clubId, session.id);
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      router.push("?");
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="session" className={card}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 id="session" className="text-lg font-semibold">
          {session ? "Ändra pass" : "Nytt pass"}
        </h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Datum
            <input
              type="date"
              className={input}
              value={heldOn}
              onChange={(e) => setHeldOn(e.target.value)}
            />
          </label>
          <Choice
            label="Typ av pass"
            value={kind}
            options={[
              { value: "training", label: "Träning" },
              { value: "gym", label: "Gym" },
            ]}
            onChange={setKind}
          />
        </div>
      </div>
      {!session && players.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Choice
            label="Börja med"
            value={start}
            options={[
              { value: "all", label: "Alla närvarande" },
              { value: "none", label: "Ingen närvarande" },
            ]}
            onChange={changeStart}
          />
          <p className="text-sm text-muted">
            {start === "all"
              ? "Tryck på dem som saknas."
              : "Tryck på dem som är här."}
          </p>
        </div>
      )}
      {players.length === 0 ? (
        <p>Laget har inga spelare än.</p>
      ) : (
        <>
          <div className="mb-3">{controls}</div>
          {shown.length === 0 && (
            <p className="text-sm text-muted">Ingen spelare</p>
          )}
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => {
              const out = isAbsent(p);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={!out}
                    onClick={() => toggle(p)}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
                      out
                        ? "border-scale-low bg-scale-low/15 font-semibold"
                        : "border-border bg-surface"
                    }`}
                  >
                    <span className="min-w-0">
                      {p.name}
                      {(awayOn(p, heldOn) ?? p.why) && (
                        <span className="ml-1.5 text-xs font-normal text-muted">
                          · {awayOn(p, heldOn) ?? p.why}
                        </span>
                      )}
                    </span>
                    <span aria-hidden>{out ? "✕" : "✓"}</span>
                    <span className="sr-only">
                      {out ? "frånvarande" : "närvarande"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonPrimary}
          onClick={save}
          disabled={pending || players.length === 0}
        >
          Spara passet
        </button>
        {session && (
          <>
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => router.push("?")}
            >
              Nytt pass
            </button>
            <button
              type="button"
              className={buttonDanger}
              onClick={remove}
              disabled={pending}
            >
              Ta bort passet
            </button>
          </>
        )}
        <span className="text-sm text-muted">
          {players.length - absent.length} av {players.length} närvarande
        </span>
        <Status state={state} saved="Passet är sparat" error={error} />
      </div>
    </section>
  );
}
