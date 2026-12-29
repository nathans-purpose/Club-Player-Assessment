"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { POSITION_GROUP_LABELS, type PositionGroup } from "@/lib/playing-idea/attributes";
import { startSeason } from "./actions";

type Row = { id: string; number: string | null; name: string; group: string | null };
type Stale = { id: string; name: string; group: PositionGroup; lastSeen: string | null };

const STARTS_OVER = [
  ["Matcher och matchrapporter", null],
  ["Träningsnärvaro", null],
  ["Spelarbedömningar", null],
  ["Säsongens datum och träningsdagar", "samma månader som i år"],
  ["Fastställ truppen", null],
  ["Fystester", "årets värde syns tills nytt test"],
] as const;

const CARRIES_OVER = [
  ["Spelarna", "du väljer i nästa steg"],
  ["Identitet och kravprofil", null],
  ["Scouting", "öppna spelare och rapporter"],
  ["Taktik", "utan spelare som slutat"],
  ["Tillgänglighet", null],
  ["Motståndarrapporter", "raderas 12 mån efter matchen"],
  ["Ledare, roller och inställningar", null],
] as const;

const box = "rounded-2xl border border-border p-4 max-sm:p-3";
const primary =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const secondary =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-surface px-5 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

export function StartSeasonWizard({
  clubId,
  current,
  next,
  players,
  stale,
  otherScouted,
}: {
  clubId: string;
  current: string;
  next: string;
  players: Row[];
  stale: Stale[];
  otherScouted: number;
}) {
  const [step, setStep] = useState(1);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [remove, setRemove] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const toggle = (set: Set<string>, id: string) => {
    const copy = new Set(set);
    if (copy.has(id)) copy.delete(id);
    else copy.add(id);
    return copy;
  };

  const submit = () => {
    setError(null);
    start(async () => {
      const result = await startSeason(clubId, { leaving: [...leaving], removeScouted: [...remove] });
      if (!result.ok) setError(result.message);
      else router.push(`/klubb/${clubId}/hem`);
    });
  };

  return (
    // On a phone the steps fill the screen without the card around them (no box in a box in a box), and the
    // progress bar sits beside the menu button.
    <div
      className="card flex flex-col gap-5 p-6 max-sm:gap-4 max-sm:rounded-none max-sm:border-0 max-sm:bg-none max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none"
      data-testid="start-season"
      data-phone-full
    >
      <div className="flex gap-2 max-sm:mr-[5.75rem] max-sm:ml-13 max-sm:min-h-11 max-sm:items-center" aria-hidden>
        {[1, 2, 3].map((s) => (
          <span key={s} className={`h-1.5 flex-1 rounded-full ${s <= step ? "bg-primary" : "bg-surface-muted"}`} />
        ))}
      </div>
      <div>
        <p className="text-sm text-muted">Steg {step} av 3</p>
        <h1 className="text-2xl font-semibold">
          {step === 1 && `Starta säsong ${next}`}
          {step === 2 && `Vem följer med till ${next}?`}
          {step === 3 && "Klart att starta"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {step === 1 && `${current} sparas som ett avslutat kapitel som ni kan öppna och läsa när ni vill. Inget raderas.`}
          {step === 2 && `Bocka ur den som slutat. Spelaren finns kvar i ${current} och kan läggas tillbaka i truppen.`}
          {step === 3 && `Så här blir ${next} när du trycker på Starta.`}
        </p>
      </div>

      {step === 1 && (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            [`Börjar om i ${next}`, STARTS_OVER, "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-200"],
            ["Följer med", CARRIES_OVER, "bg-primary/10 text-primary-ink"],
          ].map(([title, items, tone]) => (
            <section key={title as string} className={box}>
              <h2 className="mb-2 font-semibold">{title as string}</h2>
              <ul className="divide-y divide-border">
                {(items as typeof STARTS_OVER | typeof CARRIES_OVER).map(([name, note]) => (
                  <li key={name} className="flex min-h-11 items-center gap-3 py-1.5 text-sm">
                    <span className={`grid size-6 shrink-0 place-items-center rounded-md text-xs font-bold ${tone as string}`} aria-hidden>
                      {title === "Följer med" ? "→" : "↺"}
                    </span>
                    {/* The note stands under the name on a phone, so every row keeps the same shape. */}
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                      <span>{name}</span>
                      {note && <span className="text-xs text-muted max-sm:basis-full sm:text-right">{note}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
          <section className={box}>
            <h2 className="mb-2 flex items-center justify-between font-semibold">
              Truppen
              <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-normal text-muted">
                {players.length - leaving.size} av {players.length} följer med
              </span>
            </h2>
            <ul className="divide-y divide-border sm:max-h-[26rem] sm:overflow-y-auto">
              {players.map((p) => (
                <li key={p.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-5 accent-[var(--color-primary)]"
                      checked={!leaving.has(p.id)}
                      onChange={() => setLeaving((s) => toggle(s, p.id))}
                    />
                    <span className="w-8 text-muted">{p.number ?? ""}</span>
                    <span className={`flex-1 ${leaving.has(p.id) ? "text-muted line-through" : ""}`}>{p.name}</span>
                    <span className="text-xs text-muted">{leaving.has(p.id) ? `${p.group ?? ""} · slutar` : (p.group ?? "")}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
          <section className={box}>
            <h2 className="mb-1 font-semibold">Scouting att se över</h2>
            {stale.length === 0 ? (
              <p className="text-sm text-muted">
                Alla scoutade spelare har uppdaterats det senaste året. {otherScouted > 0 && `${otherScouted} spelare följer med som de är.`}
              </p>
            ) : (
              <>
                <p className="mb-2 text-sm text-muted">Ingen ny rapport på över ett år. Behåll eller ta bort.</p>
                <ul className="divide-y divide-border">
                  {stale.map((p) => (
                    <li key={p.id} className="py-2 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{p.name}</span>
                        <span className="rounded-full bg-surface-muted px-2 text-xs text-muted">{POSITION_GROUP_LABELS[p.group]}</span>
                        {p.lastSeen && <span className="ml-auto text-xs text-muted">senast {p.lastSeen}</span>}
                      </div>
                      <div className="mt-1 flex gap-2" role="group" aria-label={`${p.name}: behåll eller ta bort`}>
                        {[false, true].map((del) => (
                          <button
                            key={String(del)}
                            type="button"
                            aria-pressed={remove.has(p.id) === del}
                            onClick={() => setRemove((s) => (s.has(p.id) === del ? s : toggle(s, p.id)))}
                            className={`min-h-11 rounded-lg border px-3 text-sm aria-pressed:font-semibold ${
                              del
                                ? "border-border aria-pressed:border-danger aria-pressed:bg-danger/10 aria-pressed:text-danger"
                                : "border-border aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary-ink"
                            }`}
                          >
                            {del ? "Ta bort" : "Behåll"}
                          </button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
                {otherScouted > 0 && <p className="mt-2 text-sm text-muted">{otherScouted} andra scoutade spelare följer med som de är.</p>}
              </>
            )}
          </section>
        </div>
      )}

      {step === 3 && (
        <ul className={`${box} divide-y divide-border text-sm`}>
          <li className="flex min-h-11 items-center justify-between gap-3 py-1.5">
            <span>Spelare som följer med</span>
            <b>{players.length - leaving.size}</b>
          </li>
          <li className="flex min-h-11 items-center justify-between gap-3 py-1.5">
            <span>Spelare som slutar (finns kvar i {current})</span>
            <b>{leaving.size}</b>
          </li>
          <li className="flex min-h-11 items-center justify-between gap-3 py-1.5">
            <span>Scoutade spelare som tas bort</span>
            <b>{remove.size}</b>
          </li>
          <li className="py-2">
            Säsongens datum och träningsdagar följer med till {next} med samma månader. Ändra dem när ni vet mer, under{" "}
            <Link href={`/klubb/${clubId}/installningar/sasong`} className="font-semibold text-primary-ink underline">
              Inställningar › Säsong och träning
            </Link>
            .
          </li>
        </ul>
      )}

      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2 max-sm:grid max-sm:grid-cols-2">
        {step === 1 ? (
          <Link href={`/klubb/${clubId}/hem`} className={secondary}>
            Avbryt
          </Link>
        ) : (
          <button type="button" className={secondary} onClick={() => setStep((s) => s - 1)} disabled={pending}>
            ‹ Tillbaka
          </button>
        )}
        {step < 3 ? (
          <button type="button" className={primary} onClick={() => setStep((s) => s + 1)}>
            Nästa ›
          </button>
        ) : (
          <button type="button" className={primary} onClick={submit} disabled={pending}>
            {pending ? "Startar …" : `Starta säsong ${next}`}
          </button>
        )}
      </div>
    </div>
  );
}
