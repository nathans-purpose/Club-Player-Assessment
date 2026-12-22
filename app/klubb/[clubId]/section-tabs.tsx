"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

/** Sub-pages of one of the club's sections, e.g. Fys › Närvaro. */
export function SectionTabs({ section, tabs, label }: { section: string; tabs: { path: string; label: string }[]; label: string }) {
  const pathname = usePathname();
  const { clubId } = useParams<{ clubId: string }>();
  // An empty section means the tabs are pages of their own right under the club.
  const base = section ? `/klubb/${clubId}/${section}` : `/klubb/${clubId}`;
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-1 border-b border-border">
        {tabs.map((tab) => {
          const href = tab.path ? `${base}/${tab.path}` : base;
          const current = tab.path ? pathname === href || pathname.startsWith(`${href}/`) : pathname === base;
          return (
            <li key={tab.path}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
                  current ? "border-primary text-primary-ink" : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
