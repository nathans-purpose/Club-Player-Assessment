"use client";

import Link from "next/link";
import { useState, useTransition, type DragEvent } from "react";
import { MenuIcon as Icon } from "@/components/menu-icon";
import { setMenuPlace, useMenuPlace, type MenuPlace } from "@/components/side-rail";
import {
  MAX_SECTION_NAME,
  MAX_SECTIONS,
  sameSections,
  type MenuSection,
} from "@/lib/navigation/layout";
import type { MenuItem } from "@/lib/navigation/menu";
import { resetMenuLayout, saveMenuLayout } from "./actions";

// Anpassa menyn (TJ, 2026-12-26): the side menu's pages are dragged into the
// order the member wants, under headings they name themselves, or all
// together under none. Each change is saved at once and the menu on the left
// follows it. Arrows and a "Flytta till" choice do everything dragging does,
// so a keyboard or a phone works as well as a mouse.

type Drag = { item: MenuItem } | null;

export function MenuEditor({
  clubId,
  labels,
  initial,
  initialHidden,
  standard,
  moreCount,
}: {
  clubId: string;
  labels: Record<MenuItem, string>;
  initial: MenuSection[];
  /** Pages hidden from the menu (TJ, 2026-12-26): still in the list here, to show again. */
  initialHidden: MenuItem[];
  standard: MenuSection[];
  /** Pages an admin has under "Fler sidor": they stay there, last in the menu. */
  moreCount: number;
}) {
  const [sections, setSections] = useState<MenuSection[]>(initial);
  const [hidden, setHidden] = useState<MenuItem[]>(initialHidden);
  const [status, setStatus] = useState<{
    kind: "idle" | "saved" | "error";
    text?: string;
  }>({ kind: "idle" });
  const [pending, startTransition] = useTransition();
  const [dragging, setDragging] = useState<Drag>(null);
  const [over, setOver] = useState<string | null>(null);
  const [focusName, setFocusName] = useState<number | null>(null);
  const isStandard = sameSections(sections, standard) && hidden.length === 0;
  const together = sections.length === 1 && !sections[0].name;

  function commit(next: MenuSection[], nextHidden: MenuItem[] = hidden) {
    setSections(next);
    setHidden(nextHidden);
    setStatus({ kind: "idle" });
    startTransition(async () => {
      const result = await saveMenuLayout(clubId, next, nextHidden);
      setStatus(
        result.ok
          ? { kind: "saved", text: "Sparat. Menyn ser ut så här nu." }
          : { kind: "error", text: result.message },
      );
    });
  }

  const where = (item: MenuItem) => {
    for (let s = 0; s < sections.length; s++) {
      const i = sections[s].items.indexOf(item);
      if (i >= 0) return { s, i };
    }
    return null;
  };

  /** Puts an item in a part, before another item or last. */
  const put = (item: MenuItem, s: number, before: MenuItem | null) => {
    const next = sections.map((x) => ({
      ...x,
      items: x.items.filter((i) => i !== item),
    }));
    const items = next[s].items;
    const at = before ? items.indexOf(before) : -1;
    items.splice(at < 0 ? items.length : at, 0, item);
    commit(next);
  };

  /** One step up or down; past the edge of a part it moves into the next one. */
  const step = (item: MenuItem, dir: -1 | 1) => {
    const pos = where(item);
    if (!pos) return;
    const next = sections.map((x) => ({ ...x, items: [...x.items] }));
    const own = next[pos.s].items;
    const j = pos.i + dir;
    if (j >= 0 && j < own.length) {
      [own[pos.i], own[j]] = [own[j], own[pos.i]];
    } else {
      const t = pos.s + dir;
      if (t < 0 || t >= next.length) return;
      own.splice(pos.i, 1);
      if (dir < 0) next[t].items.push(item);
      else next[t].items.unshift(item);
    }
    commit(next);
  };

  const moveSection = (s: number, dir: -1 | 1) => {
    const t = s + dir;
    if (t < 0 || t >= sections.length) return;
    const next = [...sections];
    [next[s], next[t]] = [next[t], next[s]];
    commit(next);
  };

  /** A heading goes; its pages join the part above it (or below, for the first). */
  const removeSection = (s: number) => {
    if (sections.length < 2) return;
    const into = s === 0 ? 1 : s - 1;
    const next = sections.map((x) => ({ ...x, items: [...x.items] }));
    if (s === 0) next[into].items.unshift(...next[s].items);
    else next[into].items.push(...next[s].items);
    next.splice(s, 1);
    commit(next);
  };

  const addSection = () => {
    if (sections.length >= MAX_SECTIONS) return;
    const taken = new Set(sections.map((s) => s.name));
    let name = "Ny rubrik";
    for (let n = 2; taken.has(name); n++) name = `Ny rubrik ${n}`;
    commit([...sections, { name, items: [] }]);
    setFocusName(sections.length);
  };

  const rename = (s: number, name: string) => {
    const clean = name.replace(/\s+/g, " ").trim().slice(0, MAX_SECTION_NAME);
    if (clean === sections[s].name) return;
    commit(sections.map((x, i) => (i === s ? { ...x, name: clean } : x)));
  };

  const allTogether = () =>
    commit([{ name: "", items: sections.flatMap((s) => s.items) }]);

  /** Hidden, not removed: the page leaves the menu but can be shown again here. */
  const toggleHidden = (item: MenuItem) =>
    commit(
      sections,
      hidden.includes(item)
        ? hidden.filter((i) => i !== item)
        : [...hidden, item],
    );

  const reset = () => {
    setSections(standard);
    setHidden([]);
    setStatus({ kind: "idle" });
    startTransition(async () => {
      const result = await resetMenuLayout(clubId);
      setStatus(
        result.ok
          ? { kind: "saved", text: "Menyn är som från början igen." }
          : { kind: "error", text: result.message },
      );
    });
  };

  const dropZone = (key: string, s: number, before: MenuItem | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!dragging) return;
      e.preventDefault();
      e.stopPropagation();
      if (over !== key) setOver(key);
    },
    onDragLeave: () => setOver((o) => (o === key ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOver(null);
      if (dragging && dragging.item !== before) put(dragging.item, s, before);
      setDragging(null);
    },
  });

  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const sectionTitle = (s: MenuSection, i: number) =>
    s.name || (i === 0 ? "Överst" : "Utan rubrik");

  return (
    <div className="menu-editor flex flex-col gap-4">
      <div className="card flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        <h1 className="text-lg font-semibold">Anpassa menyn</h1>
        <p
          className="text-sm text-muted"
          role="status"
          aria-live="polite"
          data-testid="menu-editor-status"
        >
          {pending ? (
            "Sparar …"
          ) : status.kind === "error" ? (
            <span className="text-danger">{status.text}</span>
          ) : (
            status.text
          )}
        </p>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <PlacePicker />
          <button
            type="button"
            onClick={reset}
            disabled={isStandard || pending}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface-muted px-3.5 text-sm font-medium hover:bg-surface disabled:opacity-50"
          >
            ↺ Återställ menyn
          </button>
          <Link
            href={`/klubb/${clubId}/hem`}
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary"
          >
            Klar
          </Link>
        </div>
      </div>

      <div className="card flex flex-col gap-3 p-4">
        <p className="text-sm text-muted">
          Dra sidorna i den ordning du vill ha dem, eller använd pilarna. Lägg
          dem under egna rubriker, eller ha allt tillsammans. Menyn
          ändras direkt. Det gäller bara dig.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={allTogether}
            disabled={together || pending}
            className="inline-flex min-h-11 items-center rounded-full bg-surface-muted px-3.5 text-sm font-medium hover:bg-surface disabled:opacity-50"
          >
            Allt tillsammans, utan rubriker
          </button>
          <button
            type="button"
            onClick={addSection}
            disabled={sections.length >= MAX_SECTIONS || pending}
            className="inline-flex min-h-11 items-center rounded-full bg-surface-muted px-3.5 text-sm font-medium text-primary-ink hover:bg-surface disabled:opacity-50"
          >
            + Ny rubrik
          </button>
        </div>

        <ol
          className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2"
          data-testid="menu-editor"
        >
          {sections.map((section, s) => (
            <li
              key={s}
              {...dropZone(`end-${s}`, s, null)}
              className={`flex min-w-0 flex-col gap-1.5 rounded-2xl border-2 border-dashed p-2.5 ${over === `end-${s}` ? "border-primary bg-primary/5" : "border-border"}`}
              data-testid={`menu-section-${s}`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Rubrik för del {s + 1}</span>
                  <input
                    key={`${s}-${section.name}`}
                    defaultValue={section.name}
                    maxLength={MAX_SECTION_NAME}
                    placeholder={
                      s === 0 ? "Ingen rubrik (överst)" : "Ingen rubrik"
                    }
                    autoFocus={focusName === s}
                    onFocus={(e) => {
                      if (focusName === s) {
                        e.currentTarget.select();
                        setFocusName(null);
                      }
                    }}
                    onBlur={(e) => rename(s, e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="min-h-11 w-full rounded-xl border border-transparent bg-transparent px-2 text-xs font-semibold tracking-wide text-muted uppercase placeholder:font-normal placeholder:normal-case placeholder:tracking-normal hover:border-border focus:border-primary focus:text-foreground focus:outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => moveSection(s, -1)}
                  disabled={s === 0}
                  aria-label={`Flytta delen ${sectionTitle(section, s)} uppåt`}
                  className="grid size-11 place-items-center rounded-full hover:bg-surface-muted disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveSection(s, 1)}
                  disabled={s === sections.length - 1}
                  aria-label={`Flytta delen ${sectionTitle(section, s)} nedåt`}
                  className="grid size-11 place-items-center rounded-full hover:bg-surface-muted disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => removeSection(s)}
                  disabled={sections.length < 2}
                  aria-label={`Ta bort rubriken ${sectionTitle(section, s)}`}
                  title="Ta bort rubriken. Sidorna flyttar till delen ovanför."
                  className="grid size-11 place-items-center rounded-full text-danger hover:bg-surface-muted disabled:opacity-30"
                >
                  ✕
                </button>
              </div>
              <ul className="flex flex-col gap-1">
                {section.items.map((item, i) => {
                  const first = s === 0 && i === 0;
                  const last =
                    s === sections.length - 1 && i === section.items.length - 1;
                  return (
                    <li
                      key={item}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", item);
                        setDragging({ item });
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                      {...dropZone(`before-${item}`, s, item)}
                      className={`flex cursor-grab flex-wrap items-center gap-x-2 rounded-xl bg-surface-muted py-0.5 pr-1 pl-2 ${
                        over === `before-${item}`
                          ? "shadow-[inset_0_3px_0_var(--primary)]"
                          : ""
                      } ${dragging?.item === item ? "opacity-40" : ""}`}
                      data-testid={`menu-item-${item}`}
                      data-hidden={hidden.includes(item) ? "" : undefined}
                    >
                      <span
                        aria-hidden="true"
                        className="text-muted select-none"
                      >
                        ⠿
                      </span>
                      <span
                        className={`icon-tile size-8 ${hidden.includes(item) ? "opacity-40" : ""}`}
                      >
                        <Icon item={item} />
                      </span>
                      <span
                        className={`min-w-20 flex-1 truncate text-sm font-medium ${hidden.includes(item) ? "text-muted" : ""}`}
                      >
                        {labels[item] ?? item}
                        {hidden.includes(item) && (
                          <span className="ml-1.5 text-xs no-underline">
                            {" "}
                            · dold
                          </span>
                        )}
                      </span>
                      <span className="ml-auto flex shrink-0 items-center gap-1">
                        {item !== "home" && (
                          <button
                            type="button"
                            onClick={() => toggleHidden(item)}
                            aria-pressed={hidden.includes(item)}
                            aria-label={`Göm ${labels[item]} i menyn`}
                            title={
                              hidden.includes(item)
                                ? "Visa i menyn igen"
                                : "Göm i menyn"
                            }
                            className={`grid size-11 place-items-center rounded-full hover:bg-surface ${hidden.includes(item) ? "text-primary-ink" : "text-muted"}`}
                          >
                            <EyeIcon off={hidden.includes(item)} />
                          </button>
                        )}
                        <label className="shrink-0">
                          <span className="sr-only">
                            Flytta {labels[item]} till
                          </span>
                          <select
                            value={s}
                            onChange={(e) =>
                              put(item, Number(e.target.value), null)
                            }
                            className="min-h-11 w-24 rounded-lg border border-border bg-surface px-1.5 text-xs sm:w-36"
                          >
                            {sections.map((x, k) => (
                              <option key={k} value={k}>
                                {sectionTitle(x, k)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => step(item, -1)}
                          disabled={first}
                          aria-label={`Flytta ${labels[item]} uppåt`}
                          className="grid size-11 place-items-center rounded-full hover:bg-surface disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => step(item, 1)}
                          disabled={last}
                          aria-label={`Flytta ${labels[item]} nedåt`}
                          className="grid size-11 place-items-center rounded-full hover:bg-surface disabled:opacity-30"
                        >
                          ↓
                        </button>
                      </span>
                    </li>
                  );
                })}
                {section.items.length === 0 && (
                  <li className="grid min-h-11 place-items-center rounded-xl text-sm text-muted">
                    {dragging
                      ? "Släpp här"
                      : "Dra hit sidor, eller använd pilarna"}
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted">
          {total - hidden.length} sidor visas i din meny
          {hidden.length > 0 && `, ${hidden.length} är dolda`}. Ögat gömmer en
          sida utan att ta bort den; den nås fortfarande från Hem och länkar. 🔒
          Här finns bara sidor din roll redan har; vilka sidor du får se ändras
          inte.
          {moreCount > 0 &&
            ` ${moreCount} sidor ligger kvar under Fler sidor längst ner.`}{" "}
          En tom rubrik syns inte i menyn.
        </p>
      </div>
    </div>
  );
}

/** An open eye, or one struck through while the page is hidden. */
function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}

/**
 * Where the menu sits on a computer (TJ, 2026-12-28): down the left side or
 * as icons in the middle of the top bar. Kept on this device, like Mörkt läge.
 * Phones always have the Meny button, so the choice is not shown there.
 */
function PlacePicker() {
  const place = useMenuPlace();
  const options: { value: MenuPlace; label: string }[] = [
    { value: "left", label: "Till vänster" },
    { value: "top", label: "Överst" },
  ];
  return (
    <div role="radiogroup" aria-label="Menyns plats" className="hidden items-center gap-2 lg:flex">
      <span aria-hidden="true" className="text-sm text-muted">
        Menyn
      </span>
      <div className="flex rounded-full bg-surface-muted p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={place === o.value}
            onClick={() => setMenuPlace(o.value)}
            className={`inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
              place === o.value ? "bg-surface shadow-sm" : "text-muted hover:text-foreground"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
