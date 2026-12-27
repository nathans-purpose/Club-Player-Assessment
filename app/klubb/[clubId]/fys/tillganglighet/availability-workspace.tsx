"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  ABSENCE_LABELS,
  isCurrent,
  type Absence,
} from "@/lib/staff-tabs/absences";
import { AbsencePanel } from "./absence-panel";
import { CenteredSticky } from "./centered-sticky";
import { AvailabilityList, type AvailabilityRow } from "./availability-list";
import { shortDate, todayIso } from "./dates";

// Fys › Tillgänglighet for everyone but the medical staff (TJ, 2026-12-26):
// the squad on the left; a press on a player, or on Ej spelbar or Begränsad,
// opens the absence card for that player on the right.

export function AvailabilityWorkspace({
  clubId,
  readOnly,
  canEditAbsence,
  rows,
  absences,
  info,
}: {
  clubId: string;
  readOnly: boolean;
  canEditAbsence: boolean;
  rows: AvailabilityRow[];
  absences: Absence[];
  info: ReactNode;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const today = todayIso();
  const away = new Map(
    absences
      .filter((a) => isCurrent(a, today))
      .map((a) => [
        a.playerId,
        a.untilOn
          ? `${ABSENCE_LABELS[a.reason]} till ${shortDate(a.untilOn)}`
          : ABSENCE_LABELS[a.reason],
      ]),
  );

  function pick(id: string) {
    setSelected(id);
    // On a phone the card sits under the long list: bring it into view.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() =>
        panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,32rem)_1fr]">
      <AvailabilityList
        clubId={clubId}
        readOnly={readOnly}
        players={rows}
        selectedId={selected}
        onSelect={pick}
        away={away}
        onAway={canEditAbsence || !readOnly ? pick : undefined}
      />
      <CenteredSticky>
        <AbsencePanel
          ref={panel}
          clubId={clubId}
          canEdit={canEditAbsence}
          players={rows.map((r) => ({ id: r.id, name: r.name }))}
          absences={absences}
          selected={selected}
          info={info}
        />
      </CenteredSticky>
    </div>
  );
}
