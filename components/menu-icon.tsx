import type { ReactNode } from "react";
import type { MenuItem } from "@/lib/navigation/menu";

// Icons for the side menu and the cards on Hem: a line drawing with a soft
// fill of the same colour on its main shape, so every icon reads as one family.
// Each depicts the thing itself (a chart board, a tactics board, a ball).

/** The soft fill on an icon's main shape. */
const soft = { fill: "currentColor", fillOpacity: 0.16 } as const;

const ICONS: Record<MenuItem, ReactNode> = {
  home: (
    <>
      <path d="M5 10v10h5v-6h4v6h5V10l-7-5.5z" {...soft} stroke="none" />
      <path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" />
    </>
  ),
  notices: (
    <>
      <path d="M6 16V11a6 6 0 1112 0v5l2 2H4l2-2z" {...soft} />
      <path d="M10 20a2 2 0 004 0" />
    </>
  ),
  // A speech bubble with three dots.
  messages: (
    <>
      <path d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v8a2.5 2.5 0 01-2.5 2.5H10l-4.5 3.5V17h0A1.5 1.5 0 014 15.5z" {...soft} />
      <circle cx="8.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="10.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  // A month page: the top band filled, two rings, a few days marked.
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="15" rx="2.5" />
      <path d="M4 7.5a2 2 0 012-2h12a2 2 0 012 2V10H4z" {...soft} stroke="none" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
      <circle cx="9" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="17" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  squad: (
    <>
      <circle cx="9" cy="8" r="3" {...soft} />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6z" {...soft} />
      <path d="M16 5a3 3 0 010 6M18 14c2 .6 3 2.8 3 6" />
    </>
  ),
  // A chart: a rising line over a soft area, on two axes. No frame around it.
  datahub: (
    <>
      <path d="M4.5 14l4-4.5 3.5 3 4-6.5 3.5 3.5V20h-15z" {...soft} stroke="none" />
      <path d="M4 4v16h16M4.5 14l4-4.5 3.5 3 4-6.5 3.5 3.5" />
      <circle cx="19.5" cy="9.5" r="1.2" fill="currentColor" />
    </>
  ),
  // A tactics clipboard: a player (O), an opponent (X) and a run between them.
  tactics: (
    <>
      <rect x="4" y="4.5" width="16" height="16.5" rx="2.5" {...soft} />
      <path d="M9 3h6v3H9z" fill="currentColor" />
      <circle cx="8.5" cy="16.5" r="1.6" />
      <path d="M14.5 9.5l3 3M17.5 9.5l-3 3" />
      <path d="M10 15c2-.5 3.5-2 4.5-4" strokeDasharray="1.6 1.8" />
    </>
  ),
  scouting: (
    <>
      <circle cx="11" cy="11" r="6" {...soft} />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  training: <path d="M3 12h3M18 12h3M6 8v8M18 8v8M9 6v12M15 6v12M9 12h6" />,
  // A football: the centre panel filled, seams out to the edge.
  match: (
    <>
      <circle cx="12" cy="12" r="9" {...soft} />
      <path d="M12 8.2l3.4 2.5-1.3 4h-4.2l-1.3-4z" fill="currentColor" />
      <path d="M12 3v5.2M15.4 10.7l5-1.6M14.1 14.7l3.1 4.3M9.9 14.7l-3.1 4.3M8.6 10.7l-5-1.6" />
    </>
  ),
  // A league table: a header row, then rows, with a highlighted row (the own team).
  table: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" {...soft} />
      <path d="M3.5 9h17M3.5 13.5h17M8 4.5v15" />
      <path d="M10 11.2h7.5" strokeWidth="2.6" />
    </>
  ),
  // The board: a building with columns, the club as an association.
  board: (
    <>
      <path d="M3.5 9.5L12 4l8.5 5.5z" {...soft} />
      <path d="M6 12v6M10 12v6M14 12v6M18 12v6M3.5 20.5h17" />
    </>
  ),
  // Ekonomi: a stack of coins.
  finance: (
    <>
      <ellipse cx="12" cy="6.5" rx="6.5" ry="2.5" {...soft} />
      <path d="M5.5 6.5v4c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-4M5.5 10.5v4c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-4M5.5 14.5v3c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-3" />
    </>
  ),
  // A staff card: a badge on a clip with a face and two lines.
  staff: (
    <>
      <rect x="4" y="6" width="16" height="14" rx="2.5" {...soft} />
      <path d="M9.5 3.5h5v4h-5z" fill="currentColor" stroke="none" />
      <circle cx="9.5" cy="12" r="2" />
      <path d="M6.5 17c.5-1.6 1.6-2.4 3-2.4s2.5.8 3 2.4M14.5 11.5h3M14.5 14.5h3" />
    </>
  ),
  playingIdea: (
    <>
      <path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z" {...soft} />
      <path d="M9 18h6M10 21h4" />
    </>
  ),
  season: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" {...soft} />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  // Marknadsföring: a megaphone.
  marketing: (
    <>
      <path d="M4 10v4h3l8 4.5v-13L7 10z" {...soft} />
      <path d="M18 9.5a3.5 3.5 0 010 5M7 14l1.5 5.5h2.5L10 15" />
    </>
  ),
};

/** A menu item's icon, in the current text colour. */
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

/** The icon's lines alone, for an svg of one's own (the top bar's Meddelanden and Notiser). */
export function MenuIconPaths({ item }: { item: MenuItem }) {
  return <>{ICONS[item]}</>;
}
