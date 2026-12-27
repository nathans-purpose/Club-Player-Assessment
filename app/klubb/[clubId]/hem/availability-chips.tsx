"use client";

import Link from "next/link";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
} from "motion/react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  ABSENCE_LABELS,
  ABSENCE_REASONS,
  type AbsenceReason,
  type PlayerAvailability,
} from "@/lib/staff-tabs/absences";
import { AVAILABILITY_DOT, type Availability } from "@/lib/staff-tabs/fitness";
import { saveQuickAvailability } from "../fys/actions";

// Tillgänglighet on Hem (TJ, 2026-12-27): every name is a button. A press
// opens the name in place into a small card (no arrow) with Spelbar, Osäker
// and Borta; "Lägg till anledning" makes it bigger, with the reason, the last
// day and a short note. Nothing to press to save: a change is saved a few
// seconds later, or at once when the card closes (a press outside, Esc, or
// another name). What a person may change follows their rights: the medical
// status is the medical staff's and the admins', an absence (holiday, studies
// …) the coaches', the sporting director's and the admins'.

const LABEL: Record<Availability, string> = {
  available: "Spelbar",
  limited: "Osäker",
  unavailable: "Borta",
};
const TINT: Record<Availability, string> = {
  available: "bg-scale-high/15",
  limited: "bg-scale-mid/25",
  unavailable: "bg-scale-low/20",
};
const PRESSED: Record<Availability, string> = {
  available: "aria-pressed:bg-scale-high aria-pressed:border-scale-high",
  limited: "aria-pressed:bg-scale-mid aria-pressed:border-scale-mid",
  unavailable: "aria-pressed:bg-scale-low aria-pressed:border-scale-low",
};
const SAVE_AFTER_MS = 2500;
const spring = { type: "spring" as const, duration: 0.36, bounce: 0 };

// "Skada" (TJ, 2026-12-27): a plain mark that the player is injured, no
// details. It is the status Ej spelbar, so everyone else sees a red name
// without a reason, as when the medical staff set it; the cause stays with them.
type Reason = AbsenceReason | "injury";
const REASON_LABEL: Record<Reason, string> = {
  injury: "Skada",
  ...ABSENCE_LABELS,
};

type Draft = {
  status: Availability;
  reason: Reason | null;
  untilOn: string;
  note: string;
  more: boolean;
};

export function AvailabilityChips({
  clubId,
  base,
  players,
  notes,
  canMedical,
  canAbsence,
  detail,
  coming,
}: {
  clubId: string;
  base: string;
  players: PlayerAvailability[];
  /** Notes on today's absences, by absence id (only for those who may record absences). */
  notes: Record<string, string>;
  canMedical: boolean;
  canAbsence: boolean;
  /** What a closed name says after it ("Semester till 3 jan"), worked out on the server. */
  detail: Record<string, string | null>;
  coming: Record<string, string | null>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const editable = canMedical || canAbsence;
  const open = players.find((p) => p.id === openId) ?? null;

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      <LayoutGroup>
        <motion.ul
          layout
          className="flex flex-wrap gap-1.5"
          aria-label="Alla spelare"
        >
          {players.map((p) =>
            p.id === openId && open ? (
              <Editor
                key={p.id}
                clubId={clubId}
                base={base}
                player={open}
                note={open.absence ? (notes[open.absence.id] ?? "") : ""}
                canMedical={canMedical}
                canAbsence={canAbsence}
                onClose={() => setOpenId(null)}
              />
            ) : (
              <motion.li
                layout
                key={p.id}
                className={`max-w-full rounded-full ${TINT[p.status]}`}
                data-status={p.status}
              >
                <Chip
                  player={p}
                  detail={detail[p.id] ?? null}
                  coming={coming[p.id] ?? null}
                  onOpen={editable ? () => setOpenId(p.id) : undefined}
                />
              </motion.li>
            ),
          )}
        </motion.ul>
      </LayoutGroup>
    </MotionConfig>
  );
}

function Chip({
  player: p,
  detail,
  coming,
  onOpen,
}: {
  player: PlayerAvailability;
  detail: string | null;
  coming: string | null;
  onOpen?: () => void;
}) {
  const inner = (
    <>
      <span
        className={`size-2 shrink-0 rounded-full ${AVAILABILITY_DOT[p.status]}`}
        aria-hidden="true"
      />
      <span className="min-w-0 truncate font-medium">{p.name}</span>
      <span className="sr-only">, {LABEL[p.status].toLowerCase()}</span>
      {detail && (
        <span className="shrink-0 text-xs text-muted">· {detail}</span>
      )}
      {coming && (
        <span className="shrink-0 text-xs text-muted">· {coming}</span>
      )}
    </>
  );
  const cls =
    "flex min-h-7 max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm";
  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={false}
      className={`peek w-auto ${cls} text-left hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary-ink`}
    >
      {inner}
    </button>
  ) : (
    <span className={cls}>{inner}</span>
  );
}

function Editor({
  clubId,
  base,
  player: p,
  note,
  canMedical,
  canAbsence,
  onClose,
}: {
  clubId: string;
  base: string;
  player: PlayerAvailability;
  note: string;
  canMedical: boolean;
  canAbsence: boolean;
  onClose: () => void;
}) {
  const start: Draft = {
    status: p.status,
    reason:
      p.absence?.reason ?? (p.medical === "unavailable" ? "injury" : null),
    untilOn: p.absence?.untilOn ?? "",
    note,
    more: p.status === "unavailable",
  };
  // The medical staff's Borta or Osäker is theirs to change; a coach's Osäker is the coaches'.
  const locked = !canMedical && p.medical !== "available" && !p.setByCoach;
  const [draft, setDraft] = useState<Draft>(start);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const panel = useRef<HTMLLIElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(draft);
  const saved = useRef(JSON.stringify(payloadFor(start)));

  function payloadFor(d: Draft) {
    const away = d.status === "unavailable";
    const injury = away && d.reason === "injury";
    // Borta with Semester, Plugg … is an absence; with Skada (or no reason, for
    // the medical staff) it is the status Ej spelbar.
    const asAbsence =
      canAbsence && away && d.reason !== null && d.reason !== "injury";
    const mayStatus = canMedical || !locked;
    let medical: Availability = p.medical;
    if (injury && mayStatus) medical = "unavailable";
    else if (asAbsence) {
      if (canMedical)
        medical = p.medical === "unavailable" ? "available" : p.medical;
      else if (!locked) medical = "available";
    } else if (canMedical) medical = d.status;
    else if (!locked && !away) medical = d.status;
    return {
      playerId: p.id,
      medical: medical !== p.medical ? medical : undefined,
      absence: asAbsence
        ? {
            id: p.absence?.id ?? null,
            reason: d.reason as AbsenceReason,
            untilOn: d.untilOn || null,
            note: d.note.trim() || null,
          }
        : canAbsence && p.absence
          ? null
          : undefined,
      endAbsenceId: p.absence?.id ?? null,
    };
  }

  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const d = latest.current;
    // A coach who chose Borta but no reason yet: nothing to save.
    if (d.status === "unavailable" && !canMedical && d.reason === null) return;
    const payload = payloadFor(d);
    const key = JSON.stringify(payload);
    if (key === saved.current) return;
    saved.current = key;
    setState("saving");
    setError(null);
    startTransition(async () => {
      const result = await saveQuickAvailability(clubId, payload);
      if (result.ok) setState("saved");
      else {
        setState("error");
        setError(result.message);
        saved.current = "";
      }
    });
    // payloadFor reads only props that stay the same while the card is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, canMedical, locked]);

  function change(next: Partial<Draft>) {
    const d = { ...latest.current, ...next };
    latest.current = d;
    setDraft(d);
    setState("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_AFTER_MS);
  }

  const close = useCallback(() => {
    save();
    onClose();
  }, [save, onClose]);

  // A press outside or Esc closes the card, and closing saves.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [close]);

  // Leaving the page saves too.
  useEffect(() => () => save(), [save]);

  const options: Availability[] = ["available", "limited", "unavailable"];
  const shown: Availability = draft.status;
  // The medical staff alone mark only Skada; those who record absences get every reason.
  const reasons: Reason[] = canAbsence
    ? ["injury", ...ABSENCE_REASONS]
    : ["injury"];
  const away = shown === "unavailable";

  return (
    <motion.li
      ref={panel}
      layout
      className={`basis-full overflow-hidden rounded-2xl border border-border bg-surface p-2.5 shadow-sm ${TINT[shown]}`}
      style={{ borderRadius: 16 }}
      aria-label={`Ändra ${p.name}`}
      role="group"
      data-testid="availability-editor"
    >
      <motion.div layout="position" className="flex items-center gap-2">
        <span
          className={`size-2.5 shrink-0 rounded-full ${AVAILABILITY_DOT[shown]}`}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
        <span
          className="shrink-0 text-xs text-muted"
          role="status"
          aria-live="polite"
        >
          {state === "saving" ? "Sparar …" : state === "saved" ? "Sparat" : ""}
        </span>
      </motion.div>
      <motion.div
        layout="position"
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.08 }}
        className="mt-2 flex flex-col gap-2"
      >
        <div
          role="group"
          aria-label={`${p.name}: tillgänglighet`}
          className={`grid gap-1 ${options.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
        >
          {options.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={shown === o}
              disabled={locked}
              onClick={() =>
                change({
                  status: o,
                  reason: o === "unavailable" ? draft.reason : null,
                  // Without the medical role, Borta needs a reason: show them at once.
                  more: o === "unavailable",
                })
              }
              className={`peek min-h-9 rounded-lg border border-border bg-surface px-2 text-sm aria-pressed:font-semibold disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary-ink ${PRESSED[o]}`}
            >
              {LABEL[o]}
            </button>
          ))}
        </div>
        {locked && (
          <p className="text-xs text-muted">Satt av medicinskt ansvarig.</p>
        )}
        {away && !locked && !draft.more && (
          <button
            type="button"
            onClick={() => change({ more: true })}
            className="self-start rounded-lg px-1 py-1 text-sm font-medium text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
          >
            Lägg till anledning
          </button>
        )}
        <AnimatePresence initial={false}>
          {away && !locked && draft.more && (
            <motion.div
              key="more"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="flex flex-col gap-2 rounded-xl bg-surface/80 p-2">
                <div
                  role="group"
                  aria-label="Anledning"
                  className="flex flex-wrap gap-1"
                >
                  {reasons.map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={draft.reason === r}
                      onClick={() =>
                        change({ reason: draft.reason === r ? null : r })
                      }
                      className="peek w-auto min-h-8 rounded-full border border-border bg-surface px-3 text-sm aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-on-primary focus-visible:outline-2 focus-visible:outline-primary-ink"
                    >
                      {REASON_LABEL[r]}
                    </button>
                  ))}
                </div>
                {draft.reason === "injury" ? (
                  canMedical && (
                    <Link
                      href={`${base}/fys/tillganglighet`}
                      className="self-start rounded-lg px-1 py-1 text-sm font-medium text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
                    >
                      Fyll i skadan
                    </Link>
                  )
                ) : (
                  <>
                    <label className="flex items-center gap-2 text-sm">
                      <span className="shrink-0 text-muted">Till och med</span>
                      <input
                        type="date"
                        value={draft.untilOn}
                        min={new Date().toLocaleDateString("sv-SE")}
                        onChange={(e) => change({ untilOn: e.target.value })}
                        className="min-h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 text-sm"
                      />
                    </label>
                    <input
                      type="text"
                      value={draft.note}
                      maxLength={140}
                      onChange={(e) => change({ note: e.target.value })}
                      placeholder="Kort text, inte om skador eller sjukdom"
                      aria-label="Kort text. Syns bara för tränare, sportchef och admin. Skriv inte om skador eller sjukdom."
                      className="min-h-9 rounded-lg border border-border bg-surface px-2 text-sm"
                    />
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </motion.div>
    </motion.li>
  );
}
