"use client";

import { POSITION_GROUP_LABELS, POSITION_GROUPS, type PositionGroup } from "@/lib/playing-idea/attributes";
import { FEET, FOOT_LABELS, type Foot } from "@/lib/staff-tabs/scouting";
import { input } from "../spelide/ui";

export type ScoutedFields = { fullName: string; birthYear: string; currentClub: string; group: PositionGroup | ""; foot: Foot | "" };

/** Name, birth year, club, position and foot: all a scouted player needs. */
export function ScoutedFieldsEditor({ value, onChange }: { value: ScoutedFields; onChange: (patch: Partial<ScoutedFields>) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Namn
        <input className={input} required maxLength={100} value={value.fullName} onChange={(e) => onChange({ fullName: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Födelseår
        <input
          className={input}
          inputMode="numeric"
          placeholder="ÅÅÅÅ"
          value={value.birthYear}
          onChange={(e) => onChange({ birthYear: e.target.value.replace(/\D/g, "").slice(0, 4) })}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Nuvarande klubb
        <input className={input} maxLength={100} value={value.currentClub} onChange={(e) => onChange({ currentClub: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Position
        <select className={input} required value={value.group} onChange={(e) => onChange({ group: e.target.value as PositionGroup })}>
          <option value="">Välj position</option>
          {POSITION_GROUPS.map((g) => (
            <option key={g} value={g}>
              {POSITION_GROUP_LABELS[g]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Fot
        <select className={input} value={value.foot} onChange={(e) => onChange({ foot: e.target.value as Foot | "" })}>
          <option value="">Vet inte</option>
          {FEET.map((f) => (
            <option key={f} value={f}>
              {FOOT_LABELS[f]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export const yearOrNull = (s: string) => (/^\d{4}$/.test(s) ? Number(s) : null);
