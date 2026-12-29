"use client";

import { useState } from "react";
import { endVisit } from "@/app/admin/actions";

/**
 * Shown on every page while someone from Regia is inside the club to help
 * (TJ, 2026-12-29). Leaving asks, optionally, what was done; the club's admins
 * see it under Inställningar and the superadmin in the change log.
 */
export function SupportBanner({ clubId, clubName, until }: { clubId: string; clubName: string; until: string }) {
  const [leaving, setLeaving] = useState(false);
  const time = new Intl.DateTimeFormat("sv-SE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" }).format(
    new Date(until),
  );
  return (
    <div
      role="status"
      data-testid="support-banner"
      className="mx-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-primary px-4 py-2.5 text-sm text-on-primary shadow-sm lg:mx-6"
    >
      <p className="min-w-0 flex-1">
        <b className="font-semibold">Du är inne i {clubName} som Regia</b>
        <span className="opacity-80"> · föreningens admins ser besöket · till kl. {time}</span>
      </p>
      {leaving ? (
        <form action={endVisit} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input type="hidden" name="club" value={clubId} />
          <label className="sr-only" htmlFor="support-note">
            Vad gjorde du?
          </label>
          <input
            id="support-note"
            name="note"
            maxLength={500}
            placeholder="Vad gjorde du? (valfritt)"
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/30 bg-white/15 px-3 text-on-primary placeholder:text-on-primary/70 sm:w-72"
          />
          <button type="submit" className="min-h-10 rounded-lg bg-white/20 px-3 font-semibold hover:bg-white/30">
            Lämna
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setLeaving(true)}
          className="min-h-10 rounded-lg border border-white/30 bg-white/15 px-3 font-medium hover:bg-white/25"
        >
          Lämna föreningen
        </button>
      )}
    </div>
  );
}
