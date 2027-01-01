"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import { useEdgeFade } from "@/components/edge-fade";
import { SlidingMarker, usePendingHref } from "@/components/sliding-marker";

/**
 * Sub-pages of one of the club's sections, e.g. Fys › Närvaro. With icons the
 * row is compact: only the current tab shows its name, and every name shows
 * while the pointer or keyboard focus is on the row.
 */
export function SectionTabs({
  section,
  tabs,
  label,
}: {
  section: string;
  tabs: { path: string; label: string; icon?: ReactNode }[];
  label: string;
}) {
  const pathname = usePathname();
  const { clubId } = useParams<{ clubId: string }>();
  // An empty section means the tabs are pages of their own right under the club.
  const base = section ? `/klubb/${clubId}/${section}` : `/klubb/${clubId}`;
  // A pressed tab is marked at once, while its page is on its way.
  const { pending, press } = usePendingHref();
  const at = pending ? pending.split("?")[0] : pathname;
  const hrefOf = (path: string) => (path ? `${base}/${path}` : base);
  const bestTab = (p: string) =>
    tabs
      .filter((tab) => (tab.path ? p === hrefOf(tab.path) || p.startsWith(`${hrefOf(tab.path)}/`) : p === base))
      .sort((a, b) => b.path.length - a.path.length)[0]?.path;
  const row = useRef<HTMLElement>(null);
  useEdgeFade(row);
  return (
    <nav ref={row} aria-label={label} className="edge-fade group/tabs relative -mx-4 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
      <ul className="glass glass-tabs relative isolate inline-flex gap-1 rounded-full p-1">
        {/* The current tab's marking glides to the next tab, also onto the next page's row. */}
        <SlidingMarker
          id={`tabs-${label}`}
          watch={at}
          className="tab-marker pointer-events-none absolute top-0 left-0 -z-10 rounded-full"
        />
        {tabs.map((tab) => {
          const href = hrefOf(tab.path);
          // The most specific tab wins: Trupp › Frånvarohistorik › a player is not also Truppen.
          const isAt = (p: string) => bestTab(p) === tab.path;
          const current = isAt(pathname);
          // Shown as current from the press on: marking and name move at once.
          const shown = isAt(at);
          return (
            <li key={tab.path}>
              <Link
                href={href}
                onClick={(e) => press(e, href)}
                aria-current={current ? "page" : undefined}
                data-marker-active={shown ? "" : undefined}
                title={tab.icon ? tab.label : undefined}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 font-medium max-sm:gap-1.5 max-sm:px-2.5 max-sm:text-[13px] focus-visible:outline-2 focus-visible:outline-primary-ink ${
                  shown ? "text-primary-ink" : "text-muted hover:text-foreground"
                }`}
              >
                {tab.icon && (
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="size-5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {tab.icon}
                  </svg>
                )}
                <span
                  className={
                    tab.icon && !shown
                      ? "sr-only group-hover/tabs:not-sr-only group-focus-within/tabs:not-sr-only"
                      : undefined
                  }
                >
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
