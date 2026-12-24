"use client";

import { useState, useTransition } from "react";
import { Pitch } from "@/components/pitch";
import { ATTRIBUTES, IMPORTANCE_LABELS, type AttributeKey, type Importance } from "@/lib/playing-idea/attributes";
import { PitchViewToggle } from "@/components/pitch-view-toggle";
import { PITCH_VIEW_HINTS, PITCH_VIEW_LABELS, phasePairs, type PitchView } from "@/lib/tactics/phases";
import { DEFAULT_FORMATION, FORMATIONS, FORMATION_NAMES, isFormation, SLOT_SHORT, TACTICAL_ROLES, type Formation } from "@/lib/playing-idea/formations";
import { slotRoles } from "@/lib/playing-idea/profile";
import { FORMATION_IN, FORMATION_OUT, NOT_CHOSEN, roleKey, type Answers } from "@/lib/playing-idea/questions";
import { saveAnswer } from "../actions";
import { card, segment, segments } from "../ui";

export function PitchEditor({ clubId, answers: initial, canWrite }: { clubId: string; answers: Answers; canWrite: boolean }) {
  const [answers, setAnswers] = useState(initial);
  const [picked, setSelected] = useState<string>("gk");
  const [view, setView] = useState<PitchView>("in");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Nothing is preselected: until a formation with the ball is chosen there is no pitch to fill in.
  const chosenIn = isFormation(answers[FORMATION_IN]) ? answers[FORMATION_IN] : undefined;
  const chosenOut = isFormation(answers[FORMATION_OUT]) ? answers[FORMATION_OUT] : undefined;
  const formationIn: Formation = chosenIn ?? DEFAULT_FORMATION;
  const formationOut: Formation = chosenOut ?? formationIn;
  // Every slot of both formations, each with its role (the requirement profile uses them all).
  const slots = slotRoles(answers);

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

  const formationPicker = (key: string, value: Formation | undefined, label: string, phase: "in" | "out", hint: string) => (
    <div className="flex flex-col gap-1">
      <span id={`f-${key}`} className="text-sm font-medium">
        {label}
        {value === undefined && <span className="font-normal text-muted"> · {hint}</span>}
      </span>
      <div role="group" aria-labelledby={`f-${key}`} className={segments}>
        {FORMATION_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={value === name}
            disabled={!canWrite}
            onClick={() => {
              save(key, name);
              // Choosing a shape shows that shape, on its own.
              if (view !== "both") changeView(phase);
            }}
            className={segment}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );

  const byKey = new Map<string, (typeof slots)[number]>(slots.map((s) => [s.slot.key, s]));
  // A slot that left with a formation change falls back to the keeper.
  const selected = byKey.has(picked) ? picked : "gk";
  const pairs = phasePairs(formationIn, formationOut);
  // Which slots the selection stands for in this view: in Sammanlagt one dot is
  // both the place with the ball and the place without it.
  const pairOf = (key: string) => pairs.find((p) => p.inSlot.key === key || p.outSlot.key === key);
  const shown =
    view === "mix"
      ? [...new Set([pairOf(selected)?.inSlot.key ?? selected, pairOf(selected)?.outSlot.key ?? selected])]
      : [selected];
  const panelSlots = shown.map((key) => byKey.get(key)).filter((s) => s !== undefined);
  const compact = view === "both";

  function changeView(next: PitchView) {
    setView(next);
    // Keep the selection on a dot that is on the pitch in the new view.
    const keys = next === "out" ? FORMATIONS[formationOut].map((s): string => s.key) : FORMATIONS[formationIn].map((s): string => s.key);
    if (next === "both" || keys.includes(selected)) return;
    const pair = pairOf(selected);
    setSelected((next === "out" ? pair?.outSlot.key : pair?.inSlot.key) ?? keys[0]!);
  }

  const dot = (key: string, short: string, roleName: string, x: number, y: number, label: string, small: boolean) => (
    <button
      key={key}
      type="button"
      onClick={() => setSelected(key)}
      aria-pressed={selected === key}
      aria-label={label}
      style={{ left: `${x}%`, top: `${y}%`, transform: "translate(-50%, -50%)" }}
      className={`absolute flex flex-col items-center gap-0.5 transition-[left,top] duration-500 focus-visible:outline-2 focus-visible:outline-white ${small ? "w-14" : "w-24"}`}
    >
      <span
        className={`flex items-center justify-center rounded-full font-bold ${small ? "h-6 min-w-6 px-0.5 text-[0.55rem]" : "h-8 min-w-8 px-1 text-[0.65rem]"} ${
          selected === key ? "bg-scale-high text-foreground" : "bg-surface text-primary-ink"
        }`}
      >
        {short}
      </span>
      <span
        className={`max-w-full truncate rounded px-1 text-center leading-tight ${small ? "text-[0.55rem]" : "text-[0.65rem]"} ${
          selected === key ? "bg-surface font-semibold text-foreground" : "bg-black/50 text-white"
        }`}
      >
        {roleName}
      </span>
    </button>
  );

  const phasePitch = (phase: "in" | "out", small: boolean) => {
    const formation = phase === "in" ? formationIn : formationOut;
    return (
      <Pitch
        label={`${PITCH_VIEW_LABELS[phase]}: positionerna och deras roller. Välj en position för att byta roll.`}
        className="w-full"
      >
        {FORMATIONS[formation].map((slot) => {
          const role = byKey.get(slot.key)?.role;
          const short = SLOT_SHORT[slot.key] ?? slot.key;
          return dot(slot.key, short, role?.name ?? NOT_CHOSEN, slot.x, slot.y, `${slot.label}: ${role?.name ?? NOT_CHOSEN}`, small);
        })}
      </Pitch>
    );
  };

  const mixPitch = (
    <Pitch label="Sammanlagt: varje spelare mitt emellan sin plats med och utan boll. Välj en position för att byta roll." className="w-full">
      {pairs.map(({ inSlot, outSlot, mix }) => {
        const role = byKey.get(inSlot.key)?.role;
        const same = inSlot.key === outSlot.key;
        const short = same ? (SLOT_SHORT[inSlot.key] ?? inSlot.key) : `${SLOT_SHORT[inSlot.key] ?? inSlot.key}/${SLOT_SHORT[outSlot.key] ?? outSlot.key}`;
        const label = same
          ? `${inSlot.label}: ${role?.name ?? NOT_CHOSEN}`
          : `${inSlot.label} med boll, ${outSlot.label.toLowerCase()} utan boll: ${role?.name ?? NOT_CHOSEN}`;
        return dot(inSlot.key, short, role?.name ?? NOT_CHOSEN, mix.x, mix.y, label, false);
      })}
    </Pitch>
  );

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3">
        {formationPicker(FORMATION_IN, chosenIn, "Med boll", "in", NOT_CHOSEN)}
        {formationPicker(FORMATION_OUT, chosenOut, "Utan boll", "out", chosenIn ? `${NOT_CHOSEN}, visas som med boll` : NOT_CHOSEN)}
      </div>
      {!chosenIn ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">
          Välj en formation med boll, så visas planen och du kan välja roller.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <PitchViewToggle value={view} onChange={changeView} />
            <p className="text-sm text-muted">{PITCH_VIEW_HINTS[view]}</p>
          </div>
          <div className={`grid gap-4 ${compact ? "md:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]" : "md:grid-cols-[minmax(0,24rem)_1fr]"}`}>
            {view === "both" ? (
              <div className="grid grid-cols-2 gap-2" data-testid="pitch-both">
                {(["in", "out"] as const).map((phase) => (
                  <div key={phase} className="flex flex-col gap-1">
                    <h2 className="text-center text-sm font-semibold">{PITCH_VIEW_LABELS[phase]}</h2>
                    {phasePitch(phase, true)}
                  </div>
                ))}
              </div>
            ) : view === "mix" ? (
              mixPitch
            ) : (
              phasePitch(view, false)
            )}
            {panelSlots.length > 0 && (
              <section className={card} aria-labelledby="slot-title">
                <h2 id="slot-title" className={compact ? "text-base font-semibold" : "text-lg font-semibold"}>
                  {panelSlots.map((s) => s.slot.label).join(" / ")}
                </h2>
                {panelSlots.map(({ slot, role: current }) => (
                  <div key={slot.key} className="mt-3">
                    {panelSlots.length > 1 && (
                      <h3 className="mb-1 text-sm font-semibold text-muted">
                        {slot.key === panelSlots[0]!.slot.key ? "Med boll" : "Utan boll"}: {slot.label}
                      </h3>
                    )}
                    <div role="radiogroup" aria-label={`Roll för ${slot.label}`} className={compact ? "flex flex-wrap gap-1" : "flex flex-col gap-2"}>
                      {TACTICAL_ROLES[slot.group].map((role) => {
                        const chosen = current?.key === role.key;
                        return (
                          <button
                            key={role.key}
                            type="button"
                            role="radio"
                            aria-checked={chosen}
                            disabled={!canWrite}
                            onClick={() => save(roleKey(slot.key), role.key)}
                            title={compact ? role.description : undefined}
                            className={`flex flex-col items-start rounded-lg border text-left disabled:cursor-not-allowed ${compact ? "min-h-9 px-2 py-1 text-sm" : "min-h-11 p-3"} ${
                              chosen ? "border-2 border-primary bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]" : "border-border hover:bg-surface-muted"
                            }`}
                          >
                            <span className="font-semibold">{role.name}</span>
                            {!compact && <span className="text-sm text-muted">{role.description}</span>}
                          </button>
                        );
                      })}
                    </div>
                    {!compact && current && (
                      <>
                        <h3 className="mt-4 text-sm font-semibold">Viktigast för rollen</h3>
                        <ul className="mt-1 flex flex-wrap gap-1">
                          {(Object.entries(current.attributes) as [AttributeKey, Importance][]).map(([key, importance]) => (
                            <li
                              key={key}
                              className={`rounded-md px-2 py-1 text-sm ${importance === 3 ? "bg-[color-mix(in_srgb,var(--primary)_15%,var(--surface))] font-semibold" : "bg-surface-muted"}`}
                            >
                              {ATTRIBUTES[key].name}
                              <span className="sr-only"> ({IMPORTANCE_LABELS[importance]})</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
