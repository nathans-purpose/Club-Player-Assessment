"use client";

import { useState, useTransition } from "react";
import { effectiveValue, SECTIONS, type Answers, type Question } from "@/lib/playing-idea/questions";
import { MAX_LEVEL_LABELS, type MaxLevel } from "@/lib/playing-idea/staff";
import { saveAnswer } from "./actions";
import { card, segment, segments } from "./ui";

type Props = {
  clubId: string;
  sections: string[];
  answers: Answers;
  maxLevels: Record<string, MaxLevel>;
  authors: Record<string, string>;
  /** Whether the member fills in this part (their role, or an admin standing in). */
  canWrite: boolean;
  levels: MaxLevel[];
};

/**
 * One card per section: the basic question first, then its details. A detail
 * shows the value implied by the basic answer until someone changes it.
 */
export function SectionsEditor({ clubId, sections, answers: initial, maxLevels: initialLevels, authors, canWrite, levels }: Props) {
  const [answers, setAnswers] = useState<Answers>(initial);
  const [maxLevels, setMaxLevels] = useState(initialLevels);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Follow the server after a refresh (another writer, a preset).
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    setAnswers(initial);
    setMaxLevels(initialLevels);
  }

  function save(key: string, value: string | null, level: MaxLevel = maxLevels[key] ?? null) {
    const previous = answers;
    setAnswers((a) => {
      const next = { ...a };
      if (value === null) delete next[key];
      else next[key] = value;
      return next;
    });
    setMaxLevels((m) => ({ ...m, [key]: level }));
    setError(null);
    startTransition(async () => {
      const result = await saveAnswer(clubId, key, value, level);
      if (!result.ok) {
        setAnswers(previous);
        setError(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      {SECTIONS.filter((s) => sections.includes(s.key)).map((section) => {
        const changed = section.details.filter(
          (q) => answers[q.key] !== undefined && answers[q.key] !== q.derive?.(answers),
        ).length;
        const expanded = open[section.key] ?? changed > 0;
        return (
          <section key={section.key} className={card} aria-labelledby={`section-${section.key}`}>
            <h2 id={`section-${section.key}`} className="text-lg font-semibold">
              {section.title}
            </h2>
            <p className="text-sm text-muted">{section.intro}</p>
            <div className="mt-3">
              <QuestionRow
                question={section.basic}
                answers={answers}
                maxLevel={maxLevels[section.basic.key] ?? null}
                author={authors[section.basic.key]}
                canWrite={canWrite}
                levels={levels}
                onSave={save}
                basic
              />
            </div>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={`details-${section.key}`}
              onClick={() => setOpen((o) => ({ ...o, [section.key]: !expanded }))}
              className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-ink underline"
            >
              {expanded ? "Dölj fördjupningen" : "Fördjupa"} ({section.details.length} detaljer
              {changed > 0 ? `, ${changed} ändrade` : ""})
            </button>
            {expanded && (
              <div id={`details-${section.key}`} className="mt-1 flex flex-col divide-y divide-border">
                {section.details.map((q) => (
                  <QuestionRow
                    key={q.key}
                    question={q}
                    answers={answers}
                    maxLevel={maxLevels[q.key] ?? null}
                    author={authors[q.key]}
                    canWrite={canWrite}
                    levels={levels}
                    onSave={save}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function QuestionRow({
  question,
  answers,
  maxLevel,
  author,
  canWrite,
  levels,
  onSave,
  basic = false,
}: {
  question: Question;
  answers: Answers;
  maxLevel: MaxLevel;
  author: string | undefined;
  canWrite: boolean;
  levels: MaxLevel[];
  onSave: (key: string, value: string | null, level?: MaxLevel) => void;
  basic?: boolean;
}) {
  const stored = answers[question.key];
  const derived = question.derive?.(answers);
  const value = effectiveValue(question, answers);
  const isChanged = !basic && stored !== undefined && stored !== derived;
  const labelId = `q-${question.key.replace(/\./g, "-")}`;

  return (
    <div className={`flex flex-col gap-2 ${basic ? "" : "py-3"} sm:flex-row sm:items-center sm:justify-between sm:gap-4`}>
      <div className="flex flex-col">
        <span id={labelId} className={basic ? "font-semibold" : "font-medium"}>
          {question.label}
        </span>
        <span className="text-xs text-muted">
          {basic
            ? stored === undefined
              ? "Inte besvarad"
              : author && `Ifyllt av ${author}`
            : isChanged
              ? `Ändrad${author ? ` av ${author}` : ""}`
              : derived !== undefined
                ? "Från grundfrågan"
                : "Svara på grundfrågan först, eller välj själv"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-labelledby={labelId} className={segments}>
          {question.options.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={value === option.value}
              disabled={!canWrite}
              onClick={() => onSave(question.key, option.value)}
              className={segment}
            >
              {option.label}
            </button>
          ))}
        </div>
        {canWrite && isChanged && (
          <button
            type="button"
            onClick={() => onSave(question.key, null)}
            className="min-h-11 px-2 text-sm underline"
          >
            Återställ
          </button>
        )}
        {canWrite && levels.length > 1 && stored !== undefined && (
          <label className="flex items-center gap-1 text-sm">
            <span className="sr-only">Vem ser svaret på {question.label}</span>
            <select
              value={String(maxLevel)}
              onChange={(e) => onSave(question.key, stored, e.target.value === "null" ? null : (Number(e.target.value) as 1 | 2))}
              className={`min-h-11 rounded-lg border px-2 ${maxLevel ? "border-danger/50 bg-danger/10" : "border-border bg-surface"}`}
            >
              {levels.map((l) => (
                <option key={String(l)} value={String(l)}>
                  {l ? "🔒 " : ""}
                  {MAX_LEVEL_LABELS[String(l) as "null" | "1" | "2"]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
