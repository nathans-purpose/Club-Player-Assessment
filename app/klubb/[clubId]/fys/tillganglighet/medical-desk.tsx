"use client";

import { useState } from "react";
import {
  ABSENCE_LABELS,
  isCurrent,
  type Absence,
} from "@/lib/staff-tabs/absences";
import { AbsencePanel } from "./absence-panel";
import { AvailabilityList, type AvailabilityRow } from "./availability-list";
import { CenteredSticky } from "./centered-sticky";
import { shortDate, todayIso } from "./dates";
import { HealthPanel, type HealthPlayer } from "./health-panel";

/**
 * The medical role's view: the squad on the left, the picked player's
 * injuries on the right. Absences (holiday, studies …) show in the list too,
 * the same ones as on Hem and Trupp (TJ, 2026-12-27), and, for those who may
 * record them, the picked player's absences sit under the injuries.
 */
export function MedicalDesk({
  clubId,
  rows,
  health,
  absences,
  canEditAbsence,
}: {
  clubId: string;
  rows: AvailabilityRow[];
  health: HealthPlayer[];
  absences: Absence[];
  canEditAbsence: boolean;
}) {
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
  const [selectedId, setSelectedId] = useState<string | null>(
    () =>
      rows.find((r) => r.status !== "available" || away.has(r.id))?.id ??
      rows[0]?.id ??
      null,
  );
  const player = health.find((p) => p.id === selectedId) ?? null;
  // Remount the list when the server's statuses change (after saving an injury).
  const listKey = rows.map((r) => `${r.status}${r.expectedBack ?? ""}`).join();
  const own = absences.filter((a) => a.playerId === selectedId);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <AvailabilityList
        key={listKey}
        clubId={clubId}
        readOnly={false}
        players={rows}
        selectedId={selectedId}
        onSelect={setSelectedId}
        away={away}
      />
      <CenteredSticky>
        {player ? (
          <div className="flex flex-col gap-4">
            <HealthPanel key={player.id} clubId={clubId} player={player} />
            {(canEditAbsence || own.length > 0) && (
              <AbsencePanel
                key={`absence-${player.id}`}
                clubId={clubId}
                canEdit={canEditAbsence}
                players={rows.map((r) => ({ id: r.id, name: r.name }))}
                absences={absences}
                selected={player.id}
              />
            )}
          </div>
        ) : (
          <p className="text-muted">Välj en spelare.</p>
        )}
      </CenteredSticky>
    </div>
  );
}
