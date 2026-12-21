"use client";

import { useState, useTransition } from "react";
import { MAX_LEVEL_LABELS, type MaxLevel, type Part } from "@/lib/playing-idea/staff";
import { addNote, deleteNote, setNoteVisibility } from "./actions";
import { VoiceInput } from "./voice-input";
import { buttonAdd, buttonDanger, card, input } from "./ui";

type Note = { id: string; body: string; maxLevel: MaxLevel; author: string; mine: boolean };

/** Free-text lines for a part, each with who may see it. */
export function NotesEditor({
  clubId,
  part,
  notes,
  canWrite,
  levels,
  prompt,
  title,
}: {
  clubId: string;
  part: Part;
  notes: Note[];
  canWrite: boolean;
  levels: MaxLevel[];
  prompt: string;
  title: string;
}) {
  const [text, setText] = useState("");
  const [level, setLevel] = useState<MaxLevel>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: true } | { ok: false; message: string }>, onError?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.message);
        onError?.();
      }
    });
  }

  const levelSelect = (value: MaxLevel, onChange: (l: MaxLevel) => void, label: string) =>
    levels.length > 1 && (
      <label className="flex items-center gap-1 text-sm">
        <span className="sr-only">{label}</span>
        <select
          value={String(value)}
          onChange={(e) => onChange(e.target.value === "null" ? null : (Number(e.target.value) as 1 | 2))}
          className={`min-h-11 rounded-lg border px-2 ${value ? "border-danger/50 bg-danger/10" : "border-border bg-surface"}`}
        >
          {levels.map((l) => (
            <option key={String(l)} value={String(l)}>
              {l ? "🔒 " : ""}
              {MAX_LEVEL_LABELS[String(l) as "null" | "1" | "2"]}
            </option>
          ))}
        </select>
      </label>
    );

  return (
    <section className={card} aria-labelledby={`notes-${part}`}>
      <h2 id={`notes-${part}`} className="text-lg font-semibold">
        {title}
      </h2>
      {notes.length === 0 && !canWrite && <p className="mt-1 text-muted">Inget skrivet ännu.</p>}
      <ul className="mt-2 flex flex-col divide-y divide-border">
        {notes.map((note) => (
          <li key={note.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p>{note.body}</p>
              <p className="text-xs text-muted">{note.author}</p>
            </div>
            {canWrite && (
              <div className="flex items-center gap-2">
                {levelSelect(note.maxLevel, (l) => run(() => setNoteVisibility(clubId, note.id, l)), `Vem ser ${note.body}`)}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => deleteNote(clubId, note.id))}
                  className={buttonDanger}
                >
                  Ta bort
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canWrite && (
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            // Clear at once so a next line typed during the save is kept; restore on failure.
            const [body, bodyLevel] = [text, level];
            setText("");
            setLevel(null);
            run(
              () => addNote(clubId, part, body, bodyLevel),
              () => {
                setText((t) => t || body);
                setLevel(bodyLevel);
              },
            );
          }}
        >
          <label htmlFor={`note-${part}`} className="text-sm font-medium">
            {prompt}
          </label>
          <textarea
            id={`note-${part}`}
            value={text}
            maxLength={500}
            rows={part === "game" ? 4 : 2}
            onChange={(e) => setText(e.target.value)}
            className={`${input} py-2`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <VoiceInput onText={(spoken) => setText((t) => (t ? `${t} ${spoken}` : spoken))} />
            {levelSelect(level, setLevel, "Vem ser raden")}
            <button type="submit" disabled={pending || !text.trim()} className={buttonAdd}>
              Lägg till
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
