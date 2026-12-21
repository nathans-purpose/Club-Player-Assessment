"use client";

import { useState, useTransition } from "react";
import {
  ATTRIBUTE_GROUP_LABELS,
  ATTRIBUTE_GROUPS,
  ATTRIBUTE_KEYS,
  ATTRIBUTES,
  MAX_ATTRIBUTES_PER_GROUP,
  POSITION_GROUP_LABELS,
  POSITION_GROUPS,
  type AttributeKey,
  type Importance,
  type PositionGroup,
} from "@/lib/playing-idea/attributes";
import type { Profile, Reasons } from "@/lib/playing-idea/profile";
import { rebuildProfile, setProfileEntry } from "../actions";
import { buttonPrimary, buttonSecondary, card, segment, segments } from "../ui";

type Props = {
  clubId: string;
  stored: Profile | null;
  suggestion: Profile;
  reasons: Reasons;
  canEdit: boolean;
};

export function ProfileEditor({ clubId, stored, suggestion, reasons, canEdit }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const profile = stored ?? suggestion;

  function run(action: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.message);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {stored ? (
          <p className="text-sm text-muted">Sparad kravprofil. Ändras spelidén uppdateras den inte av sig själv.</p>
        ) : (
          <p className="text-sm text-muted">Förslag från spelidén, inte sparat ännu.</p>
        )}
        {canEdit && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => rebuildProfile(clubId))}
            className={stored ? buttonSecondary : buttonPrimary}
          >
            {stored ? "Bygg om från spelidén" : "Spara förslaget"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {POSITION_GROUPS.map((group) => (
          <GroupCard
            key={group}
            group={group}
            entries={profile[group]}
            reasons={reasons[group]}
            canEdit={canEdit}
            pending={pending}
            onSet={(attribute, importance) => run(() => setProfileEntry(clubId, group, attribute, importance))}
          />
        ))}
      </ul>
    </div>
  );
}

function GroupCard({
  group,
  entries,
  reasons,
  canEdit,
  pending,
  onSet,
}: {
  group: PositionGroup;
  entries: Partial<Record<AttributeKey, Importance>>;
  reasons: string[];
  canEdit: boolean;
  pending: boolean;
  onSet: (attribute: AttributeKey, importance: Importance | null) => void;
}) {
  const keys = (Object.keys(entries) as AttributeKey[]).sort((a, b) => (entries[b] ?? 0) - (entries[a] ?? 0));
  const free = ATTRIBUTE_KEYS.filter((k) => !entries[k]);
  const headingId = `group-${group}`;
  return (
    <li className={card} aria-labelledby={headingId}>
      <h2 id={headingId} className="flex items-baseline justify-between gap-2 font-semibold">
        {POSITION_GROUP_LABELS[group]}
        <span className="text-sm font-normal text-muted">{keys.length} bedömningar</span>
      </h2>
      <ul className="mt-2 flex flex-col divide-y divide-border">
        {keys.map((key) => (
          <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span id={`${group}-${key}`}>{ATTRIBUTES[key].name}</span>
            {canEdit ? (
              <div role="group" aria-labelledby={`${group}-${key}`} className={segments}>
                <button type="button" aria-pressed={entries[key] === 3} disabled={pending} onClick={() => onSet(key, 3)} className={segment}>
                  Viktigt
                </button>
                <button type="button" aria-pressed={entries[key] === 2} disabled={pending} onClick={() => onSet(key, 2)} className={segment}>
                  Bra
                </button>
                <button type="button" aria-pressed={false} disabled={pending} onClick={() => onSet(key, null)} className={segment}>
                  Ta bort
                </button>
              </div>
            ) : (
              <span className="text-sm font-semibold">{entries[key] === 3 ? "Viktigt" : "Bra"}</span>
            )}
          </li>
        ))}
      </ul>
      {canEdit && keys.length < MAX_ATTRIBUTES_PER_GROUP + 2 && (
        <label className="mt-2 flex flex-col gap-1 text-sm">
          <span className="font-medium">Lägg till egenskap</span>
          <select
            value=""
            disabled={pending}
            onChange={(e) => e.target.value && onSet(e.target.value as AttributeKey, 2)}
            className="min-h-11 rounded-lg border border-border bg-surface px-2"
          >
            <option value="">Välj …</option>
            {ATTRIBUTE_GROUPS.map((g) => (
              <optgroup key={g} label={ATTRIBUTE_GROUP_LABELS[g]}>
                {free
                  .filter((k) => ATTRIBUTES[k].group === g)
                  .map((k) => (
                    <option key={k} value={k}>
                      {ATTRIBUTES[k].name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      {reasons.length > 0 && <p className="mt-2 text-xs text-muted">Varför: {reasons.join(", ")}</p>}
    </li>
  );
}
