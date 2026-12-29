"use client";

import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { Pitch } from "@/components/pitch";
import { PitchViewToggle } from "@/components/pitch-view-toggle";
import { scaleColor } from "@/lib/calc";
import { formatScore } from "@/lib/format";
import { SLOT_SHORT, TACTICAL_ROLES, type Slot } from "@/lib/playing-idea/formations";
import { nearestKind, POSITION_KINDS } from "@/lib/tactics/formations";
import { formatOf } from "@/lib/tactics/formations";
import {
  autoPick,
  BENCH_SIZE,
  emptyLayout,
  MAX_BENCH,
  movePlayer,
  notPicked,
  moveSpotEverywhere,
  nameSpot,
  outOfPossession,
  placedSlots,
  placeOf,
  positionLevel,
  roleAbility,
  slotRole,
  type Place,
  type Tactic,
  type TacticPlayer,
  type TacticSlot,
} from "@/lib/tactics/model";
import type { PositionLevel } from "@/lib/positions";
import { midpoint, PITCH_VIEW_LABELS, type PitchView } from "@/lib/tactics/phases";
import type { TacticsCopy } from "./copy";
import { PitchDivider, usePitchWidth } from "./pitch-divider";

/** What is being dragged: a player (from the bench, the list or the table) or a place on the pitch. */
type DragItem = { playerId?: string; slotKey?: string; label: string; phase?: PitchPhase };
/** One pitch: with the ball, without it, or the two blended. */
type PitchPhase = "in" | "out" | "mix";

/** In Båda the side columns shrink to position and name: these cells hide. */
const WIDE = "group-data-[compact=true]/lineup:!hidden";
/** Extra columns show only when the table is wide enough (its own width, not the window's),
    so dragging the divider toward the table hides them one by one. */
const COL_FITS = "hidden @min-[39rem]/lineup:table-cell";
const COL_MATCHES = "hidden @min-[43rem]/lineup:table-cell";
const COL_POSITIONS = "hidden @min-[54rem]/lineup:table-cell";
const COL_STATUS = "hidden @min-[54rem]/lineup:table-cell";
type Drag = { item: DragItem; x: number; y: number; target: string | null };

/** "slot:lw", "bench:2", "out" → a place; anything else → null. */
function placeFrom(target: string | null): Place | null {
  if (!target) return null;
  const [kind, value] = target.split(":");
  if (kind === "slot" && value) return { kind: "slot", key: value };
  if (kind === "bench") return { kind: "bench", index: Number(value) };
  if (kind === "out") return { kind: "out" };
  return null;
}

const dropKey = (place: Place) => (place.kind === "slot" ? `slot:${place.key}` : place.kind === "bench" ? `bench:${place.index}` : "out");

/** Last name, or the whole name when it is one word: fits under a shirt. */
export function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1]! : parts[0]!;
  return last.length > 11 ? `${last.slice(0, 10)}…` : last;
}

const LEVEL_STYLE: Record<PositionLevel, string> = {
  3: "bg-scale-high text-on-scale",
  2: "bg-scale-mid text-on-scale",
  1: "bg-surface-muted text-foreground",
};

export function LineupPanel({
  tactic,
  players,
  playerById,
  ideaRoles,
  canWrite,
  update,
  copy,
}: {
  tactic: Tactic;
  players: TacticPlayer[];
  playerById: ReadonlyMap<string, TacticPlayer>;
  ideaRoles: Record<string, string>;
  canWrite: boolean;
  update: (change: (t: Tactic) => Tactic) => void;
  copy: TacticsCopy;
}) {
  const [view, setView] = useState<PitchView>("mix");
  const [selected, setSelected] = useState<string | null>(null);
  // On a phone the table starts closed: the pitch above already shows the lineup.
  const [listOpen, setListOpen] = useState(false);
  const [editSlot, setEditSlot] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const pitchRefs = useRef<Partial<Record<PitchPhase, HTMLDivElement | null>>>({});
  // On a desktop the bar between pitch and table makes the pitch bigger.
  const gridRef = useRef<HTMLDivElement>(null);
  const split = usePitchWidth(gridRef);
  // A drag ends with a click on the same element; that click must not also select.
  const dragged = useRef(false);
  const slots = placedSlots(tactic);
  const outSlots = outOfPossession(tactic);
  const benchMax = Math.max(BENCH_SIZE[formatOf(tactic.formationIn)], tactic.bench.length);
  const out = notPicked(tactic, players);
  const selectedPlayer = selected ? playerById.get(selected) : undefined;

  function move(playerId: string, to: Place) {
    update((t) => movePlayer(t, playerId, to));
    setSelected(null);
  }

  /** A tap on a place: with someone selected, they go there; else the player there is selected. */
  function tapPlace(to: Place, occupant: string | undefined) {
    if (!canWrite) return;
    if (selected && selected !== occupant) move(selected, to);
    else setSelected(occupant && occupant !== selected ? occupant : null);
  }

  /** Where on the pitch a screen point is, in percent, or null outside it. */
  function pitchPoint(phase: PitchPhase, x: number, y: number): { x: number; y: number } | null {
    const box = pitchRefs.current[phase]?.getBoundingClientRect();
    if (!box || x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
    return { x: ((x - box.left) / box.width) * 100, y: ((y - box.top) / box.height) * 100 };
  }

  function drop(item: DragItem, target: string | null, x: number, y: number) {
    const to = placeFrom(target);
    const own = item.slotKey ? `slot:${item.slotKey}` : null;
    if (to && target !== own) {
      if (item.playerId) move(item.playerId, to);
      else if (item.slotKey && to.kind === "slot") {
        // An empty place dragged onto a player: that player comes over.
        const occupant = tactic.lineup[to.key];
        if (occupant) move(occupant, { kind: "slot", key: item.slotKey });
      }
      return;
    }
    // A place dropped on open grass (or on itself): it moves there. The blended
    // shape follows from the other two, so it is not moved by hand.
    const phase = item.phase;
    const point = item.slotKey && phase && phase !== "mix" ? pitchPoint(phase, x, y) : null;
    if (item.slotKey && phase && phase !== "mix" && point) {
      const key = item.slotKey;
      update((t) => moveSpotEverywhere(t, key, phase, point));
      setEditSlot(key);
    }
  }

  /** Pointer drag: works with a mouse, a finger and a pen. A short press without moving stays a tap. */
  const handle = (item: DragItem) =>
    canWrite
      ? {
          onPointerDown: (e: ReactPointerEvent) => {
            if (e.button !== 0) return;
            const start = { x: e.clientX, y: e.clientY };
            let active = false;
            let target: string | null = null;
            let last = start;
            // Near the top or bottom of the window the page scrolls by itself, so a
            // player far down the list can be carried up to the eleven.
            let frame = 0;
            const locate = () => {
              const under = document.elementFromPoint(last.x, last.y);
              target = under?.closest<HTMLElement>("[data-drop]")?.dataset.drop ?? null;
              setDrag({ item, x: last.x, y: last.y, target });
            };
            const scroll = () => {
              const edge = 72;
              const speed = last.y < edge ? -(edge - last.y) / 4 : last.y > window.innerHeight - edge ? (last.y - (window.innerHeight - edge)) / 4 : 0;
              if (speed !== 0) {
                window.scrollBy(0, speed);
                locate();
              }
              frame = window.requestAnimationFrame(scroll);
            };
            const onMove = (ev: PointerEvent) => {
              if (!active && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
              if (!active) frame = window.requestAnimationFrame(scroll);
              active = true;
              ev.preventDefault();
              last = { x: ev.clientX, y: ev.clientY };
              locate();
            };
            const onEnd = (ev: PointerEvent) => {
              window.cancelAnimationFrame(frame);
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onEnd);
              window.removeEventListener("pointercancel", onEnd);
              setDrag(null);
              if (!active || ev.type === "pointercancel") return;
              dragged.current = true;
              window.setTimeout(() => (dragged.current = false), 0);
              drop(item, target, ev.clientX, ev.clientY);
            };
            window.addEventListener("pointermove", onMove, { passive: false });
            window.addEventListener("pointerup", onEnd);
            window.addEventListener("pointercancel", onEnd);
          },
          style: { touchAction: "none", cursor: "grab" } satisfies CSSProperties,
        }
      : {};
  const dropAt = (place: Place) => ({ "data-drop": dropKey(place) });
  const isTarget = (place: Place) => drag !== null && drag.target === dropKey(place);

  /** Runs a tap unless it was the end of a drag. */
  const tap = (run: () => void) => () => {
    if (!dragged.current) run();
  };

  const abilityOf = (player: TacticPlayer, slot: TacticSlot) => roleAbility(player, slotRole(slot, tactic, ideaRoles));
  const { layout } = tactic;
  const hasLayout = Object.keys(layout.in).length + Object.keys(layout.out).length + Object.keys(layout.kinds).length > 0;

  function renderPitch(phase: PitchPhase, small: boolean) {
    // Widened with the divider: the pitch fills its column, as high as the window allows.
    const big = !small && split.widened;
    return (
      <div
        ref={(el) => {
          pitchRefs.current[phase] = el;
        }}
        className={`mx-auto w-full ${big ? "" : "max-w-[280px] short:max-w-[14rem]"}`}
        style={big ? { maxWidth: split.pitchWidth } : undefined}
      >
        <Pitch label={`${PITCH_VIEW_LABELS[phase]}: ${copy.pitchLabel}`} className="w-full">
          {slots.map((slot) => {
            const outSlot = outSlots.get(slot.key) ?? slot;
            const at = phase === "in" ? slot : phase === "out" ? outSlot : midpoint(slot, outSlot);
            const inShort = SLOT_SHORT[slot.kind] ?? slot.kind.toUpperCase();
            const outShort = SLOT_SHORT[outSlot.key] ?? outSlot.key.toUpperCase();
            const short = phase === "in" ? inShort : phase === "out" ? outShort : inShort === outShort ? inShort : `${inShort}/${outShort}`;
            const player = playerById.get(tactic.lineup[slot.key] ?? "");
            const ability = player ? abilityOf(player, slot) : null;
            const isSelected = Boolean(player && player.id === selected) || (!player && editSlot === slot.key && !selected);
            const place: Place = { kind: "slot", key: slot.key };
            const lifted = drag?.item.slotKey === slot.key;
            return (
              <button
                key={slot.key}
                type="button"
                disabled={!canWrite}
                onClick={tap(() => {
                  tapPlace(place, player?.id);
                  setEditSlot(selected && selected !== player?.id ? null : slot.key);
                })}
                {...handle({ slotKey: slot.key, playerId: player?.id, phase, label: player ? shortName(player.fullName) : short })}
                {...dropAt(place)}
                aria-label={`${slot.label}: ${player?.fullName ?? copy.noPlayer}`}
                aria-pressed={isSelected}
                className={`absolute flex -translate-x-1/2 -translate-y-1/2 select-none flex-col items-center disabled:cursor-default ${
                  small ? "w-12 gap-px" : big ? "w-20 gap-0.5" : "w-16 gap-0.5"
                } ${drag ? "" : "transition-[left,top] duration-500"} ${lifted ? "opacity-40" : ""}`}
                style={{ left: `${at.x}%`, top: `${at.y}%`, ...(canWrite ? { touchAction: "none", cursor: "grab" } : {}) }}
              >
                <span className={`rounded bg-foreground/75 px-1 font-bold leading-tight text-white ${small ? "text-[8px]" : big ? "text-[11px]" : "text-[9px]"}`}>{short}</span>
                <span
                  className={`flex items-center justify-center rounded-full font-bold shadow ${small ? "size-6 border-2 text-[10px]" : big ? "size-10 border-[3px] text-sm" : "size-8 border-[3px] text-xs"} ${
                    player ? "bg-surface text-foreground" : "border-dashed border-white/80 bg-white/15 text-white"
                  } ${isSelected ? "ring-4 ring-primary-ink ring-offset-1" : ""} ${isTarget(place) && !lifted ? "scale-125 ring-4 ring-white" : ""}`}
                  style={player ? { borderColor: ability !== null ? scaleColor((ability - 1) / 9) : "var(--border)" } : undefined}
                >
                  {player ? (player.shirtNumber ?? "–") : "+"}
                </span>
                <span className={`max-w-full truncate rounded bg-surface/95 px-1 font-semibold leading-tight text-foreground ${small ? "text-[9px]" : big ? "text-xs" : "text-[10px]"}`}>
                  {player ? shortName(player.fullName) : copy.emptySlot}
                </span>
              </button>
            );
          })}
        </Pitch>
      </div>
    );
  }

  const compact = view === "both";
  const resizable = !compact && split.canResize;
  const side = resizable && split.side;
  // Hints, the bench and (on a phone) who is left out: under the pitch, or beside it when widened.
  const sideParts = (
    <>
      {canWrite && (
        <SpotEditor
          slot={slots.find((s) => s.key === editSlot) ?? null}
          moved={hasLayout}
          copy={copy}
          onName={(key, kind) => update((t) => nameSpot(t, key, kind))}
          onReset={() => {
            update((t) => ({ ...t, layout: emptyLayout() }));
            setEditSlot(null);
          }}
          hint={selectedPlayer ? copy.moving.replace("{name}", selectedPlayer.fullName) : copy.pickHint}
        />
      )}

      <ChipGroup
        title={copy.bench}
        count={copy.benchCount.replace("{n}", String(tactic.bench.length)).replace("{max}", String(benchMax))}
        drop={dropAt({ kind: "bench", index: Math.min(tactic.bench.length, MAX_BENCH - 1) })}
        active={isTarget({ kind: "bench", index: Math.min(tactic.bench.length, MAX_BENCH - 1) })}
        onTap={() => selected && placeOf(tactic, selected).kind !== "bench" && tapPlace({ kind: "bench", index: Math.min(tactic.bench.length, MAX_BENCH - 1) }, undefined)}
      >
        {tactic.bench.map((id, index) => {
          const p = playerById.get(id);
          return p ? (
            <PlayerChip
              key={id}
              player={p}
              selected={selected === id}
              target={isTarget({ kind: "bench", index })}
              disabled={!canWrite}
              onClick={tap(() => tapPlace({ kind: "bench", index }, id))}
              drag={{ ...handle({ playerId: id, label: shortName(p.fullName) }), ...dropAt({ kind: "bench", index }) }}
            />
          ) : null;
        })}
      </ChipGroup>
      {/* From a tablet up the table below lists them; the box stays for the phone, where the table starts closed. */}
      <ChipGroup
        className="sm:hidden"
        title={copy.out}
        count={String(out.length)}
        drop={dropAt({ kind: "out" })}
        active={isTarget({ kind: "out" })}
        onTap={() => selected && tapPlace({ kind: "out" }, undefined)}
        empty={out.length === 0 ? copy.outEmpty : undefined}
      >
        {out.map((p) => (
          <PlayerChip
            key={p.id}
            player={p}
            selected={selected === p.id}
            target={false}
            disabled={!canWrite}
            onClick={tap(() => tapPlace({ kind: "out" }, p.id))}
            drag={handle({ playerId: p.id, label: shortName(p.fullName) })}
          />
        ))}
      </ChipGroup>
    </>
  );

  return (
    <div
      ref={gridRef}
      className={`grid grid-cols-1 gap-3 ${
        compact
          ? "lg:grid-cols-[minmax(0,1fr)_280px]"
          : resizable
            ? "lg:grid-cols-[var(--pitch-w)_0.75rem_minmax(0,1fr)] lg:gap-x-0"
            : "lg:grid-cols-[296px_minmax(0,1fr)]"
      }`}
      style={resizable ? ({ "--pitch-w": `${split.width}px` } as CSSProperties) : undefined}
    >
      {/* The pitch, the bench and who is left out. */}
      <section aria-label={copy.pitchLabel} className="flex flex-col gap-2 card p-2 lg:sticky lg:top-[5.25rem] lg:self-start">
        <div className="flex flex-wrap items-center gap-1">
          <PitchViewToggle value={view} onChange={setView} small label={copy.formation} />
          {canWrite && (
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                title={copy.quickPickInfo}
                onClick={() => {
                  update((t) => ({ ...t, ...autoPick(t, players, ideaRoles) }));
                  setSelected(null);
                }}
                className="inline-flex min-h-9 items-center rounded-lg bg-primary px-2.5 text-xs font-semibold text-on-primary hover:opacity-90"
              >
                {copy.quickPick}
              </button>
              <button
                type="button"
                onClick={() => update((t) => ({ ...t, lineup: {}, bench: [] }))}
                className="inline-flex min-h-9 items-center rounded-lg border border-border px-2 text-xs font-medium hover:bg-surface-muted"
              >
                {copy.clear}
              </button>
            </div>
          )}
        </div>

        {view === "both" ? (
          <div className="grid grid-cols-2 gap-1.5" data-testid="pitch-both">
            {(["in", "out"] as const).map((p) => (
              <div key={p} className="flex min-w-0 flex-col gap-0.5">
                <span className="text-center text-[11px] font-semibold text-muted">{PITCH_VIEW_LABELS[p]}</span>
                {renderPitch(p, true)}
              </div>
            ))}
          </div>
        ) : side ? (
          // Widened far enough: the bench and the hints move beside the pitch, so it can stand taller.
          <div className="flex items-start gap-3" data-testid="pitch-side">
            <div className="min-w-0 flex-1">{renderPitch(view, false)}</div>
            {/* Beside the pitch there is room for the whole bench. */}
            <div className="flex w-[200px] shrink-0 flex-col gap-2 [&_[data-chips]]:max-h-none">{sideParts}</div>
          </div>
        ) : (
          renderPitch(view, false)
        )}

        {!side && sideParts}
      </section>

      {resizable && <PitchDivider width={split.width} max={split.max} label={copy.resizePitch} onChange={split.set} onReset={split.reset} />}

      {/* The table: one row per place, then the bench. Columns beyond position, role,
          ability and player give way as the table gets narrower (container width). */}
      <section aria-label={copy.tabLineup} data-compact={compact} className="group/lineup @container/lineup min-w-0 overflow-hidden card-inset">
        <button
          type="button"
          aria-expanded={listOpen}
          aria-controls="lineup-table"
          onClick={() => setListOpen((o) => !o)}
          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm sm:hidden"
        >
          <span className="font-semibold">{copy.listToggle}</span>
          <span className="flex-1 truncate text-xs text-muted">
            {copy.listHint
              .replace("{n}", String(slots.filter((slot) => tactic.lineup[slot.key]).length))
              .replace("{bench}", String(tactic.bench.length))}
          </span>
          <svg viewBox="0 0 24 24" className={`size-4 shrink-0 text-muted transition-transform ${listOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <div id="lineup-table" className={`overflow-x-auto ${listOpen ? "max-sm:border-t max-sm:border-border" : "max-sm:hidden"}`}>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-semibold text-muted">
                <th scope="col" className="px-1.5 py-1">{copy.colPos}</th>
                <th scope="col" className={`hidden px-1.5 py-1 sm:table-cell ${WIDE}`}>{copy.colRole}</th>
                <th scope="col" className={`px-1.5 py-1 ${WIDE}`}>
                  <span className="inline-flex items-center gap-1">
                    {/* A narrow column on a phone: the "i" still explains it. */}
                    <span className="max-sm:sr-only">{copy.colAbility}</span>
                    <InfoTip label={copy.colAbility}>{copy.abilityInfo}</InfoTip>
                  </span>
                </th>
                <th scope="col" className="px-1.5 py-1">{copy.colPlayer}</th>
                <th scope="col" className={`${COL_FITS} px-1.5 py-1 ${WIDE}`}>{copy.colFits}</th>
                <th scope="col" className={`${COL_POSITIONS} px-1.5 py-1 ${WIDE}`}>{copy.colPositions}</th>
                <th scope="col" className={`${COL_STATUS} px-1.5 py-1 ${WIDE}`}>{copy.colStatus}</th>
                <th scope="col" className={`${COL_MATCHES} px-1.5 py-1 text-right ${WIDE}`}>{copy.colMatches}</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => {
                const player = playerById.get(tactic.lineup[slot.key] ?? "");
                const role = slotRole(slot, tactic, ideaRoles);
                const ability = player ? roleAbility(player, role) : null;
                const level = player ? positionLevel(player, slot) : null;
                const short = SLOT_SHORT[slot.kind] ?? slot.kind;
                const place: Place = { kind: "slot", key: slot.key };
                return (
                  <tr
                    key={slot.key}
                    {...dropAt(place)}
                    className={`border-b border-border/70 ${player && player.id === selected ? "bg-primary/10" : ""} ${isTarget(place) ? "outline outline-2 -outline-offset-2 outline-primary-ink" : ""}`}
                  >
                    <td className="px-1.5 py-0.5">
                      <span
                        {...(player ? handle({ playerId: player.id, label: shortName(player.fullName) }) : {})}
                        aria-label={player ? copy.dragHandle.replace("{pos}", slot.label) : undefined}
                        className={`inline-flex min-w-10 select-none items-center justify-center gap-0.5 rounded px-1 py-0.5 text-xs font-bold ${GROUP_STYLE[slot.group]}`}
                        title={slot.label}
                      >
                        {player && canWrite && <Grip />}
                        {short}
                      </span>
                    </td>
                    <td className={`hidden px-1.5 py-0.5 sm:table-cell ${WIDE}`}>
                      <RoleSelect slot={slot} value={role.key} disabled={!canWrite} copy={copy} onChange={(key) => update((t) => ({ ...t, roles: { ...t.roles, [slot.key]: key } }))} />
                    </td>
                    <td className={`px-1.5 py-0.5 ${WIDE}`}>
                      <Ability value={ability} />
                    </td>
                    <td className="px-1.5 py-0.5">
                      <div className={`gap-1 py-1 sm:flex sm:flex-col sm:py-0 ${compact ? "flex" : "grid grid-cols-2"}`}>
                      <PlayerSelect
                        label={copy.playerFor.replace("{pos}", slot.label)}
                        value={player?.id ?? ""}
                        players={players}
                        sortFor={(p) => positionLevel(p, slot) ?? 0}
                        disabled={!canWrite}
                        emptyLabel={copy.noPlayer}
                        onChange={(id) =>
                          id
                            ? move(id, { kind: "slot", key: slot.key })
                            : update((t) => {
                                const lineup = { ...t.lineup };
                                delete lineup[slot.key];
                                return { ...t, lineup };
                              })
                        }
                      />
                      <span className={`min-w-0 sm:hidden ${WIDE}`}>
                        <RoleSelect slot={slot} value={role.key} disabled={!canWrite} copy={copy} onChange={(key) => update((t) => ({ ...t, roles: { ...t.roles, [slot.key]: key } }))} />
                      </span>
                      </div>
                    </td>
                    <td className={`${COL_FITS} px-1.5 py-0.5 ${WIDE}`}>{player && <LevelBadge level={level} copy={copy} />}</td>
                    <PlayerCells player={player} copy={copy} />
                  </tr>
                );
              })}
              {Array.from({ length: benchMax }, (_, index) => {
                const player = playerById.get(tactic.bench[index] ?? "");
                return (
                  <tr
                    key={`bench-${index}`}
                    {...dropAt({ kind: "bench", index })}
                    className={`border-b border-border/70 bg-surface-muted/40 ${isTarget({ kind: "bench", index }) ? "outline outline-2 -outline-offset-2 outline-primary-ink" : ""}`}
                  >
                    <td className="px-1.5 py-0.5">
                      <span
                        {...(player ? handle({ playerId: player.id, label: shortName(player.fullName) }) : {})}
                        className="inline-flex min-w-10 select-none items-center justify-center gap-0.5 rounded bg-surface-muted px-1 py-0.5 text-xs font-bold text-muted"
                      >
                        {player && canWrite && <Grip />}
                        {copy.benchShort.replace("{n}", String(index + 1))}
                      </span>
                    </td>
                    <td className={`hidden px-1.5 py-0.5 text-xs text-muted sm:table-cell ${WIDE}`}>{index === 0 ? copy.bench : ""}</td>
                    <td className={`px-1.5 py-0.5 ${WIDE}`} />
                    <td className="px-1.5 py-0.5">
                      <PlayerSelect
                        label={`${copy.bench} ${index + 1}`}
                        value={player?.id ?? ""}
                        players={players}
                        sortFor={(p) => p.total ?? 0}
                        disabled={!canWrite}
                        emptyLabel={copy.noPlayer}
                        onChange={(id) =>
                          id
                            ? move(id, { kind: "bench", index: Math.min(index, tactic.bench.length) })
                            : update((t) => ({ ...t, bench: t.bench.filter((_, i) => i !== index) }))
                        }
                      />
                    </td>
                    <td className={`${COL_FITS} px-1.5 py-0.5 ${WIDE}`} />
                    <PlayerCells player={player} copy={copy} />
                  </tr>
                );
              })}
            </tbody>
            {/* Everyone not picked, under the bench: drag or tap them into the eleven or onto the bench. */}
            <tbody data-testid="lineup-out" {...dropAt({ kind: "out" })} className={isTarget({ kind: "out" }) ? "outline outline-2 -outline-offset-2 outline-primary-ink" : ""}>
              <tr className="border-b border-border">
                <th scope="colgroup" colSpan={8} className="px-1.5 pb-1 pt-3 text-left text-xs font-semibold">
                  <button
                    type="button"
                    disabled={!canWrite || !selected || placeOf(tactic, selected).kind === "out"}
                    onClick={() => selected && tapPlace({ kind: "out" }, undefined)}
                    className="flex w-full items-baseline justify-between gap-2 text-left disabled:cursor-default"
                  >
                    <span>{copy.out}</span>
                    <span className="font-normal text-muted">
                      {selected && placeOf(tactic, selected).kind !== "out" ? copy.outDrop : out.length}
                    </span>
                  </button>
                </th>
              </tr>
              {out.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-1.5 py-1 text-xs text-muted">{copy.outEmpty}</td>
                </tr>
              )}
              {out.map((p) => {
                const muted = p.availability === "unavailable";
                return (
                  <tr key={p.id} className={`border-b border-border/70 ${p.id === selected ? "bg-primary/10" : ""}`}>
                    <td className="px-1.5 py-0.5">
                      {/* Only a grip here: the positions are in their own column. */}
                      {canWrite && (
                        <span
                          {...handle({ playerId: p.id, label: shortName(p.fullName) })}
                          role="img"
                          aria-label={copy.dragOut.replace("{name}", p.fullName)}
                          title={copy.dragOut.replace("{name}", p.fullName)}
                          className="inline-flex min-h-6 min-w-10 select-none items-center justify-center rounded text-muted hover:bg-surface-muted hover:text-foreground"
                        >
                          <svg viewBox="0 0 6 10" className="h-3.5 w-2" aria-hidden="true">
                            {[1, 5].map((x) => [1, 5, 9].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1" fill="currentColor" />))}
                          </svg>
                        </span>
                      )}
                    </td>
                    <td className={`hidden px-1.5 py-0.5 sm:table-cell ${WIDE}`} />
                    <td className={`px-1.5 py-0.5 ${WIDE}`} />
                    <td className="px-1.5 py-0.5">
                      <button
                        type="button"
                        disabled={!canWrite}
                        aria-pressed={p.id === selected}
                        onClick={tap(() => tapPlace({ kind: "out" }, p.id))}
                        {...handle({ playerId: p.id, label: shortName(p.fullName) })}
                        className={`flex min-h-8 w-full select-none items-center gap-1.5 rounded-md px-1.5 text-left text-xs font-semibold hover:bg-surface-muted disabled:cursor-default disabled:hover:bg-transparent sm:w-40 lg:min-h-7 ${
                          muted ? "text-muted line-through" : ""
                        }`}
                      >
                        <span className="w-5 shrink-0 text-right tabular-nums text-muted">{p.shirtNumber ?? "–"}</span>
                        <span className="truncate">{p.fullName}</span>
                      </button>
                    </td>
                    <td className={`${COL_FITS} px-1.5 py-0.5 ${WIDE}`} />
                    <PlayerCells player={p} copy={copy} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <label className="flex flex-col gap-1 border-t border-border p-2">
          <span className="text-xs font-semibold text-muted">{copy.notes}</span>
          <textarea
            value={tactic.notes}
            maxLength={2000}
            rows={1}
            disabled={!canWrite}
            placeholder={copy.notesPlaceholder}
            onChange={(e) => update((t) => ({ ...t, notes: e.target.value }))}
            className="card p-2 text-sm disabled:bg-surface-muted"
          />
        </label>
      </section>

      {drag && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-xs font-semibold text-white shadow-lg"
          style={{ left: drag.x, top: drag.y }}
        >
          {drag.item.label}
        </div>
      )}
    </div>
  );
}

function Grip() {
  return (
    <svg viewBox="0 0 6 10" className="h-2.5 w-1.5 opacity-60" aria-hidden="true">
      {[1, 5].map((x) => [1, 5, 9].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1" fill="currentColor" />))}
    </svg>
  );
}

/** Below the pitch: what the chosen position is called, and a way back to the formation's own spots. */
function SpotEditor({
  slot,
  moved,
  copy,
  hint,
  onName,
  onReset,
}: {
  slot: TacticSlot | null;
  moved: boolean;
  copy: TacticsCopy;
  hint: string;
  onName: (key: string, kind: string) => void;
  onReset: () => void;
}) {
  const keeper = slot?.group === "GK";
  const kinds = POSITION_KINDS.filter((k) => (k.group === "GK") === keeper);
  const auto = slot ? nearestKind(slot, keeper) : null;
  return (
    <div className="flex flex-col gap-1">
      {slot && !keeper && (
        <label className="flex items-center gap-1.5 text-xs font-semibold">
          {copy.positionName}
          <select
            aria-label={copy.positionFor.replace("{pos}", slot.label)}
            value={slot.kind === auto ? "" : slot.kind}
            onChange={(e) => onName(slot.key, e.target.value || auto!)}
            className="min-h-11 w-0 min-w-0 flex-1 rounded-md border border-border bg-surface px-1.5 text-xs font-normal lg:min-h-8 short:min-h-[max(24px,1.5rem)]"
          >
            <option value="">{copy.positionAuto.replace("{name}", positionKindLabel(auto))}</option>
            {kinds.map((k) => (
              <option key={k.key} value={k.key}>
                {SLOT_SHORT[k.key] ?? k.key} · {k.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="flex items-start gap-2 text-xs text-muted" aria-live="polite">
        <span className="flex-1">{hint}</span>
        {moved && (
          <button type="button" onClick={onReset} className="shrink-0 font-semibold text-primary-ink underline-offset-2 hover:underline">
            {copy.resetSpots}
          </button>
        )}
      </p>
    </div>
  );
}

function positionKindLabel(key: string | null): string {
  return POSITION_KINDS.find((k) => k.key === key)?.label ?? "";
}

const GROUP_STYLE: Record<Slot["group"], string> = {
  GK: "bg-[#f3d36b] text-on-scale",
  CB: "bg-[#24557c] text-white",
  FB: "bg-[#356a94] text-white",
  CM: "bg-primary text-white",
  W: "bg-[#7b4fa0] text-white",
  ST: "bg-[#b23a48] text-white",
};

function PlayerCells({ player, copy }: { player: TacticPlayer | undefined; copy: TacticsCopy }) {
  if (!player)
    return (
      <>
        <td className={`${COL_POSITIONS} ${WIDE}`} />
        <td className={`${COL_STATUS} ${WIDE}`} />
        <td className={`${COL_MATCHES} ${WIDE}`} />
      </>
    );
  const positions = [...player.positions].sort((a, b) => b.level - a.level).slice(0, 3);
  const status = player.availability;
  const dot = status === "available" ? "bg-scale-high" : status === "limited" ? "bg-scale-mid" : status === "unavailable" ? "bg-scale-low" : "bg-border";
  const statusText = status ? copy[status] : copy.unknown;
  return (
    <>
      <td className={`${COL_POSITIONS} whitespace-nowrap px-1.5 py-0.5 text-xs ${WIDE}`}>
        {positions.map((p, i) => (
          <span key={p.code} className={p.level === 3 ? "font-bold" : "text-muted"}>
            {i > 0 && ", "}
            {p.code}
          </span>
        ))}
      </td>
      <td className={`${COL_STATUS} px-1.5 py-0.5 ${WIDE}`}>
        <span className="inline-flex items-center gap-1.5 text-xs" title={statusText}>
          <span className={`size-2.5 rounded-full ${dot}`} aria-hidden="true" />
          {status && status !== "available" ? (
            <span className={status === "unavailable" ? "font-semibold text-danger" : "text-muted"}>{statusText}</span>
          ) : (
            <span className="sr-only">{statusText}</span>
          )}
        </span>
      </td>
      <td className={`${COL_MATCHES} px-1.5 py-0.5 text-right tabular-nums ${WIDE}`}>{player.matches ?? "–"}</td>
    </>
  );
}

function Ability({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">–</span>;
  const filled = Math.round(value / 2);
  const color = scaleColor((value - 1) / 9);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="hidden gap-0.5 sm:flex">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="size-2.5 rounded-full border border-border" style={{ background: i < filled ? color : undefined }} />
        ))}
      </span>
      <span className="text-xs font-semibold tabular-nums">{formatScore(value)}</span>
    </span>
  );
}

function LevelBadge({ level, copy }: { level: PositionLevel | null; copy: TacticsCopy }) {
  if (!level) return <span className="whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] text-danger">{copy.levelNone}</span>;
  const text = level === 3 ? copy.level3 : level === 2 ? copy.level2 : copy.level1;
  return <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${LEVEL_STYLE[level]}`}>{text}</span>;
}

function RoleSelect({
  slot,
  value,
  disabled,
  copy,
  onChange,
}: {
  slot: Slot;
  value: string;
  disabled: boolean;
  copy: TacticsCopy;
  onChange: (key: string) => void;
}) {
  return (
    <select
      aria-label={copy.roleFor.replace("{pos}", slot.label)}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-11 w-full rounded-md border border-border bg-surface px-1.5 text-xs sm:w-40 lg:min-h-8 short:min-h-[max(24px,1.5rem)] disabled:border-transparent disabled:bg-transparent"
    >
      {TACTICAL_ROLES[slot.group].map((r) => (
        <option key={r.key} value={r.key}>
          {r.name}
        </option>
      ))}
    </select>
  );
}

function PlayerSelect({
  label,
  value,
  players,
  sortFor,
  disabled,
  emptyLabel,
  onChange,
}: {
  label: string;
  value: string;
  players: TacticPlayer[];
  /** Higher first: who suits the place best. */
  sortFor: (p: TacticPlayer) => number;
  disabled: boolean;
  emptyLabel: string;
  onChange: (playerId: string) => void;
}) {
  const sorted = [...players].sort((a, b) => sortFor(b) - sortFor(a) || a.fullName.localeCompare(b.fullName, "sv"));
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-11 w-full rounded-md border border-border bg-surface px-1.5 text-xs font-semibold sm:w-40 lg:min-h-8 short:min-h-[max(24px,1.5rem)] disabled:border-transparent disabled:bg-transparent"
    >
      <option value="">{emptyLabel}</option>
      {sorted.map((p) => (
        <option key={p.id} value={p.id}>
          {p.shirtNumber ? `${p.shirtNumber}. ` : ""}
          {p.fullName}
        </option>
      ))}
    </select>
  );
}

function ChipGroup({
  title,
  count,
  children,
  drop,
  active,
  onTap,
  empty,
  className = "",
}: {
  className?: string;
  title: string;
  count: string;
  children: ReactNode;
  drop: object;
  active: boolean;
  onTap: () => void;
  empty?: string;
}) {
  return (
    <div
      {...drop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onTap();
      }}
      className={`flex flex-col gap-1 rounded-lg border border-dashed p-1.5 ${className} ${active ? "border-primary-ink bg-primary/10" : "border-border"}`}
    >
      <p className="flex items-baseline justify-between text-xs font-semibold" onClick={onTap}>
        <span>{title}</span>
        <span className="font-normal text-muted">{count}</span>
      </p>
      <div data-chips className="flex max-h-20 flex-wrap gap-1 overflow-y-auto" onClick={(e) => e.target === e.currentTarget && onTap()}>
        {children}
        {empty && <p className="text-xs text-muted">{empty}</p>}
      </div>
    </div>
  );
}

function PlayerChip({
  player,
  selected,
  target,
  disabled,
  onClick,
  drag,
}: {
  player: TacticPlayer;
  selected: boolean;
  target: boolean;
  disabled: boolean;
  onClick: () => void;
  drag: object;
}) {
  const muted = player.availability === "unavailable";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      {...drag}
      className={`inline-flex min-h-8 select-none items-center gap-1 rounded-full border px-2 text-xs ${
        selected ? "border-primary-ink bg-primary text-on-primary" : "border-border bg-surface hover:bg-surface-muted"
      } ${target ? "ring-2 ring-primary-ink" : ""} ${muted ? "opacity-60 line-through" : ""} disabled:cursor-default`}
    >
      <span className="font-bold tabular-nums">{player.shirtNumber ?? "–"}</span>
      <span>{shortName(player.fullName)}</span>
    </button>
  );
}
