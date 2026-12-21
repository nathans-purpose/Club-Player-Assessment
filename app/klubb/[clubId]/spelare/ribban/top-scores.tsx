"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { bestSoFar, type LeaderScale, type RatingColumn } from "@/lib/assessment/scale";
import type { Player } from "@/lib/assessment/data";
import { saveTopScore } from "../[playerId]/actions";

type Copy = Record<
  | "best"
  | "bestSoFar"
  | "search"
  | "searchPlaceholder"
  | "noMatch"
  | "scoreFor"
  | "ratingsHint"
  | "choosePlayer"
  | "save"
  | "saving"
  | "skip"
  | "previous"
  | "stepOf"
  | "doneTitle"
  | "doneBody"
  | "start"
  | "again",
  string
>;

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const choiceClass =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface px-2 text-center font-medium " +
  "hover:bg-surface-muted has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary " +
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-ink";

const buttonClass =
  "min-h-11 rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink disabled:opacity-60";

function normalize(text: string) {
  return text
    .toLocaleLowerCase("sv")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function TopScores({
  clubId,
  ratings,
  players,
  scale: initialScale,
  copy,
}: {
  clubId: string;
  ratings: RatingColumn[];
  players: Player[];
  scale: LeaderScale;
  copy: Copy;
}) {
  const [scale, setScale] = useState(initialScale);
  const [index, setIndex] = useState(0);
  const done = index >= ratings.length;
  const rating = done ? null : ratings[index];

  if (!rating) {
    return (
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold">{copy.doneTitle}</h2>
        <p className="text-muted">{copy.doneBody}</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/klubb/${clubId}/spelare`}
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
          >
            {copy.start}
          </Link>
          <button type="button" className={buttonClass} onClick={() => setIndex(0)}>
            {copy.again}
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <ol
        className="flex flex-wrap gap-1.5 text-sm"
        aria-label={copy.stepOf.replace("{n}", String(index + 1)).replace("{total}", String(ratings.length))}
      >
        {ratings.map((r, i) => {
          const set = (scale[r.key] ?? []).length > 0;
          return (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-current={i === index ? "step" : undefined}
                className={`min-h-11 rounded-full border px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink ${
                  i === index
                    ? "border-primary font-semibold text-primary-ink"
                    : set
                      ? "border-border bg-surface-muted"
                      : "border-border bg-surface"
                }`}
              >
                {set && <span aria-hidden="true">✓ </span>}
                {r.label}
              </button>
            </li>
          );
        })}
      </ol>
      {/* Keyed by rating, so each one starts from its own best so far. */}
      <RatingStep
        key={rating.key}
        clubId={clubId}
        rating={rating}
        players={players}
        scale={scale}
        position={{ n: index + 1, total: ratings.length }}
        onSaved={(playerId, score) => {
          const player = players.find((p) => p.id === playerId);
          const entry = { playerId, name: player?.fullName ?? "", squadGroup: player?.squadGroup ?? null, score };
          setScale((s) => ({
            ...s,
            [rating.key]: [...(s[rating.key] ?? []).filter((g) => g.playerId !== playerId), entry],
          }));
          setIndex(index + 1);
          window.scrollTo({ top: 0 });
        }}
        onSkip={() => setIndex(index + 1)}
        onBack={index > 0 ? () => setIndex(index - 1) : null}
        copy={copy}
      />
    </>
  );
}

function RatingStep({
  clubId,
  rating,
  players,
  scale,
  position,
  onSaved,
  onSkip,
  onBack,
  copy,
}: {
  clubId: string;
  rating: RatingColumn;
  players: Player[];
  scale: LeaderScale;
  position: { n: number; total: number };
  onSaved: (playerId: string, score: number) => void;
  onSkip: () => void;
  onBack: (() => void) | null;
  copy: Copy;
}) {
  const given = scale[rating.key] ?? [];
  const best = bestSoFar(given);
  const [playerId, setPlayerId] = useState<string | null>(best?.playerId ?? null);
  const [score, setScore] = useState<number | null>(best?.score ?? null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();
  const searchId = useId();
  const headingId = useId();

  const chosen = players.find((p) => p.id === playerId) ?? null;
  const q = normalize(query.trim());
  const shown = q ? players.filter((p) => normalize(p.fullName).includes(q) || (p.shirtNumber ?? "") === q) : players;

  function choose(id: string) {
    setPlayerId(id);
    setError("");
    // Start from the score already given to that player, if any.
    setScore(given.find((g) => g.playerId === id)?.score ?? null);
  }

  function save() {
    if (!playerId || score === null) {
      setError(copy.choosePlayer);
      return;
    }
    startSave(async () => {
      const result = await saveTopScore(clubId, playerId, rating.categoryId, rating.subcategoryId, score).catch(() => ({
        ok: false as const,
        message: "Det gick inte att spara. Försök igen.",
      }));
      if (result.ok) onSaved(playerId, score);
      else setError(result.message);
    });
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-4 sm:p-5"
    >
      <div>
        <p className="text-sm text-muted">
          {copy.stepOf.replace("{n}", String(position.n)).replace("{total}", String(position.total))}
        </p>
        <h2 id={headingId} className="text-xl font-semibold">
          {rating.label}
        </h2>
        {rating.question && <p className="text-sm text-muted">{rating.question}</p>}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">{copy.best}</legend>
        {best && (
          <p className="text-sm text-muted">
            {copy.bestSoFar.replace("{name}", best.name).replace("{score}", String(best.score))}
          </p>
        )}
        <label htmlFor={searchId} className="sr-only">
          {copy.search}
        </label>
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={copy.searchPlaceholder}
          className="min-h-11 rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        />
        {shown.length === 0 ? (
          <p role="status" className="text-sm text-muted">
            {copy.noMatch}
          </p>
        ) : (
          <div className="grid max-h-80 grid-cols-1 gap-1.5 overflow-y-auto p-0.5 sm:grid-cols-2">
            {shown.map((p) => (
              <label key={p.id} className={`${choiceClass} justify-start gap-2 px-3 text-left`}>
                <input
                  type="radio"
                  name={`best-${rating.key}`}
                  className="sr-only"
                  checked={playerId === p.id}
                  onChange={() => choose(p.id)}
                />
                <span className="w-6 shrink-0 text-right font-mono text-sm opacity-70">{p.shirtNumber ?? "–"}</span>
                <span className="truncate">{p.fullName}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {chosen && (
        <fieldset>
          <legend className="mb-1 font-semibold">{copy.scoreFor.replace("{name}", chosen.fullName)}</legend>
          <p className="mb-2 text-sm text-muted">{copy.ratingsHint}</p>
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
            {SCORES.map((s) => (
              <label key={s} className={choiceClass}>
                <input
                  type="radio"
                  name={`best-score-${rating.key}`}
                  value={s}
                  className="sr-only"
                  checked={score === s}
                  onChange={() => {
                    setScore(s);
                    setError("");
                  }}
                />
                <span>{s}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {onBack && (
            <button type="button" className={buttonClass} onClick={onBack} disabled={saving}>
              {copy.previous}
            </button>
          )}
          <button type="button" className={buttonClass} onClick={onSkip} disabled={saving}>
            {copy.skip}
          </button>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="min-h-11 rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink disabled:opacity-60"
        >
          {saving ? copy.saving : copy.save}
        </button>
      </div>
    </section>
  );
}
