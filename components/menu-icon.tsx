import type { ReactNode } from "react";
import type { MenuItem } from "@/lib/navigation/menu";

// Line icons for the side menu and the cards on Hem.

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

/** A menu item's line icon, in the current text colour. */
export function MenuIcon({ item, className = "h-[1.125rem] w-[1.125rem]" }: { item: MenuItem; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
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
