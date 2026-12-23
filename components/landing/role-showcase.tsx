"use client";

import { useState } from "react";
import { DeviceMockup } from "./device-mockup";
import { LANDING_ROLES } from "./roles";
import { Shot } from "./shot";

// The start page's short version: pick a role, see that role's part of the app
// and what it does there. The pictures fade like the slideshow's: the new one
// over the old, so nothing flashes.

export function RoleShowcase() {
  const [index, setIndex] = useState(0);
  const role = LANDING_ROLES[index];
  return (
    <div className="flex flex-col gap-6">
      <div className="-mx-4 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
        <div
          role="tablist"
          aria-label="Välj en roll"
          className="glass glass-tabs inline-flex gap-1 rounded-full p-1"
        >
          {LANDING_ROLES.map((r, i) => (
            <button
              key={r.key}
              type="button"
              role="tab"
              id={`role-tab-${r.key}`}
              aria-selected={i === index}
              aria-controls="role-panel"
              onClick={() => setIndex(i)}
              className={`min-h-11 whitespace-nowrap rounded-full px-4 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
                i === index
                  ? "font-semibold text-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {r.name}
            </button>
          ))}
        </div>
      </div>
      <div
        id="role-panel"
        role="tabpanel"
        aria-labelledby={`role-tab-${role.key}`}
        className="grid items-start gap-6 lg:grid-cols-[7fr_3fr] lg:gap-10"
      >
        <DeviceMockup device="macbook">
          {LANDING_ROLES.map((r, i) => (
            <div
              key={r.key}
              className="showcase-view absolute inset-0"
              data-active={i === index ? "" : undefined}
              aria-hidden={i === index ? undefined : true}
            >
              <Shot
                name={r.shot.name}
                alt={r.shot.alt}
                width={r.shot.width}
                height={r.shot.height}
                sizes="(min-width: 1024px) 45vw, 90vw"
                eager={i === 0}
                className="h-full w-full object-cover object-left-top"
              />
            </div>
          ))}
        </DeviceMockup>
        <ul className="flex flex-col gap-3 lg:pt-6">
          {role.points.map((point) => (
            <li key={point} className="border-l-2 border-primary pl-3">
              {point}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
