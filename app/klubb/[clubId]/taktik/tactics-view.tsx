"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InfoTip } from "@/components/info-tip";
import { scaleColor } from "@/lib/calc";
import { formatScore } from "@/lib/format";
import { FORMATS, formationLabel, formationsOf, formatOf } from "@/lib/tactics/formations";
import {
  autoPick,
  changeFormation,
  changeFormationOut,
  emptyLayout,
  lineupAbility,
  MENTALITIES,
  newSituation,
  uid,
  type Tactic,
  type TacticPlayer,
} from "@/lib/tactics/model";
import type { Format } from "@/lib/tactics/formations";
import type { IdeaShape } from "@/lib/tactics/data";
import { deleteTactic, saveTactic } from "./actions";
import type { TacticsCopy } from "./copy";
import { LineupPanel } from "./lineup-panel";
import { TacticsBoard } from "./tactics-board";

const TABS = ["lineup", "board"] as const;
type Tab = (typeof TABS)[number];
type SaveState = "saved" | "saving" | "dirty" | "error";

const SAVE_DELAY = 900;
const MENTALITY_COPY = { cautious: "mentalityCautious", balanced: "mentalityBalanced", attacking: "mentalityAttacking" } as const;

export function TacticsView({
  clubId,
  tactics: initial,
  players,
  idea,
  canWrite,
  format,
  initialTab = "lineup",
  initialTacticId = null,
  initialSituationId = null,
  copy,
}: {
  clubId: string;
  tactics: Tactic[];
  players: TacticPlayer[];
  idea: IdeaShape;
  canWrite: boolean;
  format: Format;
  /** From the address (?flik=tavla), so the menu's Taktiktavla opens the board. */
  initialTab?: Tab;
  /** From a message that sent a tactic (?taktik=…&situation=…). */
  initialTacticId?: string | null;
  initialSituationId?: string | null;
  copy: TacticsCopy;
}) {
  const playerById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const fromIdea = useCallback(
    (name: string): Tactic => {
      const base: Tactic = {
        id: uid(),
        name,
        formationIn: idea.formationIn,
        formationOut: idea.formationOut,
        mentality: "balanced",
        lineup: {},
        roles: {},
        bench: [],
        situations: [],
        notes: "",
        layout: emptyLayout(),
      };
      return {
        ...base,
        ...autoPick(base, players, idea.roles),
        situations: [newSituation(base, "Uppspel", "in"), newSituation(base, "Försvar", "out")],
      };
    },
    [idea, players],
  );

  // No tactic yet: start with one from the playing idea, picked by "Snabbval". It is saved once someone who may change it opens the page.
  const [tactics, setTactics] = useState<Tactic[]>(() =>
    initial.length ? initial : [fromIdea(copy.newTacticName.replace("{n}", "1"))],
  );
  const [currentId, setCurrentId] = useState(
    (initialTacticId && tactics.some((t) => t.id === initialTacticId) ? initialTacticId : null) ?? tactics[0]!.id,
  );
  // The situation on the board, so "Skicka" sends what is on screen.
  const [boardSituation, setBoardSituation] = useState<string | null>(null);
  const tactic = tactics.find((t) => t.id === currentId) ?? tactics[0]!;
  const [tab, setTab] = useState<Tab>(initialTab);
  // A link in the side menu changes the address while the page stays: follow it.
  const [shownFor, setShownFor] = useState(initialTab);
  if (shownFor !== initialTab) {
    setShownFor(initialTab);
    setTab(initialTab);
  }
  function selectTab(next: Tab) {
    setTab(next);
    // Keep the tab in the address, so a reload, a shared link and the menu show it.
    const url = new URL(window.location.href);
    if (next === "board") url.searchParams.set("flik", "tavla");
    else url.searchParams.delete("flik");
    window.history.replaceState(window.history.state, "", url);
  }
  const [save, setSave] = useState<Record<string, SaveState>>(() =>
    initial.length || !canWrite ? {} : { [tactics[0]!.id]: "dirty" },
  );
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const latest = useRef(tactics);
  useEffect(() => {
    latest.current = tactics;
  }, [tactics]);
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const menuRef = useRef<HTMLDivElement>(null);

  const persist = useCallback(
    (id: string) => {
      clearTimeout(timers.current[id]);
      timers.current[id] = setTimeout(async () => {
        const t = latest.current.find((x) => x.id === id);
        if (!t) return;
        setSave((s) => ({ ...s, [id]: "saving" }));
        const result = await saveTactic(clubId, t);
        // A newer change waits for its own save.
        setSave((s) => (s[id] === "saving" ? { ...s, [id]: result.ok ? "saved" : "error" } : s));
        if (!result.ok) setError(result.message);
        else setError(null);
      }, SAVE_DELAY);
    },
    [clubId],
  );

  // The first tactic from the playing idea is saved right away.
  useEffect(() => {
    for (const [id, state] of Object.entries(save)) if (state === "dirty" && !timers.current[id]) persist(id);
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const pending = timers.current;
    // Forget the timers too, so a remount (React's dev double mount) starts the first save again.
    return () =>
      Object.keys(pending).forEach((id) => {
        clearTimeout(pending[id]);
        delete pending[id];
      });
  }, []);

  // Esc or a tap outside closes the "Mer" menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    const onPointer = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen]);

  const update = useCallback(
    (change: (t: Tactic) => Tactic) => {
      if (!canWrite) return;
      setTactics((list) => list.map((t) => (t.id === currentId ? change(t) : t)));
      setSave((s) => ({ ...s, [currentId]: "dirty" }));
      persist(currentId);
    },
    [canWrite, currentId, persist],
  );

  function addTactic(copyOf?: Tactic) {
    const t = copyOf
      ? { ...structuredClone(copyOf), id: uid(), name: copy.copyName.replace("{name}", copyOf.name) }
      : fromIdea(copy.newTacticName.replace("{n}", String(tactics.length + 1)));
    setTactics((list) => [...list, t]);
    setCurrentId(t.id);
    setSave((s) => ({ ...s, [t.id]: "dirty" }));
    latest.current = [...latest.current, t];
    persist(t.id);
    setMenuOpen(false);
  }

  async function removeTactic() {
    const id = tactic.id;
    clearTimeout(timers.current[id]);
    const wasSaved = save[id] !== "dirty" || initial.some((t) => t.id === id);
    const result = wasSaved ? await deleteTactic(clubId, id) : { ok: true as const };
    setConfirmDelete(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const rest = tactics.filter((t) => t.id !== id);
    const next = rest.length ? rest : [fromIdea(copy.newTacticName.replace("{n}", "1"))];
    setTactics(next);
    setCurrentId(next[0]!.id);
    if (!rest.length) {
      setSave((s) => ({ ...s, [next[0]!.id]: "dirty" }));
      latest.current = next;
      persist(next[0]!.id);
    }
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const index = TABS.indexOf(tab);
    const next =
      event.key === "ArrowRight" ? TABS[(index + 1) % TABS.length] : event.key === "ArrowLeft" ? TABS[(index + TABS.length - 1) % TABS.length] : null;
    if (!next) return;
    event.preventDefault();
    selectTab(next);
    tabRefs.current[next]?.focus();
  }

  const ability = lineupAbility(tactic, playerById, idea.roles);
  const state = save[tactic.id] ?? "saved";
  const stateText = state === "saving" ? copy.saving : state === "dirty" ? copy.unsaved : state === "error" ? copy.unsaved : copy.saved;
  const tacticFormat = formatOf(tactic.formationIn);
  const selectClass =
    "min-h-11 rounded-lg border border-border bg-surface px-2 text-sm font-medium lg:min-h-9 disabled:bg-surface-muted disabled:opacity-100";

  return (
    <>
      {/* The top bar: which tactic, its shape and mentality, and how well the eleven fit. */}
      {/* On a phone the card uses the whole width; only its first row makes room for the menu button. */}
      <section aria-label={copy.title} data-phone-full className="flex flex-col gap-2 card p-2">
        <div className="flex flex-wrap items-center gap-2 max-sm:pr-[5.5rem]">
          <h1 className="px-1 text-xl font-bold max-sm:ml-10">{copy.title}</h1>
          <label className="flex items-center gap-1">
            <span className="sr-only">{copy.tactic}</span>
            {renaming ? (
              <input
                autoFocus
                defaultValue={tactic.name}
                maxLength={60}
                aria-label={copy.rename}
                className={`${selectClass} w-48`}
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (name && name !== tactic.name) update((t) => ({ ...t, name }));
                  setRenaming(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setRenaming(false);
                }}
              />
            ) : (
              <select value={tactic.id} onChange={(e) => setCurrentId(e.target.value)} className={`${selectClass} max-w-56 font-semibold`}>
                {tactics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </label>
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => addTactic()}
                aria-label={copy.newTactic}
                title={copy.newTactic}
                className="inline-flex size-11 items-center justify-center rounded-lg border border-border text-lg font-semibold hover:bg-surface-muted lg:size-9"
              >
                +
              </button>
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted lg:min-h-9"
                >
                  {copy.more} ▾
                </button>
                {menuOpen && (
                  <div role="menu" className="absolute left-0 z-30 mt-1 flex w-44 flex-col rounded-lg border border-border bg-surface p-1 shadow-lg">
                    <MenuButton onClick={() => (setRenaming(true), setMenuOpen(false))}>{copy.rename}</MenuButton>
                    <MenuButton onClick={() => addTactic(tactic)}>{copy.copyTactic}</MenuButton>
                    <MenuButton onClick={() => (setConfirmDelete(true), setMenuOpen(false))} danger>
                      {copy.deleteTactic}
                    </MenuButton>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Send the lineup, or the situation on the board, in a message (TJ, 2026-12-28). */}
          {save[tactic.id] !== "dirty" && (
            <Link
              href={`/klubb/${clubId}/meddelanden?ny=1&bifoga=${encodeURIComponent(
                `tactic:${tactic.id}${tab === "board" && boardSituation ? `/${boardSituation}` : ""}`,
              )}`}
              scroll={false}
              aria-label={copy.send}
              title={copy.send}
              data-testid="tactic-send"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted lg:min-h-9"
            >
              <SendIcon />
              <span className="max-sm:sr-only">{copy.send}</span>
            </Link>
          )}
          <span className="mx-1 hidden h-7 w-px bg-border md:block" />

          <label className="flex items-center gap-1.5 text-xs font-semibold text-muted max-sm:w-[calc((100%-1rem)/3)] max-sm:flex-col max-sm:items-stretch max-sm:gap-0.5 max-sm:text-[11px] max-sm:[&>select]:w-full max-sm:[&>select]:px-1 max-sm:[&>select]:text-[13px]">
            {copy.formationIn}
            <select
              value={tactic.formationIn}
              disabled={!canWrite}
              onChange={(e) => update((t) => changeFormation(t, e.target.value))}
              className={selectClass}
            >
              {[format, ...FORMATS.filter((f) => f !== format)].map((f) => (
                <optgroup key={f} label={`${f} mot ${f}`}>
                  {formationsOf(f).map((id) => (
                    <option key={id} value={id}>
                      {formationLabel(id)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-muted max-sm:w-[calc((100%-1rem)/3)] max-sm:flex-col max-sm:items-stretch max-sm:gap-0.5 max-sm:text-[11px] max-sm:[&>select]:w-full max-sm:[&>select]:px-1 max-sm:[&>select]:text-[13px]">
            {copy.formationOut}
            <select
              value={tactic.formationOut}
              disabled={!canWrite}
              onChange={(e) => update((t) => changeFormationOut(t, e.target.value))}
              className={selectClass}
            >
              {formationsOf(tacticFormat).map((id) => (
                <option key={id} value={id}>
                  {formationLabel(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-muted max-sm:w-[calc((100%-1rem)/3)] max-sm:flex-col max-sm:items-stretch max-sm:gap-0.5 max-sm:text-[11px] max-sm:[&>select]:w-full max-sm:[&>select]:px-1 max-sm:[&>select]:text-[13px]">
            {copy.mentality}
            <select
              value={tactic.mentality}
              disabled={!canWrite}
              onChange={(e) => update((t) => ({ ...t, mentality: e.target.value as Tactic["mentality"] }))}
              className={selectClass}
            >
              {MENTALITIES.map((m) => (
                <option key={m} value={m}>
                  {copy[MENTALITY_COPY[m]]}
                </option>
              ))}
            </select>
          </label>
          <Link
            href={`/klubb/${clubId}/spelide`}
            className="inline-flex min-h-11 flex-col justify-center rounded-lg px-2 text-xs leading-tight hover:bg-surface-muted lg:min-h-9 max-sm:w-full max-sm:flex-row max-sm:items-center max-sm:justify-start max-sm:gap-1.5 max-sm:px-1"
          >
            <span className="font-semibold text-muted">{copy.style}</span>
            <span className="font-semibold">{idea.style ?? copy.styleMissing}</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label={copy.tabsLabel} className="glass glass-tabs flex max-w-full gap-0.5 rounded-full p-1 max-sm:w-full">
            {TABS.map((id) => (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`${baseId}-panel-${id}`}
                tabIndex={tab === id ? 0 : -1}
                onClick={() => selectTab(id)}
                onKeyDown={onTabKey}
                className={`min-h-11 rounded-md px-3 text-sm font-semibold lg:min-h-9 max-sm:flex-1 max-sm:px-2 max-sm:text-[13px] focus-visible:outline-2 focus-visible:outline-primary-ink ${
                  tab === id ? "bg-surface text-primary-ink shadow-sm" : "text-muted hover:text-foreground"
                }`}
              >
                {id === "lineup" ? copy.tabLineup : copy.tabBoard}
              </button>
            ))}
          </div>
          {canWrite ? (
            <InfoTip label={copy.about}>
              {idea.answered ? copy.fromIdea : copy.noIdea.replace("{formation}", formationLabel(idea.formationIn))}
            </InfoTip>
          ) : (
            <p className="text-xs text-muted">{copy.readOnly}</p>
          )}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-1 max-sm:px-2">
              <span className="text-xs font-semibold text-muted">{copy.fit}</span>
              <Meter value={ability.average} />
              <span className="text-lg font-bold tabular-nums">{formatScore(ability.average)}</span>
              <InfoTip label={copy.fit} align="right">
                {copy.fitInfo}
              </InfoTip>
            </div>
            <p role="status" className={`w-20 text-right text-xs max-sm:w-auto max-sm:empty:hidden ${state === "error" ? "text-danger" : "text-muted"}`}>
              {canWrite ? stateText : ""}
            </p>
          </div>
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-2 text-sm">
          {error}
        </p>
      )}

      <div role="tabpanel" id={`${baseId}-panel-lineup`} aria-labelledby={`${baseId}-tab-lineup`} hidden={tab !== "lineup"}>
        <LineupPanel
          tactic={tactic}
          players={players}
          playerById={playerById}
          ideaRoles={idea.roles}
          canWrite={canWrite}
          update={update}
          copy={copy}
        />
      </div>
      <div role="tabpanel" id={`${baseId}-panel-board`} aria-labelledby={`${baseId}-tab-board`} hidden={tab !== "board"}>
        {tab === "board" && (
          <TacticsBoard
            tactic={tactic}
            playerById={playerById}
            canWrite={canWrite}
            update={update}
            copy={copy}
            initialSituationId={tactic.id === initialTacticId ? initialSituationId : null}
            onSituation={setBoardSituation}
          />
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={copy.deleteTactic}
        confirmLabel={copy.deleteTactic}
        cancelLabel={copy.cancel}
        onConfirm={removeTactic}
        onCancel={() => setConfirmDelete(false)}
      >
        <p>{copy.deleteConfirm.replace("{name}", tactic.name)}</p>
      </ConfirmDialog>
    </>
  );
}

function MenuButton({ children, onClick, danger = false }: { children: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`min-h-11 rounded-md px-3 text-left text-sm hover:bg-surface-muted ${danger ? "text-danger" : ""}`}
    >
      {children}
    </button>
  );
}

/** Ten small bars, coloured by the 1–10 value. */
export function Meter({ value }: { value: number | null }) {
  const filled = value === null ? 0 : Math.round(value);
  const color = value === null ? undefined : scaleColor((value - 1) / 9);
  return (
    <span aria-hidden="true" className="flex h-5 items-end gap-px">
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className="w-1 rounded-sm bg-border"
          style={{ height: `${40 + i * 6}%`, background: i < filled ? color : undefined }}
        />
      ))}
    </span>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 3L10 14M21 3l-7 18-4-7-7-4z" />
    </svg>
  );
}
