"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { PositionGroup } from "@/lib/playing-idea/attributes";
import { saveNeed } from "../actions";

/** How many players the club wants in a position group a coming year; saved when the field is left. */
export function NeedInput({
  clubId,
  year,
  group,
  groupLabel,
  value,
  isSet,
}: {
  clubId: string;
  year: number;
  group: PositionGroup;
  groupLabel: string;
  value: number;
  isSet: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState(String(value));
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();

  function commit() {
    const n = text.trim() === "" ? null : Number.parseInt(text, 10);
    if (n === value && isSet) return;
    if (n !== null && (Number.isNaN(n) || n < 0 || n > 15)) {
      setError(true);
      return;
    }
    start(async () => {
      const result = await saveNeed(clubId, { year, group, wanted: n });
      setError(!result.ok);
      if (result.ok) router.refresh();
    });
  }

  return (
    <input
      aria-label={`${groupLabel} ${year}: antal ni vill ha`}
      aria-invalid={error || undefined}
      inputMode="numeric"
      className={`h-7 w-10 rounded border bg-surface px-1 text-center text-xs font-bold ${error ? "border-danger" : "border-border"} ${pending ? "opacity-60" : ""} ${isSet ? "" : "italic"}`}
      value={text}
      onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 2))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}
