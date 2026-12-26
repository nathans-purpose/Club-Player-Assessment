"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type DragEvent, type ReactNode } from "react";
import { GRID_COLUMNS, GRID_ROWS, placeSlots, placesUsed, GRID_PLACES, type CatalogEntry, type HomeCardId } from "@/lib/home/custom";
import type { HomeSize, HomeSlot } from "@/lib/home/summary";
import { resetHomeLayout, saveHomeLayout } from "./actions";

// Anpassa Hem (TJ, 2026-12-26), like arranging widgets on a phone: every card
// on Hem gets a minus to take it away and a switch between one and two
// places; cards are dragged to a new place, or in from the list on the right.
// Each change is saved at once. Buttons do everything dragging does, so a
// keyboard or a phone works as well as a mouse.

type Entry = CatalogEntry & { groupLabel: string };

const SAME = (a: readonly HomeSlot[], b: readonly HomeSlot[]) =>
  a.length === b.length && a.every((s, i) => s.card === b[i].card && s.size === b[i].size);

export function HomeEditor({
  clubId,
  area,
  roleName,
  roles,
  initial,
  standard,
  catalog,
  cards,
}: {
  clubId: string;
  area: string;
  roleName: string | null;
  roles: { area: string; name: string }[];
  initial: HomeSlot[];
  standard: HomeSlot[];
  catalog: Entry[];
  cards: Record<string, ReactNode>;
}) {
  const [slots, setSlots] = useState<HomeSlot[]>(initial);
  const [status, setStatus] = useState<{ kind: "idle" | "saved" | "error"; text?: string }>({ kind: "idle" });
  const [pending, startTransition] = useTransition();
  const [dragging, setDragging] = useState<{ from: "grid" | "list"; card: HomeCardId; size: HomeSize } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const byCard = useMemo(() => new Map(catalog.map((e) => [e.card, e])), [catalog]);
  const placed = placeSlots(slots) ?? [];
  const onHem = new Set(slots.map((s) => s.card));
  const isStandard = SAME(slots, standard);

  // The free places, to drop a card in.
  const free: { row: number; column: number }[] = [];
  for (let row = 0; row < GRID_ROWS; row++)
    for (let column = 0; column < GRID_COLUMNS; column++)
      if (!placed.some((p) => cover(p, row, column))) free.push({ row, column });

  function commit(next: HomeSlot[], why?: string) {
    if (!placeSlots(next)) {
      setStatus({ kind: "error", text: why ?? "Det får inte plats. Ta bort en ruta eller gör en mindre först." });
      return;
    }
    setSlots(next);
    setStatus({ kind: "idle" });
    startTransition(async () => {
      const result = await saveHomeLayout(clubId, area, next);
      setStatus(result.ok ? { kind: "saved", text: "Sparat. Hem ser ut så här nu." } : { kind: "error", text: result.message });
    });
  }

  const remove = (card: HomeCardId) => commit(slots.filter((s) => s.card !== card));
  const resize = (card: HomeCardId, size: HomeSize) => commit(slots.map((s) => (s.card === card ? { card, size } : s)));
  const move = (card: HomeCardId, step: -1 | 1) => {
    const i = slots.findIndex((s) => s.card === card);
    const j = i + step;
    if (i < 0 || j < 0 || j >= slots.length) return;
    const next = [...slots];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next, "Rutorna får inte plats i den ordningen. Prova att göra en av dem mindre.");
  };
  /** Puts a card before another one, or last; a card already on Hem moves there. */
  const put = (slot: HomeSlot, before: HomeCardId | null) => {
    const rest = slots.filter((s) => s.card !== slot.card);
    const at = before ? rest.findIndex((s) => s.card === before) : -1;
    const next = at < 0 ? [...rest, slot] : [...rest.slice(0, at), slot, ...rest.slice(at)];
    commit(next);
  };
  const reset = () => {
    setSlots(standard);
    setStatus({ kind: "idle" });
    startTransition(async () => {
      const result = await resetHomeLayout(clubId, area);
      setStatus(result.ok ? { kind: "saved", text: "Hem är som rollens Hem igen." } : { kind: "error", text: result.message });
    });
  };

  const onDragStart = (e: DragEvent, from: "grid" | "list", card: HomeCardId, size: HomeSize) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", card);
    setDragging({ from, card, size });
  };
  const onDrop = (e: DragEvent, before: HomeCardId | null) => {
    e.preventDefault();
    setOver(null);
    if (dragging && dragging.card !== before) put({ card: dragging.card, size: dragging.size }, before);
    setDragging(null);
  };
  const allowDrop = (key: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!dragging) return;
      e.preventDefault();
      if (over !== key) setOver(key);
    },
    onDragLeave: () => setOver((o) => (o === key ? null : o)),
  });

  const groups = [...new Set(catalog.map((e) => e.groupLabel))];

  return (
    <div className="home-editor flex flex-col gap-(--home-gap) [--home-gap:1rem]">
      <div className="card flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        <h1 className="text-lg font-semibold">Anpassa Hem</h1>
        {roles.length > 1 ? (
          <nav aria-label="Vilken roll" className="flex flex-wrap gap-1.5">
            {roles.map((r) => (
              <Link
                key={r.area}
                href={`/klubb/${clubId}/installningar/hem?roll=${r.area}`}
                aria-current={r.area === area ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium ${
                  r.area === area ? "bg-primary text-on-primary" : "bg-surface-muted hover:bg-surface"
                }`}
              >
                {r.name}
              </Link>
            ))}
          </nav>
        ) : (
          roleName && <span className="text-sm text-muted">{roleName}</span>
        )}
        <p className="text-sm text-muted" role="status" aria-live="polite" data-testid="home-editor-status">
          {pending ? "Sparar …" : status.kind === "error" ? <span className="text-danger">{status.text}</span> : status.text}
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            disabled={isStandard || pending}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface-muted px-3.5 text-sm font-medium hover:bg-surface disabled:opacity-50"
          >
            ↺ Återställ till rollens Hem
          </button>
          <Link
            href={`/klubb/${clubId}/hem${roles.length > 1 ? `?roll=${area}` : ""}`}
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary"
          >
            Klar
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-(--home-gap) lg:flex-row">
        <section aria-label="Din Hem" className="min-w-0 flex-1">
          <p className="mb-2 text-sm text-muted">
            {placesUsed(slots)} av {GRID_PLACES} platser används. Dra en ruta för att flytta den, eller använd pilarna.
          </p>
          <ol
            className="grid grid-cols-2 gap-(--home-gap) sm:auto-rows-[minmax(11rem,1fr)] max-sm:auto-rows-[13rem] lg:h-[max(34rem,calc(100dvh-15rem))] lg:grid-cols-3 lg:grid-rows-2"
            data-testid="home-editor-grid"
          >
            {placed.map(({ slot, row, column }, i) => {
              const entry = byCard.get(slot.card);
              const two = entry?.two ?? "wide";
              const key = `${slot.card}:${slot.size}`;
              return (
                <li
                  key={slot.card}
                  draggable
                  onDragStart={(e) => onDragStart(e, "grid", slot.card, slot.size)}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                  onDrop={(e) => onDrop(e, slot.card)}
                  {...allowDrop(slot.card)}
                  style={{ "--col": `${column + 1} / span ${slot.size === "wide" ? 2 : 1}`, "--row": `${row + 1} / span ${slot.size === "tall" ? 2 : 1}` } as React.CSSProperties}
                  className={`relative flex min-h-0 min-w-0 cursor-grab max-sm:flex-col rounded-[1.25rem] outline-2 -outline-offset-2 outline-dashed lg:[grid-column:var(--col)] lg:[grid-row:var(--row)] ${
                    slot.size === "wide" ? "max-lg:col-span-2" : ""
                  } ${over === slot.card ? "outline-primary" : "outline-primary/30"} ${dragging?.card === slot.card ? "opacity-40" : ""}`}
                  data-testid={`editor-tile-${slot.card}`}
                  data-size={slot.size}
                >
                  {/* The real card, shown but not clickable while arranging. */}
                  <div inert className="pointer-events-none flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[1.25rem] *:flex-1">
                    {cards[key] ?? <div className="card p-4 font-semibold">{entry?.label ?? slot.card}</div>}
                  </div>
                  <span className="sr-only">{entry?.label ?? slot.card}</span>
                  <button
                    type="button"
                    onClick={() => remove(slot.card)}
                    aria-label={`Ta bort ${entry?.label ?? slot.card}`}
                    className="absolute -top-4 -left-4 z-10 grid size-11 place-items-center"
                  >
                    <span aria-hidden className="grid size-7 place-items-center rounded-full bg-danger text-lg leading-none font-bold text-white shadow-md">
                      −
                    </span>
                  </button>
                  <div className="flex items-center gap-1 max-sm:justify-between max-sm:p-1.5 sm:absolute sm:right-2 sm:bottom-2">
                    <button
                      type="button"
                      onClick={() => move(slot.card, -1)}
                      disabled={i === 0}
                      aria-label={`Flytta ${entry?.label ?? slot.card} bakåt`}
                      className="grid size-11 place-items-center rounded-full bg-surface shadow-md disabled:opacity-40"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => move(slot.card, 1)}
                      disabled={i === placed.length - 1}
                      aria-label={`Flytta ${entry?.label ?? slot.card} framåt`}
                      className="grid size-11 place-items-center rounded-full bg-surface shadow-md disabled:opacity-40"
                    >
                      →
                    </button>
                    <div role="group" aria-label={`Storlek på ${entry?.label ?? slot.card}`} className="flex rounded-full bg-surface p-0.5 text-xs font-medium shadow-md">
                      <button
                        type="button"
                        aria-pressed={slot.size === "small"}
                        onClick={() => slot.size !== "small" && resize(slot.card, "small")}
                        className={`min-h-11 min-w-11 rounded-full px-3 ${slot.size === "small" ? "bg-primary text-on-primary" : "text-muted"}`}
                      >
                        1<span className="max-sm:sr-only"> ruta</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={slot.size !== "small"}
                        onClick={() => {
                          if (slot.size !== "small") return;
                          const other = two === "tall" ? "wide" : "tall";
                          const fitsOwn = placeSlots(slots.map((x) => (x.card === slot.card ? { card: x.card, size: two } : x))) !== null;
                          resize(slot.card, fitsOwn ? two : other);
                        }}
                        className={`min-h-11 min-w-11 rounded-full px-3 ${slot.size !== "small" ? "bg-primary text-on-primary" : "text-muted"}`}
                      >
                        2<span className="max-sm:sr-only"> rutor</span>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
            {free.map(({ row, column }) => (
              <li
                key={`free-${row}-${column}`}
                onDrop={(e) => onDrop(e, null)}
                {...allowDrop(`free-${row}-${column}`)}
                style={{ "--col": `${column + 1}`, "--row": `${row + 1}` } as React.CSSProperties}
                className={`grid place-items-center rounded-[1.25rem] border-2 border-dashed text-sm font-medium text-primary-ink lg:[grid-column:var(--col)] lg:[grid-row:var(--row)] ${
                  over === `free-${row}-${column}` ? "border-primary bg-primary/10" : "border-primary/30 bg-surface/40"
                }`}
                data-testid="editor-free"
              >
                {dragging ? "Släpp här" : "Tom plats"}
              </li>
            ))}
          </ol>
        </section>

        <aside aria-label="Lägg till rutor" tabIndex={0} className="card flex flex-col gap-2 p-4 lg:max-h-[calc(100dvh-10rem)] lg:w-80 lg:overflow-y-auto">
          <h2 className="font-semibold">Lägg till rutor</h2>
          <p className="text-sm text-muted">Dra in en ruta, eller tryck på storleken du vill ha.</p>
          {groups.map((group) => (
            <div key={group} className="flex flex-col gap-1.5">
              <h3 className="mt-2 text-xs font-semibold tracking-wide text-muted uppercase">{group}</h3>
              <ul className="flex flex-col gap-1.5">
                {catalog
                  .filter((e) => e.groupLabel === group)
                  .map((entry) => {
                    const added = onHem.has(entry.card);
                    const fits = (size: HomeSize) => placeSlots([...slots, { card: entry.card, size }]) !== null;
                    // Two places in the card's own shape, or the other one when only that fits.
                    const other = entry.two === "tall" ? "wide" : "tall";
                    const two: HomeSize = fits(entry.two) || !fits(other) ? entry.two : other;
                    return (
                      <li
                        key={entry.card}
                        draggable={!added}
                        onDragStart={(e) => onDragStart(e, "list", entry.card, fits("small") || !fits(two) ? "small" : two)}
                        onDragEnd={() => setDragging(null)}
                        className={`flex flex-col gap-1 rounded-xl bg-surface-muted px-3 py-2 ${added ? "border border-dashed border-border bg-transparent" : "cursor-grab"}`}
                        data-testid={`catalog-${entry.card}`}
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="flex-1 font-medium">{entry.label}</span>
                          {added && <span className="text-xs font-medium text-primary-ink">✓ på Hem</span>}
                        </div>
                        <span className="text-xs text-muted">{entry.body}</span>
                        {!added && (
                          <div className="flex gap-1.5">
                            {(["small", two] as const).map((size) => (
                              <button
                                key={size}
                                type="button"
                                disabled={!fits(size)}
                                onClick={() => commit([...slots, { card: entry.card, size }])}
                                className="min-h-11 rounded-full bg-surface px-3 text-xs font-medium text-primary-ink shadow-sm disabled:opacity-40"
                                aria-label={`Lägg till ${entry.label}, ${size === "small" ? "1 ruta" : `2 rutor ${size === "tall" ? "stående" : "liggande"}`}`}
                              >
                                + {size === "small" ? "1 ruta" : size === "tall" ? "2 rutor, stående" : "2 rutor, liggande"}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
          <p className="mt-auto border-t border-border pt-3 text-xs text-muted">
            🔒 Här finns bara rutor från sidor du redan får se. Hem visar samma uppgifter som sidorna själva.
          </p>
        </aside>
      </div>
    </div>
  );
}

function cover(p: { slot: HomeSlot; row: number; column: number }, row: number, column: number): boolean {
  const w = p.slot.size === "wide" ? 2 : 1;
  const h = p.slot.size === "tall" ? 2 : 1;
  return row >= p.row && row < p.row + h && column >= p.column && column < p.column + w;
}
