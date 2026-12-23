"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MenuIcon as Icon } from "@/components/menu-icon";
import { MetalSymbol } from "@/components/metal-logo";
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
          className={`flex min-h-11 items-center gap-3 overflow-hidden rounded-2xl border px-1.5 py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
            current
              ? "border-[var(--glass-edge)] bg-[linear-gradient(100deg,color-mix(in_srgb,var(--primary)_16%,var(--surface)),color-mix(in_srgb,var(--accent)_7%,var(--surface)))] font-semibold"
              : "border-transparent hover:bg-surface-muted"
          }`}
        >
          {/* Just the icon; in the club colour on the current page. */}
          <span className={`icon-tile relative size-9 ${current ? "" : "!text-muted"}`}>
            <Icon item={l.item} />
            {/* While the menu is folded to icons, a count shows as a dot on the icon. */}
            {l.badge ? <span aria-hidden="true" className="rail-dot absolute top-1 right-1 size-2.5 rounded-full bg-danger ring-2 ring-surface" /> : null}
          </span>
          <span className="rail-label flex-1 whitespace-nowrap">{l.label}</span>
          {l.badge ? (
            <span className="rail-label mr-1.5 min-w-6 rounded-full bg-danger px-1.5 text-center text-xs font-bold tabular-nums text-white">
              {l.badge}
              <span className="sr-only"> {copy.badge}</span>
            </span>
          ) : null}
        </Link>
      </li>
    );
  };
  const heading = (text: string) => (
    <p className="rail-label mt-5 mb-1 px-3 text-xs font-medium whitespace-nowrap text-muted">{text}</p>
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
          <summary className="relative flex min-h-11 cursor-pointer list-none items-center justify-between overflow-hidden rounded-lg px-3 text-xs font-medium whitespace-nowrap text-muted hover:bg-surface-muted">
            {/* Folded to icons: three dots in the icon column instead of the words. */}
            <span aria-hidden="true" className="rail-dot absolute inset-y-0 left-1.5 flex w-9 items-center justify-center text-base tracking-widest">
              ···
            </span>
            <span className="rail-label">{copy.more}</span>
            <span aria-hidden="true" className="rail-label">
              ▾
            </span>
          </summary>
          <ul className="flex flex-col gap-0.5">{groups.more.map(link)}</ul>
        </details>
      )}
      {/* Only on a phone, where the drawer also stands in for the top bar. */}
      {footer && <div className="mt-6 border-t border-border pt-4 sm:hidden">{footer}</div>}
      {(copy.person || copy.role) && (
        <div className="mt-auto flex items-center gap-3 overflow-hidden border-t border-border px-1.5 pt-4">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary-ink"
          >
            {initials(copy.person ?? copy.role ?? "")}
          </span>
          <span className="rail-label min-w-0 whitespace-nowrap">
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

/**
 * On small screens the same menu opens from a button in the top bar. On a
 * phone there is no top bar: the button sits left of the page's heading, and
 * the drawer also holds what the bar has on bigger screens (`header` on top:
 * club, team and season; `footer` below the pages: settings and account).
 */
export function MobileMenu({
  groups,
  copy,
  header,
  footer,
}: {
  groups: NavGroups;
  copy: NavCopy;
  header?: ReactNode;
  footer?: ReactNode;
}) {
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
        className="relative inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink max-sm:size-11 max-sm:justify-center max-sm:px-0"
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
        <span className="max-sm:sr-only">{copy.open}</span>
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
            className="absolute inset-y-2 left-2 flex w-72 max-w-[85vw] flex-col overflow-y-auto rounded-[1.25rem] border border-border bg-surface p-3 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-end gap-2">
              <MetalSymbol className="h-8 w-[2.1rem] shrink-0" scale={1} speed={0.5} intro={false} />
              {header && <div className="min-w-0 flex-1 sm:hidden">{header}</div>}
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
            <SideMenu
              groups={groups}
              copy={copy}
              footer={
                footer && (
                  // A press on Redigera texter, Mörkt läge or a link closes the drawer, so the page shows the result.
                  <div
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a, button:not([type=submit])")) setOpen(false);
                    }}
                  >
                    {footer}
                  </div>
                )
              }
            />
          </div>
        </div>
      )}
    </>
  );
}
