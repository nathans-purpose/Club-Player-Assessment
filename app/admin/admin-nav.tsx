"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  count?: number;
  urgent?: boolean;
};

const ICONS = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  clubs: <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />,
  inbox: (
    <>
      <path d="M3 13l3-8h12l3 8v6H3z" />
      <path d="M3 13h5l1 3h6l1-3h5" />
    </>
  ),
  send: (
    <>
      <path d="M21 3L10 14" />
      <path d="M21 3l-7 18-4-7-7-4z" />
    </>
  ),
  bug: (
    <>
      <rect x="7" y="8" width="10" height="12" rx="5" />
      <path d="M12 8V5M3 13h4M17 13h4M4 19l3-2M20 19l-3-2M4 7l3 2M20 7l-3 2" />
    </>
  ),
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  usage: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
      <circle cx="17" cy="9" r="2.6" />
      <path d="M17 14.5c2.4 0 4 1.5 4.6 4" />
    </>
  ),
};

/** The admin page's own menu: a column on computers, a row that wraps on phones. */
export function AdminNav({ groups }: { groups: { heading?: string; items: AdminNavItem[] }[] }) {
  const pathname = usePathname();
  const isOn = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1 max-lg:flex-row max-lg:flex-wrap max-lg:gap-x-1">
      {groups.map((g, gi) => (
        <div key={gi} className="flex flex-col gap-0.5 max-lg:contents">
          {g.heading && (
            <p className="px-3 pt-5 pb-1.5 text-xs font-semibold tracking-wider text-muted uppercase max-lg:hidden">{g.heading}</p>
          )}
          {g.items.map((item) => {
            const on = isOn(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary-ink max-lg:min-h-10 max-lg:px-2.5 max-lg:text-sm ${
                  on ? "card text-primary-ink" : "text-foreground hover:bg-surface-muted"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className={`size-[1.15rem] shrink-0 ${on ? "" : "text-muted"}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  {ICONS[item.icon]}
                </svg>
                <span className="truncate">{item.label}</span>
                {item.count ? (
                  <span
                    className={`num ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs text-white ${
                      item.urgent ? "bg-danger" : "bg-primary"
                    }`}
                  >
                    {item.count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
