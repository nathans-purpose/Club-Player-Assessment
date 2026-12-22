"use client";

import { useState, type DragEvent, type ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { Pitch } from "@/components/pitch";
import { scaleColor } from "@/lib/calc";
import { formatScore } from "@/lib/format";
import { SLOT_SHORT, TACTICAL_ROLES, type Slot } from "@/lib/playing-idea/formations";
import { formatOf, slotsOf } from "@/lib/tactics/formations";
import {
  autoPick,
  BENCH_SIZE,
  MAX_BENCH,
  movePlayer,
  outOfPossession,
  placeOf,
  positionLevel,
  roleAbility,
  slotRole,
  type Place,
  type Tactic,
  type TacticPlayer,
} from "@/lib/tactics/model";
import type { PositionLevel } from "@/lib/positions";
import type { TacticsCopy } from "./copy";

const DRAG_TYPE = "text/x-player";

/** Last name, or the whole name when it is one word: fits under a shirt. */
export function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1]! : parts[0]!;
  return last.length > 11 ? `${last.slice(0, 10)}…` : last;
}

const LEVEL_STYLE: Record<PositionLevel, string> = {
  3: "bg-scale-high text-foreground",
  2: "bg-scale-mid text-foreground",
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
  const [phase, setPhase] = useState<"in" | "out">("in");
  const [selected, setSelected] = useState<string | null>(null);
  const slots = slotsOf(tactic.formationIn);
  const outSlots = outOfPossession(tactic);
  const benchMax = Math.max(BENCH_SIZE[formatOf(tactic.formationIn)], tactic.bench.length);
  const picked = new Set([...Object.values(tactic.lineup), ...tactic.bench]);
  const out = players.filter((p) => !picked.has(p.id));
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

  const dragProps = (playerId: string) =>
    canWrite
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData(DRAG_TYPE, playerId);
            e.dataTransfer.effectAllowed = "move";
          },
        }
      : {};
  const dropProps = (to: Place) =>
    canWrite
      ? {
          onDragOver: (e: DragEvent) => {
            if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault();
          },
          onDrop: (e: DragEvent) => {
            const id = e.dataTransfer.getData(DRAG_TYPE);
            if (id) {
              e.preventDefault();
              move(id, to);
            }
          },
        }
      : {};

  const abilityOf = (player: TacticPlayer, slot: Slot) => roleAbility(player, slotRole(slot, tactic, ideaRoles));

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[296px_minmax(0,1fr)]">
      {/* The pitch, the bench and who is left out. */}
      <section aria-label={copy.pitchLabel} className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-2">
        <div className="flex items-center gap-1">
          <div className="flex gap-0.5 rounded-lg bg-surface-muted p-0.5" role="group" aria-label={copy.formation}>
            {(["in", "out"] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={phase === p}
                onClick={() => setPhase(p)}
                className={`min-h-7 rounded px-1.5 text-[11px] font-semibold ${phase === p ? "bg-surface text-primary-ink shadow-sm" : "text-muted"}`}
              >
                {p === "in" ? copy.showIn : copy.showOut}
              </button>
            ))}
          </div>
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

        <Pitch label={copy.pitchLabel} className="mx-auto w-full max-w-[280px]">
          {slots.map((slot) => {
            const at = phase === "in" ? slot : (outSlots.get(slot.key) ?? slot);
            const player = playerById.get(tactic.lineup[slot.key] ?? "");
            const ability = player ? abilityOf(player, slot) : null;
            const isSelected = Boolean(player && player.id === selected);
            return (
              <button
                key={slot.key}
                type="button"
                disabled={!canWrite}
                onClick={() => tapPlace({ kind: "slot", key: slot.key }, player?.id)}
                {...(player ? dragProps(player.id) : {})}
                {...dropProps({ kind: "slot", key: slot.key })}
                aria-label={`${slot.label}: ${player?.fullName ?? copy.noPlayer}`}
                aria-pressed={isSelected}
                className="absolute flex w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 transition-[left,top] duration-500 disabled:cursor-default"
                style={{ left: `${at.x}%`, top: `${at.y}%` }}
              >
                <span className="rounded bg-foreground/75 px-1 text-[9px] font-bold leading-tight text-white">
                  {SLOT_SHORT[at.key] ?? at.key.toUpperCase()}
                </span>
                <span
                  className={`flex size-8 items-center justify-center rounded-full border-[3px] text-xs font-bold shadow ${
                    player ? "bg-surface text-foreground" : "border-dashed border-white/80 bg-white/15 text-white"
                  } ${isSelected ? "ring-4 ring-primary-ink ring-offset-1" : ""}`}
                  style={player ? { borderColor: ability !== null ? scaleColor((ability - 1) / 9) : "var(--border)" } : undefined}
                >
                  {player ? (player.shirtNumber ?? "–") : "+"}
                </span>
                <span className="max-w-full truncate rounded bg-surface/95 px-1 text-[10px] font-semibold leading-tight text-foreground">
                  {player ? shortName(player.fullName) : copy.emptySlot}
                </span>
              </button>
            );
          })}
        </Pitch>

        {canWrite && (
          <p className="text-xs text-muted" aria-live="polite">
            {selectedPlayer ? copy.moving.replace("{name}", selectedPlayer.fullName) : copy.pickHint}
          </p>
        )}

        <ChipGroup
          title={copy.bench}
          count={copy.benchCount.replace("{n}", String(tactic.bench.length)).replace("{max}", String(benchMax))}
          dropProps={dropProps({ kind: "bench", index: Math.min(tactic.bench.length, MAX_BENCH - 1) })}
          onTap={() => selected && placeOf(tactic, selected).kind !== "bench" && tapPlace({ kind: "bench", index: Math.min(tactic.bench.length, MAX_BENCH - 1) }, undefined)}
        >
          {tactic.bench.map((id, index) => {
            const p = playerById.get(id);
            return p ? (
              <PlayerChip
                key={id}
                player={p}
                selected={selected === id}
                disabled={!canWrite}
                onClick={() => tapPlace({ kind: "bench", index }, id)}
                drag={{ ...dragProps(id), ...dropProps({ kind: "bench", index }) }}
              />
            ) : null;
          })}
        </ChipGroup>
        <ChipGroup
          title={copy.out}
          count={String(out.length)}
          dropProps={dropProps({ kind: "out" })}
          onTap={() => selected && tapPlace({ kind: "out" }, undefined)}
          empty={out.length === 0 ? copy.outEmpty : undefined}
        >
          {out.map((p) => (
            <PlayerChip
              key={p.id}
              player={p}
              selected={selected === p.id}
              disabled={!canWrite}
              onClick={() => tapPlace({ kind: "out" }, p.id)}
              drag={dragProps(p.id)}
            />
          ))}
        </ChipGroup>
      </section>

      {/* The table: one row per place, then the bench. */}
      <section aria-label={copy.tabLineup} className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm md:min-w-[720px]">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-semibold text-muted">
                <th scope="col" className="px-1.5 py-1">{copy.colPos}</th>
                <th scope="col" className="hidden px-1.5 py-1 sm:table-cell">{copy.colRole}</th>
                <th scope="col" className="px-1.5 py-1">
                  <span className="inline-flex items-center gap-1">
                    {copy.colAbility}
                    <InfoTip label={copy.colAbility}>{copy.abilityInfo}</InfoTip>
                  </span>
                </th>
                <th scope="col" className="px-1.5 py-1">{copy.colPlayer}</th>
                <th scope="col" className="hidden px-1.5 py-1 sm:table-cell">{copy.colFits}</th>
                <th scope="col" className="hidden px-1.5 py-1 md:table-cell">{copy.colPositions}</th>
                <th scope="col" className="hidden px-1.5 py-1 md:table-cell">{copy.colStatus}</th>
                <th scope="col" className="hidden px-1.5 py-1 text-right md:table-cell">{copy.colAverage}</th>
                <th scope="col" className="hidden px-1.5 py-1 text-right md:table-cell">{copy.colMatches}</th>
                <th scope="col" className="hidden px-1.5 py-1 text-right md:table-cell">{copy.colGoals}</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => {
                const player = playerById.get(tactic.lineup[slot.key] ?? "");
                const role = slotRole(slot, tactic, ideaRoles);
                const ability = player ? roleAbility(player, role) : null;
                const level = player ? positionLevel(player, slot) : null;
                const short = SLOT_SHORT[slot.key] ?? slot.key;
                return (
                  <tr key={slot.key} className={`border-b border-border/70 ${player && player.id === selected ? "bg-primary/10" : ""}`}>
                    <td className="px-1.5 py-0.5">
                      <span className={`inline-flex min-w-10 justify-center rounded px-1 py-0.5 text-xs font-bold ${GROUP_STYLE[slot.group]}`} title={slot.label}>
                        {short}
                      </span>
                    </td>
                    <td className="hidden px-1.5 py-0.5 sm:table-cell">
                      <RoleSelect slot={slot} value={role.key} disabled={!canWrite} copy={copy} onChange={(key) => update((t) => ({ ...t, roles: { ...t.roles, [slot.key]: key } }))} />
                    </td>
                    <td className="px-1.5 py-0.5">
                      <Ability value={ability} />
                    </td>
                    <td className="px-1.5 py-0.5">
                      <div className="flex flex-col gap-1 py-1 sm:py-0">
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
                      <span className="sm:hidden">
                        <RoleSelect slot={slot} value={role.key} disabled={!canWrite} copy={copy} onChange={(key) => update((t) => ({ ...t, roles: { ...t.roles, [slot.key]: key } }))} />
                      </span>
                      </div>
                    </td>
                    <td className="hidden px-1.5 py-0.5 sm:table-cell">{player && <LevelBadge level={level} copy={copy} />}</td>
                    <PlayerCells player={player} copy={copy} />
                  </tr>
                );
              })}
              {Array.from({ length: benchMax }, (_, index) => {
                const player = playerById.get(tactic.bench[index] ?? "");
                return (
                  <tr key={`bench-${index}`} className="border-b border-border/70 bg-surface-muted/40">
                    <td className="px-1.5 py-0.5">
                      <span className="inline-flex min-w-10 justify-center rounded bg-surface-muted px-1 py-0.5 text-xs font-bold text-muted">
                        {copy.benchShort.replace("{n}", String(index + 1))}
                      </span>
                    </td>
                    <td className="hidden px-1.5 py-0.5 text-xs text-muted sm:table-cell">{index === 0 ? copy.bench : ""}</td>
                    <td className="px-1.5 py-0.5" />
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
                    <td className="hidden px-1.5 py-0.5 sm:table-cell" />
                    <PlayerCells player={player} copy={copy} />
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
            className="rounded-lg border border-border bg-surface p-2 text-sm disabled:bg-surface-muted"
          />
        </label>
      </section>
    </div>
  );
}

const GROUP_STYLE: Record<Slot["group"], string> = {
  GK: "bg-[#f3d36b] text-foreground",
  CB: "bg-[#24557c] text-white",
  FB: "bg-[#356a94] text-white",
  CM: "bg-primary text-white",
  W: "bg-[#7b4fa0] text-white",
  ST: "bg-[#b23a48] text-white",
};

function PlayerCells({ player, copy }: { player: TacticPlayer | undefined; copy: TacticsCopy }) {
  if (!player) return <td colSpan={5} className="hidden md:table-cell" />;
  const positions = [...player.positions].sort((a, b) => b.level - a.level).slice(0, 3);
  const status = player.availability;
  const dot = status === "available" ? "bg-scale-high" : status === "limited" ? "bg-scale-mid" : status === "unavailable" ? "bg-scale-low" : "bg-border";
  const statusText = status ? copy[status] : copy.unknown;
  return (
    <>
      <td className="hidden whitespace-nowrap px-1.5 py-0.5 text-xs md:table-cell">
        {positions.map((p, i) => (
          <span key={p.code} className={p.level === 3 ? "font-bold" : "text-muted"}>
            {i > 0 && ", "}
            {p.code}
          </span>
        ))}
      </td>
      <td className="hidden px-1.5 py-0.5 md:table-cell">
        <span className="inline-flex items-center gap-1.5 text-xs" title={statusText}>
          <span className={`size-2.5 rounded-full ${dot}`} aria-hidden="true" />
          {status && status !== "available" ? (
            <span className={status === "unavailable" ? "font-semibold text-danger" : "text-muted"}>{statusText}</span>
          ) : (
            <span className="sr-only">{statusText}</span>
          )}
        </span>
      </td>
      <td className="hidden px-1.5 py-0.5 text-right tabular-nums md:table-cell">{formatScore(player.total)}</td>
      <td className="hidden px-1.5 py-0.5 text-right tabular-nums md:table-cell">{player.matches ?? "–"}</td>
      <td className="hidden px-1.5 py-0.5 text-right tabular-nums md:table-cell">{player.goals ?? "–"}</td>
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
      className="min-h-11 w-full rounded-md border border-border bg-surface px-1.5 text-xs sm:w-40 lg:min-h-8 disabled:border-transparent disabled:bg-transparent"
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
      className="min-h-11 w-full rounded-md border border-border bg-surface px-1.5 text-xs font-semibold sm:w-40 lg:min-h-8 disabled:border-transparent disabled:bg-transparent"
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
  dropProps,
  onTap,
  empty,
}: {
  title: string;
  count: string;
  children: ReactNode;
  dropProps: object;
  onTap: () => void;
  empty?: string;
}) {
  return (
    <div
      {...dropProps}
      onClick={(e) => {
        if (e.target === e.currentTarget) onTap();
      }}
      className="flex flex-col gap-1 rounded-lg border border-dashed border-border p-1.5"
    >
      <p className="flex items-baseline justify-between text-xs font-semibold" onClick={onTap}>
        <span>{title}</span>
        <span className="font-normal text-muted">{count}</span>
      </p>
      <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto" onClick={(e) => e.target === e.currentTarget && onTap()}>
        {children}
        {empty && <p className="text-xs text-muted">{empty}</p>}
      </div>
    </div>
  );
}

function PlayerChip({
  player,
  selected,
  disabled,
  onClick,
  drag,
}: {
  player: TacticPlayer;
  selected: boolean;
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
      className={`inline-flex min-h-8 items-center gap-1 rounded-full border px-2 text-xs ${
        selected ? "border-primary-ink bg-primary text-on-primary" : "border-border bg-surface hover:bg-surface-muted"
      } ${muted ? "opacity-60 line-through" : ""} disabled:cursor-default`}
    >
      <span className="font-bold tabular-nums">{player.shirtNumber ?? "–"}</span>
      <span>{shortName(player.fullName)}</span>
    </button>
  );
}
