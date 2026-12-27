"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { FitnessRating } from "@/lib/staff-tabs/data";
import {
  QUALITIES,
  QUALITY_LABELS,
  QUALITY_TEST_HINTS,
  type Quality,
} from "@/lib/staff-tabs/fitness";
import { Scale, Status } from "../../staff-ui";
import { buttonPrimary, buttonSecondary, card, input } from "../../spelide/ui";
import { saveFitnessRatings } from "../actions";

export function RatingsForm({
  clubId,
  playerId,
  playerName,
  readOnly,
  initial,
  nextId,
}: {
  clubId: string;
  playerId: string;
  playerName: string;
  readOnly: boolean;
  initial: Partial<Record<Quality, FitnessRating>>;
  nextId: string | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState(
    () =>
      Object.fromEntries(
        QUALITIES.map((q) => [
          q,
          {
            rating: initial[q]?.rating ?? null,
            test: initial[q]?.testResult ?? "",
          },
        ]),
      ) as Record<Quality, { rating: number | null; test: string }>,
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save(next: boolean) {
    setState("saving");
    start(async () => {
      const result = await saveFitnessRatings(clubId, {
        playerId,
        ratings: QUALITIES.map((q) => ({
          quality: q,
          rating: values[q].rating,
          testResult: values[q].test.trim() || null,
        })),
      });
      if (!result.ok) {
        setError(result.message);
        setState("error");
        return;
      }
      setState("saved");
      if (next && nextId) router.push(`?spelare=${nextId}`);
      else router.refresh();
    });
  }

  return (
    <section aria-labelledby="ratings" className={card}>
      <h2 id="ratings" className="text-lg font-semibold">
        {playerName}
      </h2>
      <ul className="mt-2 flex flex-col divide-y divide-border">
        {QUALITIES.map((q) => (
          <li key={q} className="flex flex-col gap-2 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{QUALITY_LABELS[q]}</span>
              {initial[q] && (
                <span className="text-xs text-muted">
                  Senast {initial[q]!.ratedOn}
                </span>
              )}
            </div>
            <Scale
              label={QUALITY_LABELS[q]}
              max={10}
              value={values[q].rating}
              disabled={readOnly}
              onChange={(rating) => {
                setValues((cur) => ({ ...cur, [q]: { ...cur[q], rating } }));
                setState("idle");
              }}
            />
            <input
              className={input}
              aria-label={`${QUALITY_LABELS[q]}: testresultat`}
              placeholder={`Testresultat, valfritt. ${QUALITY_TEST_HINTS[q]}`}
              maxLength={60}
              value={values[q].test}
              disabled={readOnly}
              onChange={(e) => {
                setValues((cur) => ({
                  ...cur,
                  [q]: { ...cur[q], test: e.target.value },
                }));
                setState("idle");
              }}
            />
          </li>
        ))}
      </ul>
      {!readOnly && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={buttonPrimary}
            disabled={pending}
            onClick={() => save(true)}
          >
            {nextId ? "Spara och nästa spelare" : "Spara"}
          </button>
          {nextId && (
            <button
              type="button"
              className={buttonSecondary}
              disabled={pending}
              onClick={() => save(false)}
            >
              Spara
            </button>
          )}
          <Status state={state} saved="Sparat" error={error} />
        </div>
      )}
    </section>
  );
}
