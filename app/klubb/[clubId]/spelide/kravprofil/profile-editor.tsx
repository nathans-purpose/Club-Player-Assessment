"use client";

import { useEffect, useState, useTransition } from "react";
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
import { saveProfile } from "../actions";
import type { FlowStep } from "../flow";
import { FlowFooter } from "../flow-footer";
import { buttonPrimary, buttonSecondary, card, segment, segments } from "../ui";

type Props = {
  clubId: string;
  stored: Profile | null;
  suggestion: Profile;
  reasons: Reasons;
  canEdit: boolean;
  onboardingNext?: string | null;
  /** The member's own pages (flowSteps); left out outside Identitet, which hides the step buttons. */
  steps?: FlowStep[];
};

const LEAVE_WARNING = "Du har ändringar i kravprofilen som inte är sparade. Vill du lämna sidan utan att spara?";

function sameProfile(a: Profile, b: Profile) {
  return POSITION_GROUPS.every((g) => {
    const ka = Object.keys(a[g]);
    return ka.length === Object.keys(b[g]).length && ka.every((k) => a[g][k as AttributeKey] === b[g][k as AttributeKey]);
  });
}

/**
 * The whole profile is edited on the page, with nothing saved per click, and
 * saved in one go: "Spara" here or the flow's buttons at the bottom.
 */
export function ProfileEditor({ clubId, stored, suggestion, reasons, canEdit, steps, onboardingNext }: Props) {
  const saved = stored ?? suggestion;
  const [draft, setDraft] = useState<Profile>(saved);
  const [savedVersion, setSavedVersion] = useState<Profile | null>(stored);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // A profile nobody has saved yet is still only a suggestion.
  const dirty = canEdit && (savedVersion === null || !sameProfile(draft, savedVersion));
  const changed = canEdit && !sameProfile(draft, savedVersion ?? suggestion);

  // Warn before the page is left with changes that are not saved.
  useEffect(() => {
    if (!changed) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank") return;
      if (!window.confirm(LEAVE_WARNING)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [changed]);

  async function save() {
    const result = await saveProfile(clubId, draft);
    if (result.ok) setSavedVersion(draft);
    return result;
  }

  function saveHere() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await save();
      if (result.ok) setNotice("Kravprofilen är sparad.");
      else setError(result.message);
    });
  }

  function set(group: PositionGroup, attribute: AttributeKey, importance: Importance | null) {
    setNotice(null);
    setDraft((d) => {
      const entries = { ...d[group] };
      if (importance === null) delete entries[attribute];
      else entries[attribute] = importance;
      return { ...d, [group]: entries };
    });
  }

  /** One attribute for every outfield position at once. */
  function setShared(attribute: AttributeKey, importance: Importance | null) {
    setNotice(null);
    setDraft((d) => {
      const next = { ...d };
      for (const group of OUTFIELD_GROUPS) {
        const entries = { ...d[group] };
        if (importance === null) delete entries[attribute];
        else entries[attribute] = importance;
        next[group] = entries;
      }
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {changed
            ? "Ändringar som inte är sparade ännu."
            : savedVersion
              ? notice ?? "Sparad kravprofil. Ändras identiteten uppdateras den inte av sig själv."
              : "Förslag från identiteten, inte sparat ännu."}
        </p>
        {canEdit && (
          <>
            <button type="button" disabled={pending || !dirty} onClick={saveHere} className={buttonPrimary}>
              {savedVersion || changed ? "Spara ändringar" : "Spara förslaget"}
            </button>
            {!sameProfile(draft, suggestion) && (
              <button type="button" disabled={pending} onClick={() => setDraft(suggestion)} className={buttonSecondary}>
                Bygg om från identiteten
              </button>
            )}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      <SharedCard draft={draft} canEdit={canEdit} pending={pending} onSet={setShared} />
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {POSITION_GROUPS.map((group) => (
          <GroupCard
            key={group}
            group={group}
            entries={draft[group]}
            reasons={reasons[group]}
            canEdit={canEdit}
            pending={pending}
            onSet={(attribute, importance) => set(group, attribute, importance)}
          />
        ))}
      </ul>
      {steps && (
        <FlowFooter
          clubId={clubId}
          steps={steps}
          current={canEdit ? "kravprofil" : ""}
          onboardingNext={onboardingNext ?? null}
          onSave={dirty ? save : undefined}
          note={changed ? "Ändringarna sparas när du trycker Spara eller går vidare." : savedVersion ? "Kravprofilen är sparad." : "Förslaget sparas när du går vidare."}
        />
      )}
    </div>
  );
}

const OUTFIELD_GROUPS = POSITION_GROUPS.filter((g) => g !== "GK");
const MAX_PER_GROUP = MAX_ATTRIBUTES_PER_GROUP + 2;

/** Attributes every outfield position has, with one importance (else null). */
function sharedEntries(profile: Profile): Partial<Record<AttributeKey, Importance | "mixed">> {
  const result: Partial<Record<AttributeKey, Importance | "mixed">> = {};
  for (const key of ATTRIBUTE_KEYS) {
    const values = OUTFIELD_GROUPS.map((g) => profile[g][key]);
    if (values.every(Boolean)) result[key] = values.every((v) => v === values[0]) ? values[0]! : "mixed";
  }
  return result;
}

/**
 * Gemensamt för alla utespelare: an attribute added here goes to every
 * outfield position, so players can be compared across positions on it
 * (TJ 2026-12-27: chosen while making the profile, not fixed).
 */
function SharedCard({
  draft,
  canEdit,
  pending,
  onSet,
}: {
  draft: Profile;
  canEdit: boolean;
  pending: boolean;
  onSet: (attribute: AttributeKey, importance: Importance | null) => void;
}) {
  const entries = sharedEntries(draft);
  const keys = (Object.keys(entries) as AttributeKey[]).sort((a, b) => ATTRIBUTES[a].name.localeCompare(ATTRIBUTES[b].name, "sv"));
  const full = OUTFIELD_GROUPS.some((g) => Object.keys(draft[g]).length >= MAX_PER_GROUP);
  const free = ATTRIBUTE_KEYS.filter((k) => !entries[k] && ATTRIBUTES[k].group !== "goalkeeping");
  if (!canEdit && keys.length === 0) return null;
  return (
    <section className={card} aria-labelledby="shared-heading">
      <h2 id="shared-heading" className="flex items-baseline justify-between gap-2 font-semibold">
        Gemensamt för alla utespelare
        <span className="text-sm font-normal text-muted">{keys.length} bedömningar</span>
      </h2>
      {keys.length > 0 && (
        <ul className="mt-2 grid gap-x-6 divide-y divide-border md:grid-cols-2 md:divide-y-0">
          {keys.map((key) => (
            <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span id={`shared-${key}`}>{ATTRIBUTES[key].name}</span>
              {canEdit ? (
                <div role="group" aria-labelledby={`shared-${key}`} className={segments}>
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
                <span className="text-sm font-semibold">{entries[key] === 3 ? "Viktigt" : entries[key] === 2 ? "Bra" : "Olika"}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <label className="mt-2 flex flex-col gap-1 text-sm md:max-w-sm">
          <span className="font-medium">Lägg till för alla utespelare</span>
          <select
            value=""
            disabled={pending || full}
            onChange={(e) => e.target.value && onSet(e.target.value as AttributeKey, 2)}
            className="min-h-11 rounded-lg border border-border bg-surface px-2"
          >
            <option value="">{full ? `Någon position har redan ${MAX_PER_GROUP}` : "Välj …"}</option>
            {ATTRIBUTE_GROUPS.filter((g) => g !== "goalkeeping").map((g) => (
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
    </section>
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
  // Alphabetical by name (Swedish order), so a row stays put when its importance changes.
  const keys = (Object.keys(entries) as AttributeKey[]).sort((a, b) => ATTRIBUTES[a].name.localeCompare(ATTRIBUTES[b].name, "sv"));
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
      {canEdit && keys.length < MAX_PER_GROUP && (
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
