import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";

// Small building blocks for the admin pages.

export const btn =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium whitespace-nowrap hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink disabled:opacity-60";
export const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold whitespace-nowrap text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink disabled:opacity-60";
export const btnQuiet =
  "inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
export const input =
  "min-h-11 w-full rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/** The page's heading with its explanation behind the "i" (TJ's rule, 2026-12-26). */
export function PageHead({ title, info, children }: { title: string; info: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-bold">{title}</h1>
        <InfoTip label={`Om ${title.toLowerCase()}`}>{info}</InfoTip>
      </div>
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Tile({
  title,
  action,
  children,
  className = "",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card flex min-w-0 flex-col gap-3.5 p-5 ${className}`}>
      {(title || action) && (
        <div className="flex items-center gap-2">
          {title && <h2 className="font-semibold">{title}</h2>}
          {action && <div className="ml-auto text-sm font-medium text-primary-ink">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const AVATAR_COLOURS = ["bg-[#1f5c3a]", "bg-[#2b6f8f]", "bg-[#8a5a0b]", "bg-[#6b4c9a]", "bg-[#9a3b4c]", "bg-[#3d6b6b]"];

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function colourOf(key: string) {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLOURS[h % AVATAR_COLOURS.length];
}

/** A round badge with the person's initials; dashed and empty when nobody owns the case. */
export function Avatar({ person, size = "sm" }: { person: { userId: string; name: string } | null; size?: "sm" | "lg" }) {
  const dims = size === "lg" ? "size-11 text-sm" : "size-7 text-[0.7rem]";
  if (!person) {
    return (
      <span
        title="Ingen ansvarig"
        className={`${dims} grid shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-muted/50 text-muted`}
        aria-label="Ingen ansvarig"
      >
        +
      </span>
    );
  }
  return (
    <span
      title={person.name}
      className={`${dims} ${colourOf(person.userId)} grid shrink-0 place-items-center rounded-full font-semibold text-white`}
    >
      {initials(person.name)}
    </span>
  );
}

export function Tag({ tone = "grey", children }: { tone?: "grey" | "green" | "yellow" | "red"; children: ReactNode }) {
  const tones = {
    grey: "bg-surface-muted text-muted",
    green: "bg-primary/10 text-primary-ink",
    yellow: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
    red: "bg-danger/10 text-danger",
  };
  return <span className={`rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

/** A row of choices that are links (tabs, filters, periods). */
export function Choices({ items }: { items: { href: string; label: ReactNode; on: boolean }[] }) {
  return (
    <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-[var(--glass-edge)] bg-surface/60 p-1">
      {items.map((i) => (
        <a
          key={i.href}
          href={i.href}
          aria-current={i.on ? "true" : undefined}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
            i.on ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground"
          }`}
        >
          {i.label}
        </a>
      ))}
    </div>
  );
}

/** A filled bar for shares and progress. */
export function Bar({ value, tone = "green", className = "h-1.5" }: { value: number; tone?: "green" | "yellow"; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-full bg-surface-muted ${className}`}>
      <div
        className={`h-full rounded-full ${tone === "yellow" ? "bg-amber-600" : "bg-primary"}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

/** Columns that grow from the bottom, the last one darker (this week / today). */
export function Columns({ values, labels, className = "h-40" }: { values: number[]; labels: string[]; className?: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className={`flex items-end gap-2 ${className}`}>
      {values.map((v, i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className="num text-xs text-muted">{v}</span>
          <div
            className={`w-full rounded-t-md rounded-b-sm ${i === values.length - 1 ? "bg-primary" : "bg-primary/25"}`}
            style={{ height: `${Math.max(2, (v / max) * 78)}%` }}
          />
          <span className="num truncate text-xs text-muted">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

/** A line with a soft area under it (visitors per day). */
export function Spark({ values, className = "h-28" }: { values: number[]; className?: string }) {
  const W = 400;
  const H = 100;
  const max = Math.max(1, ...values) * 1.1;
  const pts = values.length > 1 ? values.map((v, i) => `${(i * W) / (values.length - 1)},${H - (v / max) * H}`) : [`0,${H}`, `${W},${H}`];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`w-full ${className}`} aria-hidden>
      <defs>
        <linearGradient id="spark-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.22" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${H} ${pts.join(" ")} ${W},${H}`} fill="url(#spark-fill)" />
      <polyline points={pts.join(" ")} fill="none" stroke="var(--primary-ink)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const sv = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", ...o });
const dayKey = sv({ year: "numeric", month: "2-digit", day: "2-digit" });
const time = sv({ hour: "2-digit", minute: "2-digit" });
const dayMonth = sv({ day: "numeric", month: "short" });

/** "i dag 11:53", "i går 16:45", "27 dec 21:05" (or without the time). */
export function when(iso: string | null, { withTime = true } = {}) {
  if (!iso) return "–";
  const d = new Date(iso);
  const today = dayKey.format(new Date());
  const yesterday = dayKey.format(new Date(Date.now() - 86_400_000));
  const key = dayKey.format(d);
  const day = key === today ? "i dag" : key === yesterday ? "i går" : dayMonth.format(d).replace(".", "");
  return withTime ? `${day} ${time.format(d)}` : day;
}

export const shortDate = (iso: string) => dayMonth.format(new Date(iso)).replace(".", "");

export function minutes(ms: number | null | undefined) {
  if (ms == null || !Number.isFinite(ms)) return "–";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${s % 60} s`;
}

export const num = (n: number) => new Intl.NumberFormat("sv-SE").format(Math.round(n));
export const pct = (n: number) => `${new Intl.NumberFormat("sv-SE", { maximumFractionDigits: n < 0.1 ? 1 : 0 }).format(n * 100)} %`;
