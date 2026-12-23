import type { ReactNode } from "react";
import { POSITION_COORDS, type PositionCode } from "@/lib/positions";

export type PitchOrientation = "vertical" | "horizontal";

/**
 * A football pitch, attacking upward, or to the right when horizontal (it
 * takes less height that way). Children are placed with
 * `pitchSpotStyle(code, orientation)`; the markings are decorative.
 */
export function Pitch({
  children,
  label,
  orientation = "vertical",
  className,
  stretch = false,
}: {
  children: ReactNode;
  label: string;
  orientation?: PitchOrientation;
  /** Fills its box whatever its shape (the markings stretch a little); the parent sets the size. */
  stretch?: boolean;
  /** Replaces the default size, e.g. to cap the height of a horizontal pitch. */
  className?: string;
}) {
  const horizontal = orientation === "horizontal";
  return (
    <div
      role="group"
      aria-label={label}
      className={`relative mx-auto overflow-visible rounded-xl bg-pitch ${
        stretch ? "" : horizontal ? "aspect-[100/68]" : "aspect-[68/100]"
      } ${className ?? (stretch ? "h-full w-full" : horizontal ? "w-full" : "w-full max-w-sm")}`}
    >
      <svg
        viewBox={horizontal ? "0 0 100 68" : "0 0 68 100"}
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio={stretch ? "none" : undefined}
        aria-hidden="true"
      >
        <g
          fill="none"
          stroke="var(--pitch-line)"
          strokeWidth={stretch ? 1.25 : 0.4}
          className={stretch ? "[&>*]:[vector-effect:non-scaling-stroke]" : undefined}
          // The same markings, turned a quarter so the attack goes right.
          transform={horizontal ? "translate(100 0) rotate(90)" : undefined}
        >
          <rect x="2" y="2" width="64" height="96" rx="0.5" />
          <line x1="2" y1="50" x2="66" y2="50" />
          <circle cx="34" cy="50" r="8" />
          <rect x="15" y="2" width="38" height="15" />
          <rect x="25" y="2" width="18" height="5.5" />
          <rect x="15" y="83" width="38" height="15" />
          <rect x="25" y="92.5" width="18" height="5.5" />
        </g>
      </svg>
      {children}
    </div>
  );
}

/** Where a position sits on the pitch, in percent from the left and the top. */
export function pitchPoint(code: PositionCode, orientation: PitchOrientation = "vertical") {
  const { x, y } = POSITION_COORDS[code];
  // Attacking right: the goal end moves from the top to the right, and the
  // left flank (x small) ends up at the top.
  return orientation === "horizontal" ? { x: 100 - y, y: x } : { x, y };
}

export function pitchSpotStyle(code: PositionCode, orientation: PitchOrientation = "vertical") {
  const { x, y } = pitchPoint(code, orientation);
  return { left: `${x}%`, top: `${y}%`, transform: "translate(-50%, -50%)" } as const;
}

/** Background for a position by level 1–3: more lime for a better fit. */
export function levelBackground(level: number | null | undefined): string | undefined {
  if (!level) return undefined;
  const strength = level >= 3 ? 100 : level >= 2 ? 65 : 35;
  return `color-mix(in srgb, var(--scale-high) ${strength}%, var(--surface))`;
}
