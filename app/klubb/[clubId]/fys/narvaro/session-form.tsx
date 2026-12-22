"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Session } from "@/lib/staff-tabs/data";
import { Choice, Status } from "../../staff-ui";
import { buttonDanger, buttonPrimary, buttonSecondary, card, input } from "../../spelide/ui";
import { deleteSession, saveSession } from "../actions";

type Row = { id: string; name: string; unavailable: boolean };

export function SessionForm({ clubId, session, players }: { clubId: string; session: Session | null; players: Row[] }) {
  const router = useRouter();
  const [heldOn, setHeldOn] = useState(session?.heldOn ?? new Date().toISOString().slice(0, 10));
  const [kind, setKind] = useState<Session["kind"]>(session?.kind ?? "training");
  const [absent, setAbsent] = useState<Set<string>>(
    () => new Set(session ? session.absent : players.filter((p) => p.unavailable).map((p) => p.id)),
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (id: string) => {
    setAbsent((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setState("idle");
  };

  function save() {
    setState("saving");
    start(async () => {
      const result = await saveSession(clubId, { id: session?.id ?? null, heldOn, kind, absent: [...absent] });
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      setState("saved");
      if (!session) {
        // Ready for the next session.
        setAbsent(new Set(players.filter((p) => p.unavailable).map((p) => p.id)));
      }
      router.refresh();
    });
  }

  function remove() {
    if (!session) return;
    start(async () => {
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
            <input type="date" className={input} value={heldOn} onChange={(e) => setHeldOn(e.target.value)} />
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
      {players.length === 0 ? (
        <p>Laget har inga spelare än.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {players.map((p) => {
            const out = absent.has(p.id);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={!out}
                  onClick={() => toggle(p.id)}
                  className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
                    out ? "border-scale-low bg-scale-low/15 font-semibold" : "border-border bg-surface"
                  }`}
                >
                  <span>{p.name}</span>
                  <span aria-hidden>{out ? "✕" : "✓"}</span>
                  <span className="sr-only">{out ? "frånvarande" : "närvarande"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className={buttonPrimary} onClick={save} disabled={pending || players.length === 0}>
          Spara passet
        </button>
        {session && (
          <>
            <button type="button" className={buttonSecondary} onClick={() => router.push("?")}>
              Nytt pass
            </button>
            <button type="button" className={buttonDanger} onClick={remove} disabled={pending}>
              Ta bort passet
            </button>
          </>
        )}
        <span className="text-sm text-muted">
          {players.length - [...absent].filter((id) => players.some((p) => p.id === id)).length} av {players.length} närvarande
        </span>
        <Status state={state} saved="Passet är sparat" error={error} />
      </div>
    </section>
  );
}
