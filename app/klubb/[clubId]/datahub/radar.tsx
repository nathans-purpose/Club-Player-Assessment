"use client";

import { EditableText } from "@/components/text-edit";
import { useEffect, useId, useRef, useState } from "react";
import { RADAR_MAX, RADAR_MIN, radarRadius } from "@/lib/calc";
import { formatScore } from "@/lib/format";
import type { Overview } from "@/lib/overview";
import { SQUAD_GROUPS, type SquadGroup } from "@/lib/players/squad-groups";
import type { OverviewCopy } from "./copy";

const SIZE = 200;
const CENTER = SIZE / 2;
const RADIUS = 58;
/** Where the HTML labels sit, in the same units as the SVG. */
const LABEL_RADIUS = 80;
const RINGS = Array.from({ length: RADAR_MAX - RADAR_MIN }, (_, i) => RADAR_MIN + i + 1);

function point(index: number, count: number, r: number): [number, number] {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  return [CENTER + r * Math.cos(angle), CENTER + r * Math.sin(angle)];
}

function polygon(values: (number | null)[]): string {
  return values.map((v, i) => point(i, values.length, v === null ? 0 : radarRadius(v) * RADIUS).join(",")).join(" ");
}

/**
 * Rule 10: the category averages of the whole team against one squad group,
 * from 4 at the centre to 9 at the edge. Only the radar shows; the numbers
 * pop up beside it on hover or focus, and a tap pins them (phones have no hover).
 */
export function RadarCard({ overview, copy }: { overview: Overview; copy: OverviewCopy }) {
  const groupsWithData = SQUAD_GROUPS.filter((g) => Object.values(overview.radar.groups[g]).some((v) => v !== null));
  const [group, setGroup] = useState<SquadGroup>(groupsWithData.includes("MF") ? "MF" : (groupsWithData[0] ?? "MF"));
  const headingId = useId();
  const selectId = useId();
  const detailsId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const open = pinned || hovered || focused;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setPinned(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);
  const { categories } = overview;
  const team = categories.map((c) => overview.radar.team[c.id]);
  const selected = categories.map((c) => overview.radar.groups[group][c.id]);

  return (
    <section aria-labelledby={headingId} className="flex h-full flex-col gap-1 rounded-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <EditableText as="h2" id={headingId} className="text-sm font-semibold" {...copy.editable.radar} />
        {/* A small pill on top; the real select is a 44 px target laid over it. */}
        <div className="relative inline-flex h-7 items-center gap-1 rounded-full border border-border bg-surface-muted px-2.5 text-xs font-semibold focus-within:outline-2 focus-within:outline-primary-ink">
          <label htmlFor={selectId} className="sr-only">
            {copy.radar.compare}
          </label>
          <span aria-hidden="true">{copy.groups[group]}</span>
          <span aria-hidden="true" className="text-[10px] text-muted">
            ▼
          </span>
          <select
            id={selectId}
            value={group}
            onChange={(e) => setGroup(e.target.value as SquadGroup)}
            className="absolute inset-x-0 top-1/2 h-11 w-full -translate-y-1/2 cursor-pointer appearance-none opacity-0"
          >
            {SQUAD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {copy.groups[g]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {categories.length < 3 ? (
        <p className="text-sm text-muted">{copy.radar.tooFew}</p>
      ) : (
        <div
          ref={wrapRef}
          className="relative flex flex-1 flex-col justify-center"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setPinned((p) => !p)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="relative mx-auto block aspect-square w-full max-w-[19rem] rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
          >
            <span className="sr-only">{copy.radar.details}</span>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
              <g fill="none" stroke="var(--border)" strokeWidth="0.6">
                {RINGS.map((v) => (
                  <polygon key={v} points={polygon(categories.map(() => v))} />
                ))}
                {categories.map((c, i) => {
                  const [x, y] = point(i, categories.length, RADIUS);
                  return <line key={c.id} x1={CENTER} y1={CENTER} x2={x} y2={y} />;
                })}
              </g>
              <polygon
                points={polygon(team)}
                fill="none"
                stroke="var(--foreground)"
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              <polygon
                points={polygon(selected)}
                fill="color-mix(in srgb, var(--scale-high) 40%, transparent)"
                stroke="var(--primary)"
                strokeWidth="1.5"
              />
            </svg>
            {categories.map((c, i) => {
              const [x, y] = point(i, categories.length, LABEL_RADIUS);
              return (
                <span
                  key={c.id}
                  aria-hidden="true"
                  style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%` }}
                  className="absolute w-[30%] -translate-x-1/2 -translate-y-1/2 text-center text-[11px] font-semibold leading-tight hyphens-auto"
                >
                  {c.name}
                </span>
              );
            })}
          </button>

          <ul className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs" aria-hidden="true">
            <li className="flex items-center gap-2">
              <span className="inline-block w-5 border-t-2 border-dashed border-foreground" />
              {copy.radar.team}
            </li>
            <li className="flex items-center gap-2">
              <span className="inline-block size-3 rounded-sm border-2 border-primary bg-scale-high/40" />
              {copy.groups[group]}
            </li>
          </ul>

          <div
            id={detailsId}
            hidden={!open}
            className="absolute left-0 right-0 top-full z-30 mt-1 rounded-lg border border-border bg-surface p-3 shadow-lg lg:left-auto lg:right-full lg:top-0 lg:mr-2 lg:mt-0 lg:w-64"
          >
          <table className="w-full text-sm">
            <caption className="sr-only">{copy.radar.caption}</caption>
            <thead>
              <tr className="border-b border-border text-left text-muted">
                <th scope="col" className="py-1 font-medium">
                  {copy.radar.category}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {copy.radar.team}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {copy.groups[group]}
                </th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c, i) => (
                <tr key={c.id} className="border-b border-border last:border-0">
                  <th scope="row" className="py-1 text-left font-normal">
                    {c.name}
                  </th>
                  <td className="py-1 text-right">{formatScore(team[i])}</td>
                  <td className="py-1 text-right font-semibold">{formatScore(selected[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </section>
  );
}
