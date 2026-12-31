import type { ReactNode } from "react";

// The small versions of Hem's cards on a phone (TJ, 2026-12-31): the same
// kind of content as on the computer, in smaller type, so every tile shows
// something real (a list, a wheel, a table) instead of one number. Hem still
// fits one screen; a press on a tile opens the details as before.
//
// A list that scrolls sits above the tile's press button (z-[2]), so a finger
// can scroll it; a press on it still opens the details (see tile.tsx).

/** The tile's content, filling it from the heading down. */
export function Mini({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex min-h-0 flex-1 flex-col gap-1 ${className}`}>{children}</div>;
}

/** A small key number with a word after it, on one line. */
export function MiniHead({ value, label, tone = "" }: { value: ReactNode; label?: ReactNode; tone?: string }) {
  return (
    <p className="flex min-w-0 shrink-0 items-baseline gap-1.5">
      <span className={`num text-lg leading-none ${tone}`}>{value}</span>
      {label && <span className="truncate text-[11px] text-muted">{label}</span>}
    </p>
  );
}

/** A list that shows the rows that fit and scrolls inside the tile for the rest. */
export function MiniList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul
      aria-label={label}
      className="relative z-[2] -mx-0.5 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain px-0.5 [scrollbar-width:none]"
    >
      {children}
    </ul>
  );
}

/** One row of a small list: an optional date or number first, the text, and an optional value at the end. */
export function MiniRow({
  lead,
  children,
  end,
  dot,
  strong = false,
  narrow = false,
  endTone = "text-muted",
}: {
  /** A short lead, such as a place in the table. */
  narrow?: boolean;
  lead?: ReactNode;
  children: ReactNode;
  end?: ReactNode;
  /** A colour dot before the text. */
  dot?: string;
  /** Marked (the own team, an unread report). */
  strong?: boolean;
  endTone?: string;
}) {
  return (
    <li
      data-own={strong || undefined}
      className={`flex min-h-[1.375rem] shrink-0 items-center gap-1.5 border-b border-border/60 text-[11px] leading-tight last:border-b-0 ${
        strong ? "-mx-0.5 rounded-md border-transparent bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] px-0.5 font-semibold" : ""
      }`}
    >
      {lead !== undefined && <span className={`num shrink-0 text-[10px] text-muted ${narrow ? "w-3.5 text-right" : "w-8"}`}>{lead}</span>}
      {dot && <span className="size-1.5 shrink-0 rounded-full" style={{ background: dot }} aria-hidden="true" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {end !== undefined && <span className={`num shrink-0 text-[10px] ${endTone}`}>{end}</span>}
    </li>
  );
}

/** A thin bar made of coloured parts, each as wide as its share. */
export function MiniBar({ parts, className = "" }: { parts: { n: number; color: string }[]; className?: string }) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  return (
    <span className={`flex h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-surface-muted ${className}`} aria-hidden="true">
      {total > 0 &&
        parts.map((p, i) => (p.n > 0 ? <span key={i} className="h-full" style={{ width: `${(p.n / total) * 100}%`, background: p.color }} /> : null))}
    </span>
  );
}

/** A label over a share of something, with the bar under it (Intäkter 64 %). */
export function MiniMeter({ label, share, color = "var(--primary)", value }: { label: string; share: number; color?: string; value?: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-0.5">
      <span className="flex justify-between gap-1 text-[11px] leading-tight">
        <span className="truncate text-muted">{label}</span>
        <span className="num">{value ?? `${Math.round(share * 100)} %`}</span>
      </span>
      <span className="block h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
        <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, background: color }} />
      </span>
    </div>
  );
}

/** Small round tags that wrap (key words, positions). */
export function MiniTags({ items }: { items: { key: string; label: ReactNode; tone?: string }[] }) {
  return (
    <ul className="flex shrink-0 flex-wrap gap-1">
      {items.map((i) => (
        <li key={i.key} className={`max-w-full truncate rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-tight ${i.tone ?? "bg-surface-muted"}`}>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** "Isak Lund" → "Isak L.": short enough for a phone's tile. */
export function initialName(full: string): string {
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return full.trim();
  return `${parts[0]} ${parts[parts.length - 1]![0]}.`;
}
