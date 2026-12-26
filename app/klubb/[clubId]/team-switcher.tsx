"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { switchTeam } from "./team-actions";

export type SwitcherTeam = { id: string; name: string; viewOnly: boolean };
export type SwitcherClub = { id: string; name: string };

export type TeamSwitcherCopy = {
  button: string;
  teams: string;
  clubs: string;
  viewOnly: string;
  current: string;
  manageTeams: string;
  newClub: string;
  noOtherTeams: string;
};

/** Two arrows pointing opposite ways, one above the other: "switch". */
export function SwitchIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8h15M15 4l4 4-4 4" />
      <path d="M20 16H5M9 12l-4 4 4 4" />
    </svg>
  );
}

/**
 * The club's name (or its logo) in the top bar is the switch button (TJ,
 * 2026-12-26): it opens a panel with two tabs, Lag (the club's teams this
 * member may open, in the club's order) and Förening (the member's clubs).
 * The team itself is not shown in the bar; the panel marks it.
 */
export function TeamSwitcher({
  clubId,
  teamId,
  teams,
  clubs,
  isAdmin,
  canCreateClub = false,
  label,
  homeHref,
  align = "right",
  copy,
}: {
  clubId: string;
  teamId: string | null;
  teams: SwitcherTeam[];
  clubs: SwitcherClub[];
  isAdmin: boolean;
  /** Clubs come in by invitation for now (lib/platform). */
  canCreateClub?: boolean;
  /** What the button shows: the club's name, or its logo. */
  label: ReactNode;
  /** Where the name leads when there is nothing to switch to. */
  homeHref: string;
  /** Which edge of the button the panel lines up with. */
  align?: "left" | "right";
  copy: TeamSwitcherCopy;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"teams" | "clubs">("teams");
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const pathname = usePathname();

  // Close after following a link or switching.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  // With one team and one club there is nothing to switch to; admins still
  // get the button so they find where to add teams.
  const nameClass =
    "inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl px-2.5 text-[15px] font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink aria-expanded:bg-surface-muted";
  if (teams.length < 2 && clubs.length < 2 && !isAdmin) {
    return (
      <Link href={homeHref} className={nameClass}>
        {label}
      </Link>
    );
  }

  const row =
    "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm hover:bg-surface-muted aria-[current=true]:bg-primary/10 aria-[current=true]:font-semibold focus-visible:outline-2 focus-visible:outline-primary-ink";
  const tabClass =
    "min-h-10 flex-1 rounded-lg px-3 text-sm font-medium text-muted aria-selected:bg-surface aria-selected:text-foreground aria-selected:shadow-sm focus-visible:outline-2 focus-visible:outline-primary-ink";

  return (
    <div ref={wrap} className="relative min-w-0">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="true"
        title={copy.button}
        onClick={() => setOpen((o) => !o)}
        data-testid="team-switcher"
        className={`group ${nameClass} max-w-full`}
      >
        {label}
        <span className="sr-only">, {copy.button}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0 text-muted transition-transform group-aria-expanded:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className={`absolute top-full z-50 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-surface p-1.5 shadow-xl ${align === "right" ? "right-0" : "left-0"}`}
      >
        <div role="tablist" aria-label={copy.button} className="glass glass-tabs mb-1.5 flex gap-1 rounded-full p-1">
          <button type="button" role="tab" aria-selected={tab === "teams"} onClick={() => setTab("teams")} className={tabClass}>
            {copy.teams}
          </button>
          <button type="button" role="tab" aria-selected={tab === "clubs"} onClick={() => setTab("clubs")} className={tabClass}>
            {copy.clubs}
          </button>
        </div>
        {tab === "teams" ? (
          <div role="tabpanel" aria-label={copy.teams}>
            <ul className="flex flex-col gap-0.5" data-testid="team-list">
              {teams.map((team) => (
                <li key={team.id}>
                  <form action={switchTeam.bind(null, clubId, team.id, pathname)}>
                    <button type="submit" aria-current={team.id === teamId ? "true" : undefined} className={row}>
                      <span className="truncate">{team.name}</span>
                      {team.viewOnly ? (
                        <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-normal text-muted">{copy.viewOnly}</span>
                      ) : team.id === teamId ? (
                        <span className="sr-only">{copy.current}</span>
                      ) : null}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
            {teams.length < 2 && <p className="px-3 py-2 text-xs text-muted">{copy.noOtherTeams}</p>}
            {isAdmin && (
              <Link href={`/klubb/${clubId}/installningar/lag`} className={`${row} mt-1 border-t border-border font-medium text-primary-ink`}>
                {copy.manageTeams} ›
              </Link>
            )}
          </div>
        ) : (
          <div role="tabpanel" aria-label={copy.clubs}>
            <ul className="flex flex-col gap-0.5" data-testid="club-list">
              {clubs.map((club) => (
                <li key={club.id}>
                  <Link href={`/klubb/${club.id}/hem`} aria-current={club.id === clubId ? "true" : undefined} className={row}>
                    <span className="truncate">{club.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {canCreateClub && (
              <Link href="/kom-igang/klubb" className={`${row} mt-1 border-t border-border font-medium text-primary-ink`}>
                {copy.newClub} ›
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
