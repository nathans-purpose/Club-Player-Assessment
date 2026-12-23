"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import type { ReactNode } from "react";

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
  return (
    <nav aria-label={label} className="group/tabs relative -mx-4 overflow-x-auto px-4 py-1">
      <ul className="glass glass-tabs inline-flex gap-1 rounded-full p-1">
        {tabs.map((tab) => {
          const href = tab.path ? `${base}/${tab.path}` : base;
          const current = tab.path ? pathname === href || pathname.startsWith(`${href}/`) : pathname === base;
          return (
            <li key={tab.path}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                title={tab.icon ? tab.label : undefined}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 font-medium max-sm:gap-1.5 max-sm:px-2.5 max-sm:text-[13px] focus-visible:outline-2 focus-visible:outline-primary-ink ${
                  current ? "text-primary-ink" : "text-muted hover:text-foreground"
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
                    tab.icon && !current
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
