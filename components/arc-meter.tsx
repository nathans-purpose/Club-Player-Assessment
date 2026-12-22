import { useId } from "react";

// A meter shaped like an arc of short ticks: the share that is done is drawn
// in the club colours, the rest in the border colour. The number in the middle
// is plain text, so it reads the same with any club colour.

const TICKS = 36;
const START = -120; // degrees from straight up
const END = 120;

export function ArcMeter({
  share,
  value,
  label,
  caption,
  size = 152,
}: {
  /** 0–1. */
  share: number;
  value: string;
  label: string;
  caption?: string;
  size?: number;
}) {
  const gradientId = useId();
  const done = Math.round(Math.max(0, Math.min(1, share)) * TICKS);
  const c = 50;
  const outer = 47;
  const inner = 38;
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const angle = ((START + ((END - START) * i) / (TICKS - 1)) * Math.PI) / 180;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    return { x1: c + inner * sin, y1: c - inner * cos, x2: c + outer * sin, y2: c - outer * cos, on: i < done };
  });
  return (
    <figure className="relative m-0 shrink-0" style={{ width: size, height: size * 0.82 }}>
      <svg viewBox="0 0 100 82" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" x2="100" y1="0" y2="0">
            <stop offset="0" stopColor="var(--primary)" />
            <stop offset="1" stopColor="color-mix(in srgb, var(--accent) 70%, var(--primary))" />
          </linearGradient>
        </defs>
        {ticks.map(({ on, ...line }, i) => (
          <line
            key={i}
            {...line}
            stroke={on ? `url(#${gradientId})` : "var(--border)"}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ))}
      </svg>
      <figcaption className="absolute inset-x-0 top-[30%] flex flex-col items-center text-center">
        <span className="num text-[1.6rem] leading-none">{value}</span>
        {caption && <span className="text-xs font-semibold text-muted">{caption}</span>}
        <span className="mt-0.5 max-w-[80%] text-[11px] leading-tight text-muted">{label}</span>
      </figcaption>
    </figure>
  );
}
