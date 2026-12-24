"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "./actions";
import { flowHref, type FlowStep } from "./flow";
import { buttonPrimary, buttonSecondary } from "./ui";

/**
 * The bar at the end of a page in the flow. Answers are already saved, so the
 * buttons only move on; on the requirement profile, which is saved in one go,
 * they save it first.
 */
export function FlowFooter({
  clubId,
  steps,
  current,
  onboardingNext,
  onSave,
  note,
}: {
  clubId: string;
  /** The member's own pages (flowSteps). */
  steps: FlowStep[];
  /** The page's step; a page outside `steps` is only read and only closes. */
  current: string;
  onboardingNext: string | null;
  /** Saves what the page holds before leaving (the requirement profile). */
  onSave?: () => Promise<ActionResult>;
  /** Replaces "Allt sparas medan du fyller i." */
  note?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const overview = `/klubb/${clubId}/spelide`;
  const at = steps.findIndex((s) => s.key === current);
  // Outside the member's own pages: only read, unless the page saves something (an admin's requirement profile).
  const readOnly = at < 0 && !onSave && current === "";
  const following = at >= 0 ? steps[at + 1] : undefined;

  function go(href: string) {
    setError(null);
    startTransition(async () => {
      if (onSave) {
        const result = await onSave();
        if (!result.ok) {
          setError(result.message);
          return;
        }
      }
      router.push(href);
      // Answers save without reloading the page, so the next page reads them fresh.
      router.refresh();
    });
  }

  // `short` is what a phone shows; it is always part of the full label, which
  // is the button's name.
  type Action = { label: string; short: string; href: string };
  let primary: Action;
  let secondary: Action | null = null;
  if (following) {
    primary = {
      label: `Spara och fortsätt: ${following.label} →`,
      short: "Spara och fortsätt",
      href: flowHref(clubId, following.key, onboardingNext),
    };
    secondary = onboardingNext
      ? { label: "Spara och gå till spelarna", short: "Gå till spelarna", href: onboardingNext }
      : { label: "Spara och stäng", short: "Stäng", href: overview };
  } else if (readOnly) {
    primary = { label: "Tillbaka till översikten", short: "Tillbaka", href: overview };
  } else if (onboardingNext) {
    primary = { label: "Spara och fortsätt med spelarna →", short: "Spara och fortsätt", href: onboardingNext };
  } else {
    // A part filled in as a stand-in, outside the role's own thread: back to Din del.
    primary = { label: "Spara och stäng", short: "Spara och stäng", href: at < 0 ? `${overview}/din-del` : overview };
  }

  const button = (action: Action, className: string) => (
    <button
      type="button"
      disabled={pending}
      onClick={() => go(action.href)}
      aria-label={action.label}
      className={`${className} flex-1 sm:flex-none`}
    >
      <span className="sm:hidden">{action.short}</span>
      <span className="hidden sm:inline">{action.label}</span>
    </button>
  );

  return (
    // No hard edge: content fades out under the bar as it scrolls (a line looked like a glitch on the phone).
    <div className="sticky bottom-0 z-30 -mx-4 mt-2 bg-surface/95 px-4 py-3 backdrop-blur before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-surface/95 before:to-transparent">
      {error && (
        <p role="alert" className="mb-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="hidden text-sm text-muted sm:block">
          {note ?? (readOnly ? "" : "Allt sparas medan du fyller i.")}
        </p>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {secondary && button(secondary, buttonSecondary)}
          {button(primary, buttonPrimary)}
        </div>
      </div>
    </div>
  );
}
