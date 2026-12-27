"use client";

import { useState } from "react";
import type { AssessmentList } from "@/lib/assessment/mode";
import {
  ATTRIBUTE_GROUP_LABELS,
  ATTRIBUTE_GROUPS,
  ATTRIBUTE_KEYS,
  ATTRIBUTES,
  MAX_ATTRIBUTES_PER_GROUP,
  POSITION_GROUP_LABELS,
  POSITION_GROUPS,
  type AttributeKey,
} from "@/lib/playing-idea/attributes";
import type { Profile } from "@/lib/playing-idea/profile";
import { saveProfile } from "../../spelide/actions";
import { saveAssessmentList } from "./actions";
import { AttributeTiles, type Selection, type Tile } from "./attribute-tiles";

const OUTFIELD_KEYS = ATTRIBUTE_KEYS.filter((k) => ATTRIBUTES[k].group !== "goalkeeping");

/**
 * Per position: one small tile per position. Saving a tile saves the whole
 * profile, so a profile that was only suggested from Identitet is saved too.
 */
export function PositionTiles({ clubId, initial, canEdit }: { clubId: string; initial: Profile; canEdit: boolean }) {
  const [profile, setProfile] = useState<Profile>(initial);
  const tiles: Tile[] = POSITION_GROUPS.map((g) => ({
    id: g,
    title: POSITION_GROUP_LABELS[g],
    options: g === "GK" ? ATTRIBUTE_KEYS : OUTFIELD_KEYS,
    selected: profile[g],
  }));
  return (
    <AttributeTiles
      tiles={tiles}
      canEdit={canEdit}
      important
      max={MAX_ATTRIBUTES_PER_GROUP + 2}
      onSave={async (id, selection) => {
        const next = { ...profile, [id]: selection } as Profile;
        const result = await saveProfile(clubId, next);
        if (result.ok) setProfile(next);
        return result;
      }}
    />
  );
}

/**
 * Alla punkter (read-only) and Egen lista: one tile per kind of attribute,
 * each attribute in or out, the same for every player.
 */
export function ListTiles({ clubId, initial, canEdit }: { clubId: string; initial: AssessmentList; canEdit: boolean }) {
  const [list, setList] = useState<AssessmentList>(initial);
  const tiles: Tile[] = ATTRIBUTE_GROUPS.map((g) => ({
    id: g,
    title: ATTRIBUTE_GROUP_LABELS[g],
    options: ATTRIBUTE_KEYS.filter((k) => ATTRIBUTES[k].group === g),
    selected: list,
  }));
  const outfield = OUTFIELD_KEYS.filter((k) => list[k]).length;
  const keeper = ATTRIBUTE_KEYS.filter((k) => list[k]).length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted" aria-live="polite">
        {`${outfield} betyg per utespelare, ${keeper} per målvakt`}
      </p>
      <AttributeTiles
        tiles={tiles}
        canEdit={canEdit}
        wide
        onSave={async (id, selection: Selection) => {
          const next: AssessmentList = {};
          for (const k of ATTRIBUTE_KEYS) {
            const inTile = ATTRIBUTES[k].group === id;
            if (inTile ? selection[k] : list[k]) next[k as AttributeKey] = 2;
          }
          const result = await saveAssessmentList(clubId, next);
          if (result.ok) setList(next);
          return result;
        }}
      />
    </div>
  );
}
