"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

// The dotted lines between the levels of the wide organisation chart, drawn
// after the boxes have found their places. A group's line leaves from under
// its leader (or its name); a group that hangs under one person leaves from
// that person, in the club colour, so the person can stay in their own row
// with the rest of their group (TJ, 2026-12-25). Members without anything
// under them sit beside the line, never on it.
//
// Anchors:  data-org-anchor="g-<group id> m-<member id> …" (space separated)
// Targets:  data-org-child="<anchor key>" data-org-kind="group" | "person" | "member"

type Line = { d: string; person: boolean };

export function OrgLines({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    const draw = () => {
      const base = root.getBoundingClientRect();
      const anchors = new Map<string, DOMRect>();
      root.querySelectorAll<HTMLElement>("[data-org-anchor]").forEach((el) => {
        const r = el.getBoundingClientRect();
        for (const key of (el.dataset.orgAnchor ?? "").split(/\s+/)) if (key) anchors.set(key, r);
      });
      const next: Line[] = [];
      root.querySelectorAll<HTMLElement>("[data-org-child]").forEach((el) => {
        const from = anchors.get(el.dataset.orgChild ?? "");
        if (!from || from.width === 0) return;
        const to = el.getBoundingClientRect();
        const person = el.dataset.orgKind === "person";
        const member = el.dataset.orgKind === "member";
        const ax = Math.round(from.left + from.width / 2 - base.left);
        const ay = Math.round(from.bottom - base.top);
        const tx = Math.round(to.left + to.width / 2 - base.left);
        const ty = Math.round(to.top - base.top);
        // Person lines turn a little higher, so they never run along a group's line.
        // Members hang from a line just above their row.
        const mid = Math.max(ay + 6, ty - (person ? 26 : member ? 10 : 12));
        next.push({ d: `M${ax} ${ay} V${mid} H${tx} V${ty}`, person });
      });
      setLines(next);
      setSize({ w: base.width, h: base.height });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className="relative">
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0" width={size.w} height={size.h}>
        {lines.map((l, i) => (
          <path
            key={i}
            d={l.d}
            fill="none"
            strokeWidth={2}
            strokeDasharray="2 4"
            strokeLinecap="round"
            stroke={l.person ? "var(--primary)" : "color-mix(in srgb, var(--muted) 70%, transparent)"}
          />
        ))}
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}
