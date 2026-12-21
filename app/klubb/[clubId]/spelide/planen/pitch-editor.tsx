"use client";

import { useState, useTransition } from "react";
import { Pitch } from "@/components/pitch";
import { ATTRIBUTES, IMPORTANCE_LABELS, type AttributeKey, type Importance } from "@/lib/playing-idea/attributes";
import { DEFAULT_FORMATION, FORMATION_NAMES, isFormation, SLOT_SHORT, TACTICAL_ROLES, type Formation } from "@/lib/playing-idea/formations";
import { slotRoles } from "@/lib/playing-idea/profile";
import { FORMATION_IN, FORMATION_OUT, roleKey, type Answers } from "@/lib/playing-idea/questions";
import { canWriteAnswer, type StaffArea } from "@/lib/playing-idea/staff";
import { saveAnswer } from "../actions";
import { card, segment, segments } from "../ui";

export function PitchEditor({ clubId, answers: initial, area }: { clubId: string; answers: Answers; area: StaffArea | null }) {
  const [answers, setAnswers] = useState(initial);
  const [selected, setSelected] = useState<string>("gk");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const formationIn: Formation = isFormation(answers[FORMATION_IN]) ? answers[FORMATION_IN] : DEFAULT_FORMATION;
  const formationOut: Formation = isFormation(answers[FORMATION_OUT]) ? answers[FORMATION_OUT] : formationIn;
  const slots = slotRoles(answers);
  const current = slots.find((s) => s.slot.key === selected) ?? slots[0];

  function save(key: string, value: string) {
    const previous = answers;
    setAnswers((a) => ({ ...a, [key]: value }));
    setError(null);
    startTransition(async () => {
      const result = await saveAnswer(clubId, key, value);
      if (!result.ok) {
        setAnswers(previous);
        setError(result.message);
      }
    });
  }

  const formationPicker = (key: string, value: Formation, label: string) => (
    <div className="flex flex-col gap-1">
      <span id={`f-${key}`} className="text-sm font-medium">
        {label}
      </span>
      <div role="group" aria-labelledby={`f-${key}`} className={segments}>
        {FORMATION_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={value === name}
            disabled={!canWriteAnswer(area, key)}
            onClick={() => save(key, name)}
            className={segment}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3">
        {formationPicker(FORMATION_IN, formationIn, "Med boll")}
        {formationPicker(FORMATION_OUT, formationOut, "Utan boll")}
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,24rem)_1fr]">
        <Pitch label="Positionerna och deras roller. Välj en position för att byta roll.">
          {slots.map(({ slot, role }) => (
            <button
              key={slot.key}
              type="button"
              onClick={() => setSelected(slot.key)}
              aria-pressed={selected === slot.key}
              aria-label={`${slot.label}: ${role.name}`}
              style={{ left: `${slot.x}%`, top: `${slot.y}%`, transform: "translate(-50%, -50%)" }}
              className="absolute flex w-24 flex-col items-center gap-0.5 focus-visible:outline-2 focus-visible:outline-white"
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-[0.65rem] font-bold ${
                  selected === slot.key ? "bg-scale-high text-foreground" : "bg-surface text-primary-ink"
                }`}
              >
                {SLOT_SHORT[slot.key] ?? slot.key}
              </span>
              <span
                className={`rounded px-1 text-center text-[0.65rem] leading-tight ${
                  selected === slot.key ? "bg-surface font-semibold text-foreground" : "bg-black/50 text-white"
                }`}
              >
                {role.name}
              </span>
            </button>
          ))}
        </Pitch>
        {current && (
          <section className={card} aria-labelledby="slot-title">
            <h2 id="slot-title" className="text-lg font-semibold">
              {current.slot.label}
            </h2>
            <div role="radiogroup" aria-labelledby="slot-title" className="mt-3 flex flex-col gap-2">
              {TACTICAL_ROLES[current.slot.group].map((role) => {
                const chosen = current.role.key === role.key;
                const writable = canWriteAnswer(area, roleKey(current.slot.key));
                return (
                  <button
                    key={role.key}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    disabled={!writable}
                    onClick={() => save(roleKey(current.slot.key), role.key)}
                    className={`flex min-h-11 flex-col items-start rounded-lg border p-3 text-left disabled:cursor-not-allowed ${
                      chosen ? "border-2 border-primary bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]" : "border-border hover:bg-surface-muted"
                    }`}
                  >
                    <span className="font-semibold">{role.name}</span>
                    <span className="text-sm text-muted">{role.description}</span>
                  </button>
                );
              })}
            </div>
            <h3 className="mt-4 text-sm font-semibold">Viktigast för rollen</h3>
            <ul className="mt-1 flex flex-wrap gap-1">
              {(Object.entries(current.role.attributes) as [AttributeKey, Importance][]).map(([key, importance]) => (
                <li
                  key={key}
                  className={`rounded-md px-2 py-1 text-sm ${importance === 3 ? "bg-[color-mix(in_srgb,var(--primary)_15%,var(--surface))] font-semibold" : "bg-surface-muted"}`}
                >
                  {ATTRIBUTES[key].name}
                  <span className="sr-only"> ({IMPORTANCE_LABELS[importance]})</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
