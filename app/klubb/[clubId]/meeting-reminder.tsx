"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { reminderWindow } from "@/lib/board/model";

export type ReminderMeeting = {
  id: string;
  title: string;
  heldOn: string;
  startsAt: string;
  place: string | null;
  remindMinutes: number;
  /** May open the meeting; a role ticked for the reminder only may not. */
  canOpen: boolean;
};

const closedKey = (id: string) => `regia-meeting-reminder-${id}`;

/**
 * Påminnelse före mötet (TJ, 2026-12-25): a box that pops up on every page
 * the chosen time before a board meeting, until two hours after its start.
 * It goes to the roles the board ticked. Whoever writes the minutes starts
 * the meeting from it, others who may read Styrelse open it; anyone can close it,
 * and then it stays closed for that meeting on this device.
 */
export function MeetingReminder({ clubId, meetings, canWrite }: { clubId: string; meetings: ReminderMeeting[]; canWrite: boolean }) {
  const pathname = usePathname();
  const [now, setNow] = useState<number | null>(null);
  const [closed, setClosed] = useState<string[]>([]);

  useEffect(() => {
    const update = () => {
      setClosed(meetings.filter((m) => localStorage.getItem(closedKey(m.id))).map((m) => m.id));
      setNow(Date.now());
    };
    // Checked at once and every 20 seconds, so a page left open pops it up on time.
    const first = setTimeout(update, 0);
    const tick = setInterval(update, 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
    };
  }, [meetings]);

  if (now === null) return null;
  const due = meetings
    .map((m) => ({ m, w: reminderWindow(m.heldOn, m.startsAt, m.remindMinutes) }))
    .find(({ m, w }) => w && !closed.includes(m.id) && now >= w.from.getTime() && now < w.to.getTime());
  // Not on top of the meeting's own writing page.
  if (!due?.w || pathname.includes(`/moten/${due.m.id}/skriv`)) return null;

  const { m, w } = due;
  const left = Math.round((w.start.getTime() - now) / 60_000);
  const when =
    left > 90
      ? `börjar kl. ${m.startsAt.replace(":", ".")}${w.start.toDateString() === new Date(now).toDateString() ? "" : " i morgon"}`
      : left > 0
        ? `börjar om ${left} ${left === 1 ? "minut" : "minuter"}`
        : left === 0
          ? "börjar nu"
          : "har börjat";
  const close = () => {
    localStorage.setItem(closedKey(m.id), "1");
    setClosed((list) => [...list, m.id]);
  };

  return (
    <div
      role="alertdialog"
      aria-labelledby="meeting-reminder-title"
      aria-describedby="meeting-reminder-text"
      className="reminder-in fixed top-20 right-4 z-[60] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-5 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.35)] max-sm:top-auto max-sm:bottom-4"
    >
      <style>{`@keyframes reminder-in { from { opacity: 0; transform: translateY(-12px) scale(.98); } to { opacity: 1; transform: none; } } .reminder-in { animation: reminder-in .35s ease-out; } @media (prefers-reduced-motion: reduce) { .reminder-in { animation: none; } }`}</style>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-tile text-primary-ink">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 003.4 0" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="meeting-reminder-title" className="font-semibold">
            {m.title} {when}
          </h2>
          <p id="meeting-reminder-text" className="mt-0.5 text-sm text-muted">
            {[`Kl. ${m.startsAt.replace(":", ".")}`, m.place].filter(Boolean).join(" · ")}
            {canWrite ? ". Starta mötet när ni är redo, så kan protokollet skrivas direkt." : "."}
          </p>
        </div>
        <button type="button" onClick={close} aria-label="Stäng påminnelsen" className="-mt-1 -mr-1 size-9 shrink-0 rounded-lg text-lg text-muted hover:bg-surface-muted">
          ×
        </button>
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={close}
          className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted"
        >
          Stäng
        </button>
        {(canWrite || m.canOpen) && (
        <Link
          href={canWrite ? `/klubb/${clubId}/styrelse/moten/${m.id}/skriv` : `/klubb/${clubId}/styrelse?mote=${m.id}`}
          onClick={close}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90"
        >
          {canWrite && (
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="currentColor">
              <path d="M8 5.5v13l10.5-6.5z" />
            </svg>
          )}
          {canWrite ? "Starta mötet" : "Öppna mötet"}
        </Link>
        )}
      </div>
    </div>
  );
}
