"use client";

import { useState, useTransition } from "react";
import type { AssessmentList } from "@/lib/assessment/mode";
import {
  ATTRIBUTE_GROUP_LABELS,
  ATTRIBUTE_GROUPS,
  ATTRIBUTE_KEYS,
  ATTRIBUTES,
  type AttributeKey,
  type Importance,
} from "@/lib/playing-idea/attributes";
import { buttonPrimary, buttonSecondary, card, segment, segments } from "../../spelide/ui";
import { saveAssessmentList } from "./actions";

const same = (a: AssessmentList, b: AssessmentList) =>
  ATTRIBUTE_KEYS.every((k) => a[k] === b[k]);

/**
 * Alla punkter (read-only, canEdit false and every attribute) or Egen lista:
 * every player is assessed on the same attributes, goalkeeping ones only for
 * goalkeepers. The list is edited on the page and saved in one go.
 */
export function ListEditor({ clubId, initial, canEdit }: { clubId: string; initial: AssessmentList; canEdit: boolean }) {
  const [draft, setDraft] = useState<AssessmentList>(initial);
  const [saved, setSaved] = useState<AssessmentList>(initial);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = !same(draft, saved);
  const count = Object.keys(draft).length;
  const outfield = (Object.keys(draft) as AttributeKey[]).filter((k) => ATTRIBUTES[k].group !== "goalkeeping").length;

  function set(key: AttributeKey, importance: Importance | null) {
    setMessage(null);
    setDraft((d) => {
      const next = { ...d };
      if (importance === null) delete next[key];
      else next[key] = importance;
      return next;
    });
  }

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await saveAssessmentList(clubId, draft);
      if (result.ok) {
        setSaved(draft);
        setMessage({ error: false, text: "Listan är sparad." });
      } else setMessage({ error: true, text: result.message });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {`${outfield} betyg per utespelare, ${count} per målvakt`}
          {canEdit && dirty ? " · Ändringar som inte är sparade ännu." : ""}
        </p>
        {canEdit && (
          <>
            <button type="button" disabled={pending || !dirty || count === 0} onClick={save} className={buttonPrimary}>
              Spara ändringar
            </button>
            <button
              type="button"
              disabled={pending || count === ATTRIBUTE_KEYS.length}
              onClick={() => setDraft(Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, draft[k] ?? 2])) as AssessmentList)}
              className={buttonSecondary}
            >
              Välj alla
            </button>
          </>
        )}
      </div>
      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={message.error ? "rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm" : "text-sm"}
        >
          {message.text}
        </p>
      )}
      <ul className="grid items-stretch gap-3 md:grid-cols-2">
        {ATTRIBUTE_GROUPS.map((group) => {
          const keys = ATTRIBUTE_KEYS.filter((k) => ATTRIBUTES[k].group === group);
          const headingId = `list-${group}`;
          return (
            <li key={group} className={card} aria-labelledby={headingId}>
              <h2 id={headingId} className="flex items-baseline justify-between gap-2 font-semibold">
                {ATTRIBUTE_GROUP_LABELS[group]}
                <span className="text-sm font-normal text-muted">
                  {keys.filter((k) => draft[k]).length} av {keys.length}
                </span>
              </h2>
              <ul className="mt-2 flex flex-col divide-y divide-border">
                {keys.map((key) => (
                  <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span id={`list-${key}`} className={draft[key] ? "" : "text-muted"}>
                      {ATTRIBUTES[key].name}
                    </span>
                    {canEdit ? (
                      <div role="group" aria-labelledby={`list-${key}`} className={segments}>
                        <button type="button" aria-pressed={draft[key] === 3} disabled={pending} onClick={() => set(key, 3)} className={segment}>
                          Viktigt
                        </button>
                        <button type="button" aria-pressed={draft[key] === 2} disabled={pending} onClick={() => set(key, 2)} className={segment}>
                          Bra
                        </button>
                        <button type="button" aria-pressed={!draft[key]} disabled={pending} onClick={() => set(key, null)} className={segment}>
                          Nej
                        </button>
                      </div>
                    ) : (
                      <span className="text-sm font-semibold">{draft[key] === 3 ? "Viktigt" : draft[key] ? "Med" : "Nej"}</span>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
