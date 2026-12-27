"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import type { AssessmentStatus } from "@/lib/calc";

export type AssessPlayer = {
  id: string;
  shirtNumber: string | null;
  fullName: string;
  status: "none" | AssessmentStatus;
};

export type AssessCopy = {
  label: string;
  placeholder: string;
  left: string;
  noMatch: string;
  allDone: string;
  progress: string;
  add: string;
  status: Record<AssessPlayer["status"], string>;
};

const MAX_SHOWN = 8;

const ICON_BUTTON =
  "glass inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

const STATUS_CLASS: Record<AssessPlayer["status"], string> = {
  none: "border-border bg-surface-muted text-muted",
  draft: "border-scale-mid bg-scale-mid/20",
  submitted: "border-primary/40 bg-primary/10 text-primary-ink",
  skipped: "border-dashed border-border bg-surface text-muted",
};

function normalize(text: string) {
  return text
    .toLocaleLowerCase("sv")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

/**
 * Bedöm spelare straight from Trupp's squad list: a search box that, empty, lists the
 * players the leader has left to assess, and opens the player card on a
 * pick. Follows the ARIA combobox pattern (arrows, Enter, Esc).
 */
export function AssessSearch({
  clubId,
  players,
  done,
  total,
  addHref,
  copy,
}: {
  clubId: string;
  players: AssessPlayer[];
  done: number;
  /** Players to assess, skipped ones not counted. */
  total: number;
  /** Only admins add players; null hides the button. */
  addHref: string | null;
  copy: AssessCopy;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Folded to a magnifier icon until pressed, to keep the page calm.
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const listId = useId();

  const q = normalize(query.trim());
  const left = players.filter(
    (p) => p.status === "none" || p.status === "draft",
  );
  const matches = q
    ? players.filter(
        (p) => normalize(p.fullName).includes(q) || (p.shirtNumber ?? "") === q,
      )
    : left;
  const shown = matches.slice(0, MAX_SHOWN);
  const href = (p: AssessPlayer) => `/klubb/${clubId}/spelare/${p.id}`;

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false);
        if (!query) setExpanded(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, query]);

  useEffect(() => {
    if (expanded) inputRef.current?.focus();
  }, [expanded]);

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      if (shown.length === 0) return;
      setActive((i) =>
        e.key === "ArrowDown"
          ? (i + 1) % shown.length
          : (i - 1 + shown.length) % shown.length,
      );
    } else if (e.key === "Enter" && open && shown[active]) {
      e.preventDefault();
      router.push(href(shown[active]));
    } else if (e.key === "Escape") {
      if (open) setOpen(false);
      else if (query) setQuery("");
      else setExpanded(false);
    }
  }

  const emptyText = q ? copy.noMatch : copy.allDone;

  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {!expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label={copy.label}
          title={copy.label}
          className={ICON_BUTTON}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="6" />
            <path d="M20 20l-4.5-4.5" />
          </svg>
        </button>
      )}
      <div ref={wrapRef} hidden={!expanded} className="relative w-full sm:w-72">
        <label htmlFor={inputId} className="sr-only">
          {copy.label}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && shown[active] ? `${listId}-${shown[active].id}` : undefined
          }
          value={query}
          placeholder={copy.placeholder}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="glass min-h-11 w-full rounded-full px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        />
        <div
          hidden={!open}
          className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-lg border border-border bg-surface shadow-lg sm:left-auto sm:w-80"
        >
          {!q && left.length > 0 && (
            <p className="px-3 pt-2 text-xs font-semibold text-muted">
              {copy.left}
            </p>
          )}
          <ul
            id={listId}
            role="listbox"
            aria-label={copy.label}
            className="max-h-80 overflow-y-auto py-1"
          >
            {shown.map((p, i) => (
              <li
                key={p.id}
                id={`${listId}-${p.id}`}
                role="option"
                aria-selected={i === active}
                onPointerEnter={() => setActive(i)}
              >
                <Link
                  href={href(p)}
                  tabIndex={-1}
                  className={`flex min-h-11 items-center gap-2 px-3 text-sm ${i === active ? "bg-surface-muted" : ""}`}
                >
                  <span className="w-6 shrink-0 text-right font-mono text-xs text-muted">
                    {p.shirtNumber ?? "–"}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {p.fullName}
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-2 text-xs leading-5 ${STATUS_CLASS[p.status]}`}
                  >
                    {copy.status[p.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {shown.length === 0 && (
            <p role="status" className="px-3 pb-3 text-sm text-muted">
              {emptyText}
            </p>
          )}
        </div>
      </div>
      <Link
        href={`/klubb/${clubId}/spelare`}
        className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        {copy.progress
          .replace("{done}", String(done))
          .replace("{total}", String(total))}
      </Link>
      {addHref && (
        <Link
          href={addHref}
          aria-label={copy.add}
          title={copy.add}
          className={ICON_BUTTON}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
      )}
    </div>
  );
}
