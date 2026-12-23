"use client";

import { useState } from "react";
import { DeviceMockup } from "./device-mockup";
import { LANDING_ROLES } from "./roles";
import { Shot } from "./shot";

// The start page: pick a role and see that role's part of the app. The pictures fade like the slideshow's: the new one
// over the old, so nothing flashes.

export function RoleShowcase() {
  const [index, setIndex] = useState(0);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-center py-1">
        <div
          role="tablist"
          aria-label="Välj en roll"
          className="glass glass-tabs grid grid-cols-3 gap-1 rounded-3xl p-1 sm:inline-flex sm:rounded-full"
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
              className={`min-h-11 whitespace-nowrap rounded-full px-2 text-sm sm:px-4 focus-visible:outline-2 focus-visible:outline-primary-ink ${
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
        aria-labelledby={`role-tab-${LANDING_ROLES[index].key}`}
        className="mx-auto w-full max-w-4xl"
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
                sizes="(min-width: 1024px) 56rem, 100vw"
                eager={i === 0}
                className="h-full w-full object-cover object-left-top"
              />
            </div>
          ))}
        </DeviceMockup>
      </div>
    </div>
  );
}
