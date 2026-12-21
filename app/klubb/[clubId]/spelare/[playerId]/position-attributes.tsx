"use client";

import { useState, useTransition } from "react";
import type { AttributeKey, Importance, PositionGroup } from "@/lib/playing-idea/attributes";
import { fitScore } from "@/lib/playing-idea/fit";
import { formatScore } from "@/lib/format";
import { saveAttributeScore } from "./actions";

export type GroupOption = {
  group: PositionGroup;
  label: string;
  attributes: { key: AttributeKey; name: string; question: string; importance: Importance; mayRate: boolean }[];
};

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const choiceClass =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface px-2 text-center font-medium " +
  "hover:bg-surface-muted has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary " +
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-ink " +
  "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60";

/**
 * The player card's per-position part: the attributes the club's playing idea
 * asks for at the player's position, each saved as soon as it is tapped.
 */
export function PositionAttributes({
  clubId,
  playerId,
  options,
  initialScores,
  copy,
}: {
  clubId: string;
  playerId: string;
  options: GroupOption[];
  initialScores: Partial<Record<AttributeKey, number>>;
  copy: { title: string; hint: string; rateAs: string; important: string; fit: string; fitOf: string; notYours: string };
}) {
  const [group, setGroup] = useState<PositionGroup>(options[0].group);
  const [scores, setScores] = useState(initialScores);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const option = options.find((o) => o.group === group) ?? options[0];
  const profile = Object.fromEntries(option.attributes.map((a) => [a.key, a.importance]));
  const fit = fitScore(profile, scores);

  function rate(key: AttributeKey, score: number | null) {
    const before = scores[key];
    setScores((s) => {
      const next = { ...s };
      if (score === null) delete next[key];
      else next[key] = score;
      return next;
    });
    setError(null);
    startTransition(async () => {
      const result = await saveAttributeScore(clubId, playerId, group, key, score);
      if (!result.ok) {
        setError(result.message);
        setScores((s) => ({ ...s, [key]: before }));
      }
    });
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="position-attributes-title">
      <div>
        <h2 id="position-attributes-title" className="text-lg font-semibold">
          {copy.title}
        </h2>
        <p className="text-sm text-muted">{copy.hint}</p>
      </div>
      {options.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{copy.rateAs}</span>
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value as PositionGroup)}
            className="min-h-11 rounded-lg border border-border bg-surface px-2"
          >
            {options.map((o) => (
              <option key={o.group} value={o.group}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <ul className="flex flex-col gap-4">
        {option.attributes.map((a) => (
          <li key={a.key}>
            <fieldset disabled={!a.mayRate}>
              <legend className="mb-1 flex flex-wrap items-center gap-2 font-medium">
                {a.name}
                {a.importance === 3 && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold">{copy.important}</span>
                )}
              </legend>
              <p className="mb-2 text-sm text-muted">{a.mayRate ? a.question : copy.notYours}</p>
              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                {SCORES.map((score) => (
                  <label key={score} className={choiceClass}>
                    <input
                      type="radio"
                      name={`attr-${a.key}`}
                      value={score}
                      className="sr-only"
                      checked={scores[a.key] === score}
                      onChange={() => rate(a.key, score)}
                    />
                    <span>{score}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm">
        {fit ? (
          <>
            <span className="font-semibold">
              {copy.fit}: {formatScore(fit.score)}
            </span>{" "}
            <span className="text-muted">
              {copy.fitOf.replace("{rated}", String(fit.rated)).replace("{total}", String(fit.total))}
            </span>
          </>
        ) : null}
        {pending && <span className="sr-only">…</span>}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
