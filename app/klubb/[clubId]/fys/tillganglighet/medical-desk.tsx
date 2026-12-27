"use client";

import { useState } from "react";
import { CenteredSticky } from "./centered-sticky";
import { AvailabilityList, type AvailabilityRow } from "./availability-list";
import { HealthPanel, type HealthPlayer } from "./health-panel";

/** The medical role's view: the squad on the left, the picked player's injuries on the right. */
export function MedicalDesk({
  clubId,
  rows,
  health,
}: {
  clubId: string;
  rows: AvailabilityRow[];
  health: HealthPlayer[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    () => rows.find((r) => r.status !== "available")?.id ?? rows[0]?.id ?? null,
  );
  const player = health.find((p) => p.id === selectedId) ?? null;
  // Remount the list when the server's statuses change (after saving an injury).
  const listKey = rows.map((r) => `${r.status}${r.expectedBack ?? ""}`).join();
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <AvailabilityList
        key={listKey}
        clubId={clubId}
        readOnly={false}
        players={rows}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
      <CenteredSticky>
        {player ? (
          <HealthPanel key={player.id} clubId={clubId} player={player} />
        ) : (
          <p className="text-muted">Välj en spelare.</p>
        )}
      </CenteredSticky>
    </div>
  );
}
