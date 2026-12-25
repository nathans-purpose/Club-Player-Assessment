"use client";

import { EditableText } from "@/components/text-edit";
import { type PointerEvent as ReactPointerEvent, useEffect, useId, useRef, useState } from "react";
import { RADAR_MAX, RADAR_MIN } from "@/lib/calc";
import { formatScore } from "@/lib/format";
import type { Overview } from "@/lib/overview";
import { SQUAD_GROUPS, type SquadGroup } from "@/lib/players/squad-groups";
import type { OverviewCopy } from "./copy";

const SIZE = 200;
const CENTER = SIZE / 2;
const RADIUS = 64;
/** Where the HTML labels sit, in the same units as the SVG. */
const LABEL_RADIUS = 84;

/** The scale's centre and edge (whole numbers). */
type Range = { lo: number; hi: number };

/**
 * The scale fits the numbers: one step below the lowest value at the centre,
 * the highest value rounded up at the edge, so small differences between the
 * squad groups can be seen (TJ 2026-12-25). Without numbers, 4 to 9.
 */
export function radarRange(values: readonly (number | null)[]): Range {
  const known = values.filter((v): v is number => v !== null);
  if (known.length === 0) return { lo: RADAR_MIN, hi: RADAR_MAX };
  const lo = Math.max(0, Math.floor(Math.min(...known)) - 1);
  const hi = Math.min(10, Math.max(Math.ceil(Math.max(...known)), lo + 3));
  return { lo, hi };
}

function rings({ lo, hi }: Range): number[] {
  return Array.from({ length: hi - lo }, (_, i) => lo + i + 1);
}

function scaled(v: number, { lo, hi }: Range): number {
  return Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
}

/**
 * One colour in four shades, light to dark: how much of the club's ink colour
 * is mixed into the card's surface. Works in light and dark mode alike.
 */
const GROUP_SHADE: Record<SquadGroup, number> = { MV: 30, FÖ: 52, MF: 75, AN: 100 };

export function groupColor(group: SquadGroup): string {
  return `color-mix(in srgb, var(--primary-ink) ${GROUP_SHADE[group]}%, var(--surface))`;
}

type Point = [number, number];

function point(index: number, count: number, r: number): Point {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  return [CENTER + r * Math.cos(angle), CENTER + r * Math.sin(angle)];
}

function corners(values: (number | null)[], range: Range): Point[] {
  return values.map((v, i) => point(i, values.length, v === null ? 0 : scaled(v, range) * RADIUS));
}

function polygon(values: (number | null)[], range: Range): string {
  return corners(values, range)
    .map((p) => p.join(","))
    .join(" ");
}

/** The shoelace area of a polygon. */
function area(poly: readonly Point[]): number {
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) sum += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  return Math.abs(sum) / 2;
}

/** Ray casting: is (x, y) inside the polygon? */
export function insidePolygon([x, y]: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The category axis closest to the pointer's direction from the centre. */
function nearestAxis([x, y]: Point, count: number): number {
  const angle = Math.atan2(y - CENTER, x - CENTER) + Math.PI / 2;
  const step = (2 * Math.PI) / count;
  return ((Math.round(angle / step) % count) + count) % count;
}

type Hover = { at: Point; groups: SquadGroup[]; axis: number };

/**
 * Rule 10: the category averages of every squad group, each a shade of one
 * colour, with the whole team's average as a dashed line, on a scale that fits
 * the numbers. Pointing at the radar names the squad groups under the
 * pointer (all of them where they overlap) with their value on the nearest
 * category. A tap or Enter pins the full table (phones have no hover).
 */
export function RadarCard({ overview, copy }: { overview: Overview; copy: OverviewCopy }) {
  const groups = SQUAD_GROUPS.filter((g) => Object.values(overview.radar.groups[g]).some((v) => v !== null));
  const headingId = useId();
  const detailsId = useId();
  const softId = `radar-soft-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const [legendHover, setLegendHover] = useState<SquadGroup | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const open = pinned || focused;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPinned(false);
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
  const values = Object.fromEntries(
    groups.map((g) => [g, categories.map((c) => overview.radar.groups[g][c.id])]),
  ) as Record<SquadGroup, (number | null)[]>;
  const range = radarRange([...team, ...groups.flatMap((g) => values[g])]);
  const shapes = Object.fromEntries(groups.map((g) => [g, corners(values[g], range)])) as Record<SquadGroup, Point[]>;

  function track(e: ReactPointerEvent) {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const at: Point = [((e.clientX - box.left) / box.width) * SIZE, ((e.clientY - box.top) / box.height) * SIZE];
    const under = groups.filter((g) => insidePolygon(at, shapes[g]));
    setHover(under.length ? { at, groups: under, axis: nearestAxis(at, categories.length) } : null);
  }

  // What is lit: the groups under the pointer, else the legend entry pointed at.
  const lit: SquadGroup[] = hover?.groups ?? (legendHover ? [legendHover] : []);
  // Biggest shape at the bottom, smallest on top, so a group that is best at
  // everything never hides the others: their colours lie over it (TJ 2026-12-25).
  const order = [...groups].sort((a, b) => area(shapes[b]) - area(shapes[a]));

  return (
    <section aria-labelledby={headingId} className="flex h-full flex-col gap-1 card p-3">
      <EditableText as="h2" id={headingId} className="text-sm font-semibold" {...copy.editable.radar} />

      {categories.length < 3 ? (
        <p className="text-sm text-muted">{copy.radar.tooFew}</p>
      ) : (
        <div ref={wrapRef} className="relative flex flex-1 flex-col justify-center">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setPinned((p) => !p)}
            onFocus={(e) => setFocused(e.currentTarget.matches(":focus-visible"))}
            onBlur={() => setFocused(false)}
            onPointerMove={track}
            onPointerDown={track}
            onPointerLeave={() => setHover(null)}
            className="relative mx-auto block aspect-square w-full max-w-[19rem] rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
          >
            <span className="sr-only">{copy.radar.details}</span>
            <svg ref={svgRef} viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
              <defs>
                <filter id={softId} x="-10%" y="-10%" width="120%" height="120%">
                  <feGaussianBlur stdDeviation="0.7" />
                </filter>
              </defs>
              <g fill="none" stroke="var(--border)" strokeWidth="0.6">
                {rings(range).map((v) => (
                  <polygon key={v} points={polygon(categories.map(() => v), range)} />
                ))}
                {categories.map((c, i) => {
                  const [x, y] = point(i, categories.length, RADIUS);
                  return <line key={c.id} x1={CENTER} y1={CENTER} x2={x} y2={y} />;
                })}
              </g>
              {order.map((g) => {
                const dimmed = lit.length > 0 && !lit.includes(g);
                return (
                  <polygon
                    key={g}
                    data-group={g}
                    points={polygon(values[g], range)}
                    // One even colour with soft, rounded edges: no outline of
                    // another shade, just the fill blurred slightly at its rim.
                    fill={groupColor(g)}
                    stroke={groupColor(g)}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    opacity={dimmed ? 0.2 : 0.88}
                    filter={`url(#${softId})`}
                    className="transition-opacity duration-150"
                  />
                );
              })}
              {/* The team's average stays on top as a faded dashed line. */}
              <polygon
                points={polygon(team, range)}
                fill="none"
                stroke="var(--foreground)"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="3 2"
                pointerEvents="none"
              />
              {hover && (
                <line
                  x1={CENTER}
                  y1={CENTER}
                  x2={point(hover.axis, categories.length, RADIUS)[0]}
                  y2={point(hover.axis, categories.length, RADIUS)[1]}
                  stroke="var(--foreground)"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
              )}
            </svg>
            {categories.map((c, i) => {
              const [x, y] = point(i, categories.length, LABEL_RADIUS);
              return (
                <span
                  key={c.id}
                  aria-hidden="true"
                  style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%` }}
                  className={`absolute w-[30%] -translate-x-1/2 -translate-y-1/2 text-center text-[11px] leading-tight hyphens-auto ${
                    hover?.axis === i ? "font-bold" : "font-semibold"
                  }`}
                >
                  {c.name}
                </span>
              );
            })}

            {hover && (
              <span
                aria-hidden="true"
                data-testid="radar-hover"
                style={{
                  left: `${(hover.at[0] / SIZE) * 100}%`,
                  top: `${(hover.at[1] / SIZE) * 100}%`,
                }}
                // Beside the pointer, on the side away from the centre, so the shapes stay in view.
                className={`pointer-events-none absolute z-20 w-max max-w-[13rem] -translate-y-1/2 rounded-lg border border-border bg-surface/95 px-2.5 py-1.5 text-left text-xs shadow-lg ${
                  hover.at[0] >= CENTER ? "translate-x-4" : "-translate-x-[calc(100%+1rem)]"
                }`}
              >
                <span className="block font-semibold">
                  {hover.groups.length > 1
                    ? copy.radar.overlap.replace("{n}", String(hover.groups.length))
                    : copy.groups[hover.groups[0]]}
                </span>
                <span className="block text-muted">{categories[hover.axis].name}</span>
                <span className="mt-1 flex flex-col gap-0.5">
                  {hover.groups.map((g) => (
                    <span key={g} className="flex items-center gap-2">
                      <span className="inline-block size-2.5 rounded-sm" style={{ background: groupColor(g) }} />
                      <span className="flex-1">{copy.groups[g]}</span>
                      <span className="font-semibold tabular-nums">{formatScore(values[g][hover.axis])}</span>
                    </span>
                  ))}
                  <span className="flex items-center gap-2 text-muted">
                    <span className="inline-block w-2.5 border-t-2 border-dashed border-foreground/50" />
                    <span className="flex-1">{copy.radar.team}</span>
                    <span className="tabular-nums">{formatScore(team[hover.axis])}</span>
                  </span>
                </span>
              </span>
            )}
          </button>

          <ul className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs" aria-hidden="true">
            <li className="flex items-center gap-1.5">
              <span className="inline-block w-5 border-t-2 border-dashed border-foreground/50" />
              {copy.radar.team}
            </li>
            {groups.map((g) => (
              <li
                key={g}
                className={`flex items-center gap-1.5 transition-opacity ${lit.length && !lit.includes(g) ? "opacity-40" : ""}`}
                onMouseEnter={() => setLegendHover(g)}
                onMouseLeave={() => setLegendHover(null)}
              >
                <span
                  className="inline-block size-3 rounded-sm"
                  style={{ background: groupColor(g) }}
                />
                {copy.groups[g]}
              </li>
            ))}
          </ul>

          <div
            id={detailsId}
            hidden={!open}
            className="absolute left-0 right-0 top-full z-30 mt-1 rounded-lg border border-border bg-surface p-3 shadow-lg lg:left-auto lg:right-full lg:top-0 lg:mr-2 lg:mt-0 lg:w-[22rem]"
          >
            <table className="w-full text-sm">
              <caption className="sr-only">{copy.radar.caption}</caption>
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th scope="col" className="py-1 font-medium">
                    {copy.radar.category}
                  </th>
                  <th scope="col" className="py-1 pl-2 text-right font-medium">
                    {copy.radar.team}
                  </th>
                  {groups.map((g) => (
                    <th key={g} scope="col" className="py-1 pl-2 text-right font-medium">
                      <span aria-hidden="true" title={copy.groups[g]}>
                        {g}
                      </span>
                      <span className="sr-only">{copy.groups[g]}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {categories.map((c, i) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <th scope="row" className="py-1 text-left font-normal">
                      {c.name}
                    </th>
                    <td className="py-1 pl-2 text-right">{formatScore(team[i])}</td>
                    {groups.map((g) => (
                      <td key={g} className="py-1 pl-2 text-right font-semibold tabular-nums">
                        {formatScore(values[g][i])}
                      </td>
                    ))}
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
