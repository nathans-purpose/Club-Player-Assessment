"use client";

import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { catalogEntry, fitByShrinking, GRID_PLACES, phoneFillsRow, type HomeCardId } from "@/lib/home/custom";
import type { HomeSlot } from "@/lib/home/summary";
import type { EditorProps } from "./home-editor";
import { useHomeLayout } from "./use-home-layout";

// Anpassa Hem on a phone (TJ, 2026-12-31: "helt kaos", very hard to change).
// The computer's editor squeezed a 3×2 grid, size switches and a long list
// into a narrow column, and dragging doesn't work with a finger. Here the
// phone's own Hem is shown as it really looks, one screen high:
// - tap a tile to choose it, then move it earlier or later, or remove it;
// - the minus in a tile's corner removes it straight away;
// - "Lägg till" opens a sheet with the cards the member may add, one tap each.
// Sizes don't show on a phone (every card is one tile there), so they are not
// asked. When a card doesn't fit the computer's six places any more, cards
// with two places there become one, and the status line says so.

const MAX_TILES = GRID_PLACES;
const spring = { type: "spring", stiffness: 520, damping: 40, mass: 0.8 } as const;

export function PhoneHomeEditor({ clubId, area, saveKey, extra, roleName, roles, initial, standard, catalog, cards }: EditorProps) {
  const { slots, status, setStatus, pending, commit, reset } = useHomeLayout(clubId, saveKey, initial, standard);
  const [chosen, setChosen] = useState<HomeCardId | null>(null);
  const [adding, setAdding] = useState(false);
  const label = (card: HomeCardId) => catalogEntry(card)?.label ?? card;
  const isStandard = slots.length === standard.length && slots.every((s, i) => s.card === standard[i].card && s.size === standard[i].size);
  const onHem = useMemo(() => new Set(slots.map((s) => s.card)), [slots]);
  const groups = [...new Set(catalog.map((e) => e.groupLabel))];
  const full = slots.length >= MAX_TILES;

  // The order the phone shows them in: the board's Närmaste always last.
  const shown = [...slots.filter((s) => s.card !== "upcoming"), ...slots.filter((s) => s.card === "upcoming")];
  const chosenIndex = chosen ? shown.findIndex((s) => s.card === chosen) : -1;

  /** Saves the cards, making room on the computer's Hem when needed. */
  function save(next: HomeSlot[], done: string) {
    const fitted = fitByShrinking(next);
    if (!fitted) {
      setStatus({ kind: "error", text: `Hem har plats för ${MAX_TILES} rutor. Ta bort en först.` });
      return false;
    }
    const note = fitted.shrunk.length ? ` ${fitted.shrunk.map(label).join(" och ")} blev 1 ruta på datorn så att allt får plats.` : "";
    return commit(fitted.slots, undefined, `${done}${note}`);
  }

  const remove = (card: HomeCardId) => {
    if (chosen === card) setChosen(null);
    save(
      slots.filter((s) => s.card !== card),
      `${label(card)} är borttagen.`,
    );
  };
  const move = (step: -1 | 1) => {
    if (!chosen) return;
    const i = shown.findIndex((s) => s.card === chosen);
    const j = i + step;
    if (i < 0 || j < 0 || j >= shown.length) return;
    const next = [...shown];
    [next[i], next[j]] = [next[j], next[i]];
    save(next, "Sparat.");
  };
  const add = (card: HomeCardId) => {
    if (save([...slots, { card, size: "small" }], `${label(card)} är tillagd.`)) {
      setAdding(false);
      setChosen(card);
    }
  };

  // Escape closes the sheet, or lets go of the chosen tile.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (adding) setAdding(false);
      else setChosen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [adding]);

  const statusText = pending ? "Sparar …" : status.text;

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      <div data-phone-full className="home-editor home-page flex h-[calc(100dvh-1.75rem)] min-h-[34rem] flex-col gap-(--home-gap)">
        {/* The heading row sits between the menu button and the icons at the top right. */}
        <div className="mr-[6.25rem] ml-[3.25rem] flex min-h-11 items-center gap-1.5">
          <h1 className="truncate text-xl font-semibold">Anpassa Hem</h1>
          <InfoTip label="Så anpassar du Hem">
            Tryck på en ruta för att välja den och flytta den med pilarna. Minuset tar bort rutan. Med Lägg till väljer du nya rutor. Allt sparas direkt.
          </InfoTip>
        </div>

        {roles.length > 1 ? (
          <nav aria-label="Vilken roll" className="flex flex-wrap gap-1.5">
            {roles.map((r) => (
              <Link
                key={r.area}
                href={`/klubb/${clubId}/installningar/hem?roll=${r.area}`}
                aria-current={r.area === area ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium ${
                  r.area === area ? "bg-primary text-on-primary" : "bg-surface-muted"
                }`}
              >
                {r.name}
              </Link>
            ))}
          </nav>
        ) : null}

        {extra}

        <p className="-my-1 line-clamp-2 min-h-5 text-sm text-muted" role="status" aria-live="polite" data-testid="home-editor-status">
          {status.kind === "error" && !pending ? <span className="text-danger">{statusText}</span> : statusText ?? `${roleName ?? "Din Hem"} · ${slots.length} av ${MAX_TILES} rutor`}
        </p>

        {/* Hem as the phone shows it: two tiles a row, sharing the screen. */}
        <ol
          aria-label="Din Hem"
          className="grid min-h-0 flex-1 grid-cols-2 auto-rows-[minmax(0,1fr)] gap-(--home-gap)"
          data-testid="home-editor-grid"
          onClick={(e) => e.target === e.currentTarget && setChosen(null)}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((slot, i) => {
              const isChosen = chosen === slot.card;
              const card = cards[`${slot.card}:${slot.size}`] ?? cards[`${slot.card}:small`];
              return (
                <motion.li
                  layout
                  key={slot.card}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: chosen && !isChosen ? 0.55 : 1, scale: isChosen ? 1.02 : 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  className={`relative flex min-h-0 min-w-0 rounded-[1.25rem] ${phoneFillsRow(shown, i) ? "col-span-2" : ""} ${
                    isChosen ? "z-10 ring-3 ring-primary ring-offset-2 ring-offset-transparent" : ""
                  }`}
                  data-testid={`editor-tile-${slot.card}`}
                  data-size={slot.size}
                >
                  {/* The real card, shown but not clickable while arranging. */}
                  <div inert className="pointer-events-none flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[1.25rem] *:flex-1">
                    {card ?? <div className="card p-3 font-semibold">{label(slot.card)}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setChosen(isChosen ? null : slot.card)}
                    aria-pressed={isChosen}
                    aria-label={`Välj ${label(slot.card)}`}
                    className="absolute inset-0 rounded-[1.25rem] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                  <button
                    type="button"
                    onClick={() => remove(slot.card)}
                    aria-label={`Ta bort ${label(slot.card)}`}
                    className="absolute -top-[1.125rem] -left-[1.125rem] z-20 grid size-11 place-items-center"
                  >
                    <span aria-hidden className="grid size-6 place-items-center rounded-full bg-danger text-base leading-none font-bold text-white shadow-md">
                      −
                    </span>
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
          {shown.length === 0 && (
            <li className="col-span-2 grid place-items-center rounded-[1.25rem] border-2 border-dashed border-primary/30 text-sm font-medium text-primary-ink">Tom Hem</li>
          )}
        </ol>

        {/* Within reach of the thumb: what can be done with the chosen tile, or with Hem. */}
        <div className="card flex min-h-[3.75rem] items-center gap-2 p-2" data-testid="home-editor-bar">
          {chosen ? (
            <>
              <span className="min-w-0 flex-1 truncate pl-2 text-sm font-semibold">{label(chosen)}</span>
              <button
                type="button"
                onClick={() => move(-1)}
                disabled={chosenIndex <= 0 || pending}
                aria-label={`Flytta ${label(chosen)} bakåt`}
                className="grid size-11 place-items-center rounded-full bg-surface-muted text-lg disabled:opacity-40"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                disabled={chosenIndex < 0 || chosenIndex >= shown.length - 1 || pending}
                aria-label={`Flytta ${label(chosen)} framåt`}
                className="grid size-11 place-items-center rounded-full bg-surface-muted text-lg disabled:opacity-40"
              >
                →
              </button>
              <button type="button" onClick={() => remove(chosen)} className="min-h-11 rounded-full bg-danger/10 px-3 text-sm font-medium text-danger">
                Ta bort
              </button>
              <button type="button" onClick={() => setChosen(null)} aria-label="Klar med rutan" className="grid size-11 place-items-center rounded-full bg-primary font-bold text-on-primary">
                ✓
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-surface-muted px-3 text-sm font-semibold text-primary-ink"
              >
                <span aria-hidden className="text-lg leading-none">+</span> Lägg till
              </button>
              <button
                type="button"
                onClick={reset}
                disabled={isStandard || pending}
                aria-label="Återställ till rollens Hem"
                className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface-muted px-3 text-sm font-medium disabled:opacity-40"
              >
                ↺ Återställ
              </button>
              <Link
                href={`/klubb/${clubId}/hem${roles.length > 1 ? `?roll=${area}` : ""}`}
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary"
              >
                Klar
              </Link>
            </>
          )}
        </div>

        {/* Lägg till: a sheet from the bottom, one row per card the member may add. */}
        <AnimatePresence>
          {adding && (
            <>
              <motion.div
                key="shade"
                className="fixed inset-0 z-40 bg-black/30"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setAdding(false)}
                aria-hidden
              />
              <motion.section
                key="sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Lägg till rutor"
                className="fixed inset-x-0 bottom-0 z-50 flex max-h-[80dvh] flex-col rounded-t-[1.5rem] bg-surface pb-[max(env(safe-area-inset-bottom),0.75rem)] shadow-2xl"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
              >
                <div className="flex items-center gap-2 border-b border-border px-4 py-2">
                  <h2 className="flex-1 font-semibold">Lägg till rutor</h2>
                  <span className="text-xs text-muted">
                    {slots.length} av {MAX_TILES}
                  </span>
                  <button type="button" onClick={() => setAdding(false)} aria-label="Stäng" className="grid size-11 place-items-center rounded-full text-lg">
                    ✕
                  </button>
                </div>
                {full && <p className="px-4 pt-2 text-sm text-danger">Hem är full. Ta bort en ruta först.</p>}
                <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-2">
                  {groups.map((group) => (
                    <div key={group}>
                      <h3 className="mt-3 mb-1 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{group}</h3>
                      <ul className="flex flex-col gap-1">
                        {catalog
                          .filter((e) => e.groupLabel === group)
                          .map((entry) => {
                            const added = onHem.has(entry.card);
                            return (
                              <li key={entry.card} data-testid={`catalog-${entry.card}`}>
                                <button
                                  type="button"
                                  disabled={added || full || pending}
                                  onClick={() => add(entry.card)}
                                  aria-label={added ? `${entry.label}, på Hem` : `Lägg till ${entry.label}`}
                                  className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface-muted px-3 py-2 text-left disabled:bg-transparent"
                                >
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate font-medium">{entry.label}</span>
                                    <span className="block truncate text-xs text-muted">{entry.body}</span>
                                  </span>
                                  {added ? (
                                    <span className="shrink-0 text-xs font-medium text-primary-ink">✓ på Hem</span>
                                  ) : (
                                    <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full bg-primary text-lg leading-none text-on-primary ${full ? "opacity-40" : ""}`}>
                                      +
                                    </span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  ))}
                </div>
              </motion.section>
            </>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
