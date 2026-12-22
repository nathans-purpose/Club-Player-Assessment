"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Status } from "../../staff-ui";
import { buttonPrimary, card, input } from "../../spelide/ui";
import { savePlayerDetails, setTrackContracts } from "../actions";

type Row = { id: string; name: string; birthYear: number | null; contractUntil: number | null };
const str = (n: number | null) => (n === null ? "" : String(n));
const year = (s: string) => (s.trim() === "" ? null : Number.parseInt(s, 10));

export function DetailsEditor({
  clubId,
  isAdmin,
  readOnly,
  trackContracts,
  players,
}: {
  clubId: string;
  isAdmin: boolean;
  readOnly: boolean;
  trackContracts: boolean;
  players: Row[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(() =>
    Object.fromEntries(players.map((p) => [p.id, { birth: str(p.birthYear), contract: str(p.contractUntil) }])),
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const changed = players.filter(
    (p) => rows[p.id].birth !== str(p.birthYear) || (trackContracts && rows[p.id].contract !== str(p.contractUntil)),
  );

  function save() {
    const bad = changed.find((p) => [rows[p.id].birth, rows[p.id].contract].some((s) => s && !/^(19|20)\d{2}$/.test(s)));
    if (bad) {
      setError(`Skriv året med fyra siffror för ${bad.name}, till exempel 2004.`);
      setState("error");
      return;
    }
    setState("saving");
    start(async () => {
      for (const p of changed) {
        const result = await savePlayerDetails(clubId, {
          playerId: p.id,
          birthYear: year(rows[p.id].birth),
          contractUntil: trackContracts ? year(rows[p.id].contract) : p.contractUntil,
        });
        if (!result.ok) {
          setError(`${p.name}: ${result.message}`);
          setState("error");
          return;
        }
      }
      setState("saved");
      router.refresh();
    });
  }

  function toggleContracts() {
    start(async () => {
      const result = await setTrackContracts(clubId, !trackContracts);
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {isAdmin && (
        <section className={`${card} flex flex-wrap items-center justify-between gap-3`}>
          <div>
            <h2 className="font-semibold">Kontrakt</h2>
            <p className="text-sm text-muted">
              {trackContracts
                ? "Klubben följer kontrakt. Planeringen räknar med att en spelare är kvar så länge kontraktet löper."
                : "Avstängt. De flesta amatörklubbar har inga kontrakt. Slå på det om ni har det."}
            </p>
          </div>
          <button type="button" role="switch" aria-checked={trackContracts} onClick={toggleContracts} disabled={pending} className={buttonPrimary}>
            {trackContracts ? "Stäng av kontrakt" : "Slå på kontrakt"}
          </button>
        </section>
      )}
      <section aria-labelledby="details" className={card}>
        <h2 id="details" className="sr-only">
          Spelarna
        </h2>
        {players.length === 0 ? (
          <p>Laget har inga spelare än.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th scope="col" className="p-2">Spelare</th>
                <th scope="col" className="p-2">Födelseår</th>
                {trackContracts && <th scope="col" className="p-2">Kontrakt t.o.m.</th>}
              </tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <th scope="row" className="p-2 text-left font-medium">{p.name}</th>
                  <td className="p-2">
                    <input
                      className={`${input} w-28`}
                      aria-label={`${p.name}: födelseår`}
                      inputMode="numeric"
                      placeholder="ÅÅÅÅ"
                      value={rows[p.id].birth}
                      disabled={readOnly}
                      onChange={(e) => {
                        setRows((cur) => ({ ...cur, [p.id]: { ...cur[p.id], birth: e.target.value.replace(/\D/g, "").slice(0, 4) } }));
                        setState("idle");
                      }}
                    />
                  </td>
                  {trackContracts && (
                    <td className="p-2">
                      <input
                        className={`${input} w-28`}
                        aria-label={`${p.name}: kontrakt till och med`}
                        inputMode="numeric"
                        placeholder="ÅÅÅÅ"
                        value={rows[p.id].contract}
                        disabled={readOnly}
                        onChange={(e) => {
                          setRows((cur) => ({ ...cur, [p.id]: { ...cur[p.id], contract: e.target.value.replace(/\D/g, "").slice(0, 4) } }));
                          setState("idle");
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {readOnly ? (
          <p className="mt-3 text-sm text-muted">Tränare, sportchef, fystränare och admins fyller i det här.</p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className={buttonPrimary} onClick={save} disabled={pending || changed.length === 0}>
              Spara {changed.length > 0 ? `(${changed.length})` : ""}
            </button>
            <Status state={state} saved="Sparat" error={error} />
          </div>
        )}
      </section>
    </div>
  );
}
