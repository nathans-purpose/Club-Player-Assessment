"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { placeSlots } from "@/lib/home/custom";
import type { HomeSlot } from "@/lib/home/summary";
import { resetHomeLayout, saveHomeLayout } from "./actions";

export type EditorStatus = { kind: "idle" | "saved" | "error"; text?: string };

/**
 * A member's own Hem while they arrange it: every change is saved at once,
 * the same on a computer and a phone.
 */
export function useHomeLayout(clubId: string, area: string, initial: HomeSlot[], standard: HomeSlot[]) {
  const [slots, setSlots] = useState<HomeSlot[]>(initial);
  const [status, setStatus] = useState<EditorStatus>({ kind: "idle" });
  const [pending, startTransition] = useTransition();

  function commit(next: HomeSlot[], why?: string, saved = "Sparat. Hem ser ut så här nu.") {
    if (!placeSlots(next)) {
      setStatus({ kind: "error", text: why ?? "Det får inte plats. Ta bort en ruta eller gör en mindre först." });
      return false;
    }
    setSlots(next);
    setStatus({ kind: "idle" });
    startTransition(async () => {
      const result = await saveHomeLayout(clubId, area, next);
      setStatus(result.ok ? { kind: "saved", text: saved } : { kind: "error", text: result.message });
    });
    return true;
  }

  function reset() {
    setSlots(standard);
    setStatus({ kind: "idle" });
    startTransition(async () => {
      const result = await resetHomeLayout(clubId, area);
      setStatus(result.ok ? { kind: "saved", text: "Hem är som rollens Hem igen." } : { kind: "error", text: result.message });
    });
  }

  return { slots, status, setStatus, pending, commit, reset };
}

const PHONE = "(max-width: 639.98px)";

/** True on a phone-wide window, false wider, null before the browser has said (the server's first drawing). */
export function useIsPhone(): boolean | null {
  return useSyncExternalStore(
    (change) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener("change", change);
      return () => query.removeEventListener("change", change);
    },
    () => window.matchMedia(PHONE).matches,
    () => null,
  );
}
