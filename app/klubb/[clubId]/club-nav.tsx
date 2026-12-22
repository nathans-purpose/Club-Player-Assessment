"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MenuItem } from "@/lib/navigation/menu";

export type NavLink = { item: MenuItem; path: string; also?: readonly string[]; label: string; badge?: number };
export type NavGroups = { main: NavLink[]; club: NavLink[]; more: NavLink[] };
export type NavCopy = {
  label: string;
  club: string;
  more: string;
  /** The person's staff role, e.g. Huvudtränare, and name: shown at the bottom of the menu. */
  role: string | null;
  person: string | null;
  open: string;
  close: string;
  badge: string;
};

function useCurrent() {
  const pathname = usePathname();
  const { clubId } = useParams<{ clubId: string }>();
  return {
    clubId,
    isCurrent: (path: string, also: readonly string[] = []) =>
      [path, ...also].some((p) => {
        const href = `/klubb/${clubId}/${p}`;
        return pathname === href || pathname.startsWith(`${href}/`);
      }),
  };
}

/** The club's main pages as a list down the left side, like a manager game's menu. */
export function SideMenu({ groups, copy, footer }: { groups: NavGroups; copy: NavCopy; footer?: ReactNode }) {
  const { clubId, isCurrent } = useCurrent();
  const link = (l: NavLink) => {
    const current = isCurrent(l.path, l.also);
    return (
      <li key={l.item}>
        <Link
          href={`/klubb/${clubId}/${l.path}`}
          aria-current={current ? "page" : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
            current ? "bg-primary text-on-primary" : "hover:bg-surface-muted"
          }`}
        >
          <Icon item={l.item} />
          <span className="flex-1">{l.label}</span>
          {l.badge ? (
            <span
              className={`min-w-6 rounded-full px-1.5 text-center text-xs font-bold tabular-nums ${
                current ? "bg-on-primary text-primary-ink" : "bg-danger text-white"
              }`}
            >
              {l.badge}
              <span className="sr-only"> {copy.badge}</span>
            </span>
          ) : null}
        </Link>
      </li>
    );
  };
  const heading = (text: string) => (
    <p className="mt-5 mb-1 px-3 text-xs font-semibold tracking-wide text-muted uppercase">{text}</p>
  );
  const moreOpen = groups.more.some((l) => isCurrent(l.path, l.also));

  return (
    <nav aria-label={copy.label} className="flex flex-1 flex-col">
      <ul className="flex flex-col gap-0.5">{groups.main.map(link)}</ul>
      {groups.club.length > 0 && (
        <>
          {heading(copy.club)}
          <ul className="flex flex-col gap-0.5">{groups.club.map(link)}</ul>
        </>
      )}
      {groups.more.length > 0 && (
        <details open={moreOpen} className="mt-5 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg px-3 text-xs font-semibold tracking-wide text-muted uppercase hover:bg-surface-muted">
            {copy.more}
            <span aria-hidden="true">▾</span>
          </summary>
          <ul className="flex flex-col gap-0.5">{groups.more.map(link)}</ul>
        </details>
      )}
      {footer && <div className="mt-6 border-t border-border pt-4">{footer}</div>}
      {(copy.person || copy.role) && (
        <div className="mt-auto flex items-center gap-3 border-t border-border px-3 pt-4">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary-ink"
          >
            {initials(copy.person ?? copy.role ?? "")}
          </span>
          <span className="min-w-0">
            {copy.person && <span className="block truncate text-sm font-semibold">{copy.person}</span>}
            {copy.role && <span className="block truncate text-xs text-muted">{copy.role}</span>}
          </span>
        </div>
      )}
    </nav>
  );
}

/** "Anna Berg" → "AB"; an e-mail gives its first letter. */
function initials(text: string) {
  const words = text.split("@")[0].split(/[\s.]+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0]?.[0] ?? "")).toLocaleUpperCase("sv");
}

/** On small screens the same menu opens from a button in the top bar. */
export function MobileMenu({ groups, copy, footer }: { groups: NavGroups; copy: NavCopy; footer?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const badge = groups.main.reduce((sum, l) => sum + (l.badge ?? 0), 0);

  // Close after following a link.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="club-menu"
        onClick={() => setOpen(true)}
        className="relative inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
        </svg>
        {copy.open}
        {badge > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-danger px-1 text-center text-xs font-bold text-white">
            {badge}
            <span className="sr-only"> {copy.badge}</span>
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <div
            ref={panel}
            id="club-menu"
            role="dialog"
            aria-modal="true"
            aria-label={copy.label}
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-surface p-3 shadow-xl"
          >
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  button.current?.focus();
                }}
                className="min-h-11 rounded-lg px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                {copy.close}
              </button>
            </div>
            <SideMenu groups={groups} copy={copy} footer={footer} />
          </div>
        </div>
      )}
    </>
  );
}

const ICONS: Record<MenuItem, ReactNode> = {
  home: <path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" />,
  notices: <path d="M6 16V11a6 6 0 1112 0v5l2 2H4l2-2zM10 20a2 2 0 004 0" />,
  squad: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5a3 3 0 010 6M18 14c2 .6 3 2.8 3 6" />
    </>
  ),
  // Bars of a chart.
  datahub: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  tactics: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 4v16" />
      <path d="M6 9l3 3M9 9l-3 3M15 15c1.5-3 3-4 4.5-4.5M17.5 9.5l2 1-1 2" />
    </>
  ),
  scouting: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  training: <path d="M3 12h3M18 12h3M6 8v8M18 8v8M9 6v12M15 6v12M9 12h6" />,
  match: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7l4 3-1.5 4.5h-5L8 10z" />
    </>
  ),
  playingIdea: <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z" />,
  season: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
};

function Icon({ item }: { item: MenuItem }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[item]}
    </svg>
  );
}
