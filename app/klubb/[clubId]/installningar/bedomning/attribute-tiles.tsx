"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  ATTRIBUTE_GROUP_LABELS,
  ATTRIBUTE_GROUPS,
  ATTRIBUTES,
  type AttributeKey,
  type Importance,
} from "@/lib/playing-idea/attributes";

export type Selection = Partial<Record<AttributeKey, Importance>>;

export type Tile = {
  id: string;
  title: string;
  /** The attributes that can be picked in this tile, in list order. */
  options: AttributeKey[];
  selected: Selection;
};

type SaveResult = { ok: true } | { ok: false; message: string };

/**
 * Bedömning's small tiles (TJ 2026-12-27): each shows what is picked; a press
 * opens a pop-up with every option to tick, and Spara saves that tile. With
 * `important`, a picked attribute can also be marked Viktigt (per position).
 */
export function AttributeTiles({
  tiles,
  canEdit,
  important = false,
  max,
  wide = false,
  onSave,
}: {
  tiles: Tile[];
  /** Four to a row on wide screens instead of three. */
  wide?: boolean;
  canEdit: boolean;
  important?: boolean;
  /** Most picks per tile. */
  max?: number;
  onSave: (tileId: string, selection: Selection) => Promise<SaveResult>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const tile = tiles.find((t) => t.id === open) ?? null;

  return (
    <>
      <ul className={`grid auto-rows-fr gap-3 sm:grid-cols-2 ${wide ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {tiles.map((t) => (
          <li key={t.id} className="flex">
            <TileButton tile={t} canEdit={canEdit} important={important} onOpen={() => setOpen(t.id)} />
          </li>
        ))}
      </ul>
      {tile && (
        <PickDialog
          key={tile.id}
          tile={tile}
          important={important}
          max={max}
          onClose={() => setOpen(null)}
          onSave={(selection) => onSave(tile.id, selection)}
        />
      )}
    </>
  );
}

function TileButton({ tile, canEdit, important, onOpen }: { tile: Tile; canEdit: boolean; important: boolean; onOpen: () => void }) {
  const picked = tile.options.filter((k) => tile.selected[k]);
  // Viktigt first, so what matters most is read first.
  const ordered = important ? [...picked].sort((a, b) => (tile.selected[b] ?? 0) - (tile.selected[a] ?? 0)) : picked;
  const body = (
    <>
      <span className="flex w-full items-baseline justify-between gap-2">
        <span className="font-semibold">{tile.title}</span>
        <span className="text-sm text-muted tabular-nums">
          {picked.length} av {tile.options.length}
        </span>
      </span>
      <span className="mt-2 flex flex-wrap gap-1.5">
        {ordered.length === 0 ? (
          <span className="text-sm text-muted">Inga valda</span>
        ) : (
          ordered.map((k) => (
            <span
              key={k}
              className={`rounded-full px-2 py-0.5 text-xs ${
                important && tile.selected[k] === 3 ? "bg-primary font-semibold text-on-primary" : "bg-surface-muted"
              }`}
            >
              {ATTRIBUTES[k].name}
            </span>
          ))
        )}
      </span>
    </>
  );
  const className =
    "card flex w-full flex-col items-start p-4 text-left focus-visible:outline-2 focus-visible:outline-primary-ink";
  return canEdit ? (
    <button type="button" onClick={onOpen} className={`${className} hover:bg-surface-muted`} aria-label={`${tile.title}, ändra`}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

function PickDialog({
  tile,
  important,
  max,
  onClose,
  onSave,
}: {
  tile: Tile;
  important: boolean;
  max?: number;
  onClose: () => void;
  onSave: (selection: Selection) => Promise<SaveResult>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [draft, setDraft] = useState<Selection>(tile.selected);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const count = tile.options.filter((k) => draft[k]).length;
  const full = max !== undefined && count >= max;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  function toggle(key: AttributeKey) {
    setError(null);
    setDraft((d) => {
      const next = { ...d };
      if (next[key]) delete next[key];
      else next[key] = 2;
      return next;
    });
  }

  function toggleImportant(key: AttributeKey) {
    setDraft((d) => ({ ...d, [key]: d[key] === 3 ? 2 : 3 }));
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await onSave(draft);
      if (result.ok) onClose();
      else setError(result.message);
    });
  }

  const groups = ATTRIBUTE_GROUPS.map((g) => ({ group: g, keys: tile.options.filter((k) => ATTRIBUTES[k].group === g) })).filter(
    (g) => g.keys.length > 0,
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/40"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-lg font-bold">
            {tile.title}
          </h2>
          <span className="text-sm text-muted tabular-nums" aria-live="polite">
            {max !== undefined ? `${count} av högst ${max}` : `${count} valda`}
          </span>
          <button type="button" onClick={onClose} aria-label="Stäng" className="ml-auto size-11 rounded-full text-xl hover:bg-surface-muted">
            ×
          </button>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto px-4 py-3">
          {groups.map(({ group, keys }) => (
            <fieldset key={group} className="flex flex-col gap-2">
              {groups.length > 1 && <legend className="mb-1 text-sm font-semibold text-muted">{ATTRIBUTE_GROUP_LABELS[group]}</legend>}
              <div className="flex flex-wrap gap-2">
                {keys.map((k) => {
                  const on = Boolean(draft[k]);
                  return (
                    <span key={k} className="inline-flex">
                      <button
                        type="button"
                        aria-pressed={on}
                        disabled={pending || (!on && full)}
                        onClick={() => toggle(k)}
                        className={`min-h-11 border border-border px-3 text-sm ${
                          important && on ? "rounded-l-full border-r-0" : "rounded-full"
                        } hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-on-primary disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary-ink`}
                      >
                        {on ? "✓ " : ""}
                        {ATTRIBUTES[k].name}
                      </button>
                      {important && on && (
                        <button
                          type="button"
                          aria-pressed={draft[k] === 3}
                          aria-label={`${ATTRIBUTES[k].name} viktigt`}
                          disabled={pending}
                          onClick={() => toggleImportant(k)}
                          className="min-h-11 rounded-r-full border border-primary px-2.5 text-sm text-muted hover:bg-surface-muted aria-pressed:bg-primary-ink aria-pressed:text-on-primary focus-visible:outline-2 focus-visible:outline-primary-ink"
                          title="Viktigt"
                        >
                          {draft[k] === 3 ? "★" : "☆"}
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        {error && (
          <p role="alert" className="mx-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted">
            Avbryt
          </button>
          <button
            type="button"
            onClick={save}
            disabled={pending}
            className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:brightness-95 disabled:opacity-60"
          >
            {pending ? "Sparar …" : "Spara"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
