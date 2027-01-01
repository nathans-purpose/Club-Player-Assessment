"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { InfoTip } from "@/components/info-tip";
import { setDynamicHome } from "./actions";

// Dynamiskt Hem under Anpassa Hem (TJ, 2027-01-01): a switch to turn it on
// or off, and with it on, one button per situation: the Hem below is the one
// shown in that situation, and it can be arranged like any other.
export function DynamicControls({
  clubId,
  dynamic,
  situations,
  selected,
  now,
  roll,
}: {
  clubId: string;
  dynamic: boolean;
  situations: { id: string; label: string }[];
  selected: string | null;
  /** The situation today, marked in the list. */
  now: string | null;
  roll: string | null;
}) {
  const router = useRouter();
  const [on, setOn] = useState(dynamic);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = () => {
    const next = !on;
    setOn(next);
    setError(null);
    start(async () => {
      const result = await setDynamicHome(clubId, next);
      if (!result.ok) {
        setOn(!next);
        setError(result.message);
        return;
      }
      router.refresh();
    });
  };

  const href = (id: string) =>
    `/klubb/${clubId}/installningar/hem?${new URLSearchParams({ ...(roll ? { roll } : {}), lage: id })}`;

  return (
    <section
      aria-label="Dynamiskt Hem"
      className="card flex flex-col gap-2 px-4 py-2.5"
      data-testid="dynamic-controls"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          disabled={pending}
          onClick={toggle}
          className="inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold disabled:opacity-60"
          data-testid="dynamic-switch"
        >
          <span
            aria-hidden
            className={`relative h-6 w-10 rounded-full transition-colors ${on ? "bg-primary" : "bg-surface-muted ring-1 ring-border"}`}
          >
            <span
              className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${on ? "left-[1.125rem]" : "left-0.5"}`}
            />
          </span>
          Dynamiskt Hem
        </button>
        <InfoTip label="Om dynamiskt Hem">
          Hem byter två eller tre rutor efter läget, till exempel försäsong,
          dagen före match eller en vecka med två matcher. Välj ett läge nedan
          för att ändra hur Hem ser ut just då.
        </InfoTip>
        {error && (
          <span role="alert" className="text-sm text-danger">
            {error}
          </span>
        )}
      </div>
      {on && situations.length > 0 && (
        <>
          {/* A phone has a list to pick from (no sideways scrolling, TJ); a computer has buttons. */}
          <label className="flex items-center gap-2 text-sm sm:hidden">
            <span className="font-medium">Läge</span>
            <select
              value={selected ?? ""}
              onChange={(e) =>
                router.replace(href(e.target.value), { scroll: false })
              }
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3"
              data-testid="situation-select"
            >
              {situations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.id === now ? " (nu)" : ""}
                </option>
              ))}
            </select>
          </label>
          <nav
            aria-label="Läge"
            className="flex flex-wrap gap-1.5 max-sm:hidden"
          >
            {situations.map((s) => (
              <Link
                key={s.id}
                href={href(s.id)}
                replace
                scroll={false}
                aria-current={s.id === selected ? "page" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium ${
                  s.id === selected
                    ? "bg-primary text-on-primary"
                    : "bg-surface-muted hover:bg-surface"
                }`}
                data-testid={`situation-${s.id}`}
              >
                {s.label}
                {s.id === now && (
                  <span
                    aria-label="(nu)"
                    className={`size-1.5 rounded-full ${s.id === selected ? "bg-on-primary" : "bg-primary"}`}
                  />
                )}
              </Link>
            ))}
          </nav>
        </>
      )}
    </section>
  );
}
