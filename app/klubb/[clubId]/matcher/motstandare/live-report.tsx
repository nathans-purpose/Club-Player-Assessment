"use client";

// The scout's screen in the stand. Built to be used with a thumb and a quick
// glance: a match clock, big ready-made buttons and no long texts. Every tap
// is stamped with the match minute.
//
// Everything is kept on the phone first (localStorage) and sent when there is
// coverage, so a poor signal at the pitch loses nothing. The clock counts from
// wall-clock time, so it keeps going with the screen locked.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  adjustClock,
  clockLabel,
  clockSeconds,
  eventText,
  HALF_LABELS,
  KEY_PLAYER_TAG,
  isFormation,
  matchMinute,
  minuteLabel,
  NEW_CLOCK,
  PHASE_CATEGORIES,
  PHASE_LABELS,
  PHASE_OPTIONS,
  phaseCategory,
  phaseTag,
  pauseClock,
  resumeClock,
  seenShirts,
  sortEvents,
  startFromMinute,
  startNextHalf,
  type Clock,
  type PhaseCategory,
  type ReportHead,
  type ScoutButton,
  type ScoutEvent,
} from "@/lib/opponent-scouting/model";
import type { UpcomingMatch } from "@/lib/opponent-scouting/data";
import { summarize } from "@/lib/opponent-scouting/summary";
import { syncOpponentReport } from "./actions";
import { PhaseBars } from "./phase-bars";

type Stored = {
  head: ReportHead;
  events: ScoutEvent[];
  clock: Clock;
  setupDone: boolean;
  /** Changes not yet sent: event id → the revision it was changed in. */
  pending: Record<string, number>;
  deleted: string[];
  headRev: number;
  rev: number;
};

type SyncState = { kind: "sent" } | { kind: "waiting" } | { kind: "offline" } | { kind: "error"; message: string };

const storageKey = (id: string) => `cpa:opponent-report:${id}`;

function readStored(id: string): Stored | null {
  try {
    const raw = window.localStorage.getItem(storageKey(id));
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

function newId(): string {
  return crypto.randomUUID();
}

const big =
  "min-h-13 rounded-xl border border-border bg-surface px-2 text-[15px] font-semibold leading-tight active:scale-[0.98] active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
const tabButton =
  "min-h-12 flex-1 border-b-4 border-transparent px-1 text-sm font-semibold aria-selected:border-primary aria-selected:text-primary-ink focus-visible:outline-2 focus-visible:outline-primary-ink";

type Tab = "phase" | "team" | "player" | "event" | "overview";
const TABS: { id: Tab; label: string }[] = [
  { id: "phase", label: "Läge" },
  { id: "team", label: "Laget" },
  { id: "player", label: "Spelare" },
  { id: "event", label: "Byte/mål" },
  { id: "overview", label: "Översikt" },
];

export function LiveReport({
  clubId,
  reportId,
  initial,
  teamButtons,
  playerButtons,
  upcoming,
  today,
}: {
  clubId: string;
  /** Null for a new report: the phone makes the id. */
  reportId: string | null;
  initial: { head: ReportHead; events: ScoutEvent[] } | null;
  teamButtons: ScoutButton[];
  playerButtons: ScoutButton[];
  upcoming: UpcomingMatch[];
  today: string;
}) {
  const router = useRouter();
  const base = `/klubb/${clubId}/matcher/motstandare`;
  const [state, setState] = useState<Stored>(() => ({
    head: initial?.head ?? {
      id: reportId ?? newId(),
      opponent: "",
      against: null,
      playedOn: today,
      matchId: null,
      halfMinutes: 45,
      status: "live",
      formation: null,
      summary: null,
    },
    events: initial?.events ?? [],
    clock: NEW_CLOCK,
    setupDone: initial !== null,
    pending: {},
    deleted: [],
    headRev: 0,
    rev: 0,
  }));
  const [loaded, setLoaded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [sync, setSync] = useState<SyncState>({ kind: "sent" });
  const [tab, setTab] = useState<Tab>("team");
  const [showNote, setShowNote] = useState(false);
  const stateRef = useRef(state);
  const inFlight = useRef(false);
  const again = useRef(false);
  // Bumped when a send finished while new taps came in, so they go right after.
  const [round, setRound] = useState(0);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Pick up what the phone already has (a reload, or taps that were never sent).
  useEffect(() => {
    const id = state.head.id;
    const local = reportId ? readStored(id) : null;
    if (local) {
      const localIds = new Set(local.events.map((e) => e.id));
      const gone = new Set(local.deleted);
      const fromServer = (initial?.events ?? []).filter((e) => !localIds.has(e.id) && !gone.has(e.id));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the phone's storage once, after hydration
      setState({
        ...local,
        head: local.headRev > 0 || !initial ? local.head : initial.head,
        events: [...local.events, ...fromServer],
      });
    } else if (reportId && !initial) {
      setMissing(true);
    }
    setLoaded(true);
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep everything on the phone.
  useEffect(() => {
    if (!loaded || !state.setupDone) return;
    const nothingPending = Object.keys(state.pending).length === 0 && state.deleted.length === 0 && state.headRev === 0;
    try {
      // A finished report that has reached the server is not kept on the phone.
      if (state.head.status === "done" && nothingPending) window.localStorage.removeItem(storageKey(state.head.id));
      else window.localStorage.setItem(storageKey(state.head.id), JSON.stringify(state));
    } catch {
      // Storage full or blocked: sending still works.
    }
  }, [state, loaded]);

  /** Sends what is waiting. True when everything sent so far has arrived. */
  const flush = useCallback(async (): Promise<boolean> => {
    const s = stateRef.current;
    if (!s.setupDone) return false;
    const pendingIds = Object.keys(s.pending);
    if (pendingIds.length === 0 && s.deleted.length === 0 && s.headRev === 0) {
      setSync({ kind: "sent" });
      return true;
    }
    if (inFlight.current) {
      again.current = true;
      return false;
    }
    inFlight.current = true;
    const sentRev = s.rev;
    const sentDeleted = [...s.deleted];
    const events = s.events.filter((e) => pendingIds.includes(e.id));
    try {
      const result = await syncOpponentReport(clubId, { head: s.head, events, deleted: sentDeleted });
      if (result.ok) {
        setState((prev) => ({
          ...prev,
          pending: Object.fromEntries(Object.entries(prev.pending).filter(([, rev]) => rev > sentRev)),
          deleted: prev.deleted.filter((id) => !sentDeleted.includes(id)),
          headRev: prev.headRev > sentRev ? prev.headRev : 0,
        }));
        setSync({ kind: "sent" });
        return true;
      }
      setSync(result.retry ? { kind: "waiting" } : { kind: "error", message: result.message });
      return false;
    } catch {
      // No coverage: the request never reached the server.
      setSync({ kind: "offline" });
      return false;
    } finally {
      inFlight.current = false;
      if (again.current) {
        again.current = false;
        setRound((r) => r + 1);
      }
    }
  }, [clubId]);

  // Send soon after each change, and keep trying while something is waiting.
  const pendingCount = Object.keys(state.pending).length + state.deleted.length + (state.headRev > 0 ? 1 : 0);
  useEffect(() => {
    if (!loaded || pendingCount === 0) return;
    const soon = window.setTimeout(() => void flush(), 400);
    const retry = window.setInterval(() => void flush(), 10_000);
    const online = () => void flush();
    window.addEventListener("online", online);
    return () => {
      window.clearTimeout(soon);
      window.clearInterval(retry);
      window.removeEventListener("online", online);
    };
  }, [loaded, pendingCount, state.rev, round, flush]);

  // The clock ticks while running.
  useEffect(() => {
    if (!state.clock.running) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [state.clock.running]);

  // Keep the screen on during the match, where the phone allows it.
  useEffect(() => {
    if (!state.clock.running || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const request = () =>
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          if (cancelled) void l.release();
          else lock = l;
        })
        .catch(() => {});
    void request();
    const visible = () => document.visibilityState === "visible" && void request();
    document.addEventListener("visibilitychange", visible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", visible);
      void lock?.release();
    };
  }, [state.clock.running]);

  const update = (fn: (s: Stored) => Stored) => setState((prev) => fn({ ...prev, rev: prev.rev + 1 }));

  const setClock = (fn: (c: Clock, t: number) => Clock) => {
    const t = Date.now();
    setNow(t);
    setState((prev) => ({ ...prev, clock: fn(prev.clock, t) }));
  };

  /** Arrived late: start the clock at a typed minute, and say so in the report. */
  const startLate = (minute: number) => {
    const t = Date.now();
    const c = startFromMinute(t, minute, stateRef.current.head.halfMinutes);
    const id = newId();
    setNow(t);
    update((s) => ({
      ...s,
      clock: c,
      events: [
        ...s.events,
        {
          id,
          half: c.half,
          second: c.offset,
          kind: "note",
          tag: null,
          label: null,
          shirt: null,
          shirtIn: null,
          note: `Rapporten startade vid ${minute}'. Det som hände innan sågs inte.`,
        },
      ],
      pending: { ...s.pending, [id]: s.rev },
    }));
  };

  const stamp = () => {
    const c = stateRef.current.clock;
    const half = Math.max(1, c.half);
    return { half, second: Math.min(7200, c.half === 0 ? 0 : clockSeconds(c, Date.now())) };
  };

  const add = (e: Omit<ScoutEvent, "id" | "half" | "second">): string => {
    const id = newId();
    const at = stamp();
    navigator.vibrate?.(25);
    update((s) => ({ ...s, events: [...s.events, { id, ...at, ...e }], pending: { ...s.pending, [id]: s.rev } }));
    return id;
  };

  const change = (id: string, patch: Partial<ScoutEvent>) =>
    update((s) => ({
      ...s,
      events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      pending: { ...s.pending, [id]: s.rev },
    }));

  const remove = (id: string) =>
    update((s) => {
      const pending = { ...s.pending };
      delete pending[id];
      // Also sent when the tap never reached the server: removing nothing is harmless.
      return { ...s, events: s.events.filter((e) => e.id !== id), pending, deleted: [...s.deleted, id] };
    });

  if (!loaded) return null;

  if (missing) {
    return (
      <div className="flex flex-col gap-3">
        <p>Rapporten finns inte, eller så har du inte rätt att se den.</p>
        <Link href={base} className="font-semibold text-primary-ink underline">
          Till motståndarrapporterna
        </Link>
      </div>
    );
  }

  if (!state.setupDone) {
    return (
      <Setup
        head={state.head}
        upcoming={upcoming}
        onStart={(head) => {
          update((s) => ({ ...s, head, setupDone: true, headRev: s.rev }));
          window.history.replaceState(null, "", `${base}/${head.id}/live`);
        }}
      />
    );
  }

  const { head, clock, events } = state;
  const seconds = clockSeconds(clock, now);
  const sorted = sortEvents(events);
  const last = events[events.length - 1] ?? null;
  const shirts = seenShirts(events);
  const score = events.reduce(
    (acc, e) => (e.kind === "goal_for" ? { ...acc, for: acc.for + 1 } : e.kind === "goal_against" ? { ...acc, against: acc.against + 1 } : acc),
    { for: 0, against: 0 },
  );

  const finish = async () => {
    const t = Date.now();
    setState((prev) => ({
      ...prev,
      clock: pauseClock(prev.clock, t),
      head: { ...prev.head, status: "done" },
      headRev: prev.rev + 1,
      rev: prev.rev + 1,
    }));
    // Let the state settle, then send and open the report if it went through.
    await new Promise((r) => window.setTimeout(r, 50));
    if (await flush()) router.push(`${base}/${head.id}`);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background text-foreground">
      {/* Who is playing, and whether everything has been sent. */}
      <header className="flex items-center gap-2 border-b border-border bg-surface px-3 py-1.5">
        <Link href={base} aria-label="Tillbaka till motståndarrapporterna" className="flex min-h-11 min-w-11 items-center justify-center text-xl">
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {head.opponent}
            {head.against && <span className="font-normal text-muted"> mot {head.against}</span>}
          </p>
        </div>
        <SyncChip sync={sync} count={pendingCount} />
      </header>

      {/* The clock. */}
      <section aria-label="Matchklocka" className="flex items-center gap-3 border-b border-border bg-surface px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            {HALF_LABELS[clock.half]}
            {clock.half > 0 && !clock.running && " · pausad"}
            <span className="ml-2 normal-case tabular-nums text-foreground">
              {score.for}–{score.against}
            </span>
          </p>
          <p className="font-mono text-4xl font-bold tabular-nums" aria-live="off" data-testid="clock">
            {clock.half === 0 ? "00:00" : clockLabel(clock.half, seconds, head.halfMinutes)}
          </p>
        </div>
        {clock.half > 0 && (
          <div className="flex flex-col gap-1">
            <button type="button" className="min-h-8 rounded-md border border-border px-2 text-xs" onClick={() => setClock((c, t) => adjustClock(c, t, 60))}>
              +1 min
            </button>
            <button type="button" className="min-h-8 rounded-md border border-border px-2 text-xs" onClick={() => setClock((c, t) => adjustClock(c, t, -60))}>
              −1 min
            </button>
          </div>
        )}
        <ClockButtons clock={clock} onClock={setClock} onFinish={finish} />
      </section>

      <div role="tablist" aria-label="Vad vill du notera?" className="flex border-b border-border bg-surface">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tabButton} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3" role="tabpanel">
        {clock.half === 0 && <LateStart halfMinutes={head.halfMinutes} onStart={startLate} />}
        {tab === "team" && (
          <ButtonGrid
            buttons={teamButtons}
            onPress={(b) => add({ kind: "team", tag: b.tag, label: b.label, shirt: null, shirtIn: null, note: null })}
          />
        )}
        {tab === "player" && (
          <PlayerPanel
            shirts={shirts}
            buttons={playerButtons}
            events={events}
            onPress={(shirt, b) => add({ kind: "player", tag: b.tag, label: b.label, shirt, shirtIn: null, note: null })}
            onNote={(shirt, note) => add({ kind: "note", tag: null, label: null, shirt, shirtIn: null, note })}
          />
        )}
        {tab === "event" && (
          <EventPanel
            opponent={head.opponent}
            against={head.against}
            shirts={shirts}
            onGoal={(kind) => add({ kind, tag: null, label: null, shirt: null, shirtIn: null, note: null })}
            onScorer={(id, shirt) => change(id, { shirt })}
            onSub={(off, on) => add({ kind: "sub", tag: null, label: null, shirt: off, shirtIn: on, note: null })}
          />
        )}
        {tab === "phase" && (
          <PhasePanel
            current={currentPhases(events, head.halfMinutes)}
            onSet={(category, value, label) =>
              add({ kind: "phase", tag: phaseTag(category, value), label, shirt: null, shirtIn: null, note: null })
            }
          />
        )}
        {tab === "overview" && (
          <OverviewPanel
            head={head}
            events={sorted}
            nowMinute={clock.half === 0 ? 0 : matchMinute(clock.half, seconds, head.halfMinutes)}
            onRemove={remove}
          />
        )}
      </div>

      {/* The last tap, with undo, and the whole list. */}
      <footer className="flex items-center gap-2 border-t border-border bg-surface px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <p className="min-w-0 flex-1 truncate text-sm" role="status" aria-live="polite">
          {last ? (
            <>
              <span className="font-semibold tabular-nums">{minuteLabel(last.half, last.second, head.halfMinutes)}</span> {eventText(last, head)}
            </>
          ) : (
            <span className="text-muted">Inget noterat än</span>
          )}
        </p>
        {last && (
          <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold" onClick={() => remove(last.id)}>
            Ångra
          </button>
        )}
        <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold" onClick={() => setShowNote(true)}>
          ✎ Text
        </button>
      </footer>

      {showNote && (
        <div role="dialog" aria-modal="true" aria-label="Skriv en kort text" className="fixed inset-0 z-50 flex flex-col bg-background">
          <div className="flex items-center justify-between border-b border-border bg-surface px-3 py-2">
            <p className="font-semibold">Kort text</p>
            <button type="button" className="min-h-11 rounded-lg border border-border px-3 font-semibold" onClick={() => setShowNote(false)}>
              Stäng
            </button>
          </div>
          <div className="px-3 py-3">
            <NotePanel
              onNote={(note) => {
                add({ kind: "note", tag: null, label: null, shirt: null, shirtIn: null, note });
                setShowNote(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SyncChip({ sync, count }: { sync: SyncState; count: number }) {
  if (count === 0 && sync.kind === "sent") {
    return (
      <span className="shrink-0 rounded-full bg-surface-muted px-2 py-1 text-xs font-semibold text-primary-ink" data-testid="sync">
        ✓ Skickat
      </span>
    );
  }
  const text =
    sync.kind === "offline"
      ? `Ingen täckning · ${count} i telefonen`
      : sync.kind === "error"
        ? sync.message
        : `Skickar ${count} …`;
  return (
    <span
      className={`max-w-48 shrink-0 truncate rounded-full px-2 py-1 text-xs font-semibold ${sync.kind === "error" ? "bg-surface-muted text-danger" : "bg-surface-muted text-muted"}`}
      title={text}
      data-testid="sync"
    >
      {text}
    </span>
  );
}

/** Before kick-off: a reminder, and a way in for a scout who arrives late. */
function LateStart({ halfMinutes, onStart }: { halfMinutes: number; onStart: (minute: number) => void }) {
  const [minute, setMinute] = useState("");
  const n = Number(minute);
  const valid = minute !== "" && Number.isInteger(n) && n >= 1 && n < 2 * halfMinutes + 30;
  return (
    <div className="mb-3 flex flex-col gap-2 rounded-lg bg-surface-muted px-3 py-2 text-sm">
      <p>Starta klockan vid avspark, så får varje tryck rätt minut.</p>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onStart(n);
        }}
      >
        <label htmlFor="late-minute" className="font-semibold">
          Kom du sent? Starta från minut
        </label>
        <input
          id="late-minute"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={3}
          value={minute}
          onChange={(e) => setMinute(e.target.value.replace(/\D/g, ""))}
          placeholder="t.ex. 15"
          className="min-h-11 w-20 rounded-lg border border-border bg-surface px-2 text-center font-semibold"
        />
        <button type="submit" disabled={!valid} className="min-h-11 rounded-lg border border-border bg-surface px-3 font-semibold disabled:opacity-50">
          Starta från {valid ? `${n}'` : "…"}
        </button>
      </form>
    </div>
  );
}

function ClockButtons({
  clock,
  onClock,
  onFinish,
}: {
  clock: Clock;
  onClock: (fn: (c: Clock, t: number) => Clock) => void;
  onFinish: () => void;
}) {
  const primary =
    "min-h-13 min-w-28 rounded-xl bg-primary px-3 font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
  const secondary = "min-h-10 rounded-lg border border-border px-3 text-sm font-semibold";
  if (clock.half === 0) {
    return (
      <button type="button" className={primary} onClick={() => onClock((c, t) => startNextHalf(c, t))}>
        Starta
      </button>
    );
  }
  if (clock.running) {
    return (
      <button type="button" className={primary} onClick={() => onClock((c, t) => pauseClock(c, t))}>
        {clock.half === 1 ? "Halvtid" : clock.half === 2 ? "Slutsignal" : "Paus"}
      </button>
    );
  }
  return (
    <div className="flex flex-col items-stretch gap-1">
      {clock.half < 4 && (
        <button type="button" className={primary} onClick={() => onClock((c, t) => startNextHalf(c, t))}>
          {clock.half === 1 ? "Starta 2:a" : clock.half === 2 ? "Förlängning" : "Starta nästa"}
        </button>
      )}
      <div className="flex gap-1">
        <button type="button" className={`${secondary} flex-1`} onClick={() => onClock((c, t) => resumeClock(c, t))}>
          Fortsätt
        </button>
        {clock.half >= 2 && (
          <button type="button" className={`${secondary} flex-1`} onClick={onFinish}>
            Klar
          </button>
        )}
      </div>
    </div>
  );
}

function ButtonGrid({ buttons, onPress }: { buttons: ScoutButton[]; onPress: (b: ScoutButton) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {buttons.map((b) => (
        <button
          key={b.tag}
          type="button"
          className={`${big} ${b.tag === KEY_PLAYER_TAG ? "border-primary text-primary-ink" : ""} ${b.group === "own" ? "border-dashed" : ""}`}
          onClick={() => onPress(b)}
        >
          {b.tag === KEY_PLAYER_TAG && "★ "}
          {b.label}
        </button>
      ))}
    </div>
  );
}

/** Shirt numbers: the ones already noted first, then 1–30, then any other. */
function NumberPad({
  shirts,
  onPick,
  label,
  skip,
}: {
  shirts: number[];
  onPick: (n: number | null) => void;
  label: string;
  skip?: string;
}) {
  const [other, setOther] = useState("");
  const numbers = Array.from({ length: 30 }, (_, i) => i + 1);
  const pad =
    "min-h-12 rounded-lg border border-border bg-surface text-lg font-semibold tabular-nums active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p className="font-semibold">{label}</p>
      {shirts.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Nummer du redan noterat">
          {shirts.slice(0, 8).map((n) => (
            <button key={n} type="button" className={`${pad} min-w-12 border-primary px-2 text-primary-ink`} onClick={() => onPick(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-6 gap-1.5">
        {numbers.map((n) => (
          <button key={n} type="button" className={pad} onClick={() => onPick(n)} aria-label={`Nummer ${n}`}>
            {n}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(other);
          if (Number.isInteger(n) && n >= 0 && n <= 99 && other !== "") {
            onPick(n);
            setOther("");
          }
        }}
      >
        <input
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={2}
          value={other}
          onChange={(e) => setOther(e.target.value.replace(/\D/g, ""))}
          aria-label="Annat nummer"
          placeholder="Annat nr"
          className="min-h-12 w-28 rounded-lg border border-border bg-surface px-3"
        />
        <button type="submit" className="min-h-12 rounded-lg border border-border px-3 font-semibold">
          OK
        </button>
        {skip && (
          <button type="button" className="ml-auto min-h-12 rounded-lg px-3 text-sm font-semibold underline" onClick={() => onPick(null)}>
            {skip}
          </button>
        )}
      </form>
    </div>
  );
}

function PlayerPanel({
  shirts,
  buttons,
  events,
  onPress,
  onNote,
}: {
  shirts: number[];
  buttons: ScoutButton[];
  events: ScoutEvent[];
  onPress: (shirt: number, b: ScoutButton) => void;
  onNote: (shirt: number, note: string) => void;
}) {
  const [shirt, setShirt] = useState<number | null>(null);
  const [note, setNote] = useState("");
  if (shirt === null) {
    return <NumberPad shirts={shirts} label="Vilket nummer?" onPick={(n) => n !== null && setShirt(n)} />;
  }
  const mine = events.filter((e) => e.kind === "player" && e.shirt === shirt);
  const count = (tag: string) => mine.filter((e) => e.tag === tag).length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-12 min-w-12 items-center justify-center rounded-full bg-primary px-2 text-xl font-bold text-on-primary tabular-nums">
          {shirt}
        </span>
        <p className="flex-1 text-sm text-muted">Tryck på det som stämmer. Du kan trycka flera.</p>
        <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold" onClick={() => setShirt(null)}>
          Byt nummer
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {buttons.map((b) => (
          <button
            key={b.tag}
            type="button"
            className={`${big} relative ${b.tag === KEY_PLAYER_TAG ? "border-primary text-primary-ink" : ""} ${b.group === "own" ? "border-dashed" : ""}`}
            onClick={() => onPress(shirt, b)}
          >
            {b.tag === KEY_PLAYER_TAG && "★ "}
            {b.label}
            {count(b.tag) > 0 && (
              <span className="absolute top-1 right-1.5 text-xs font-bold text-primary-ink tabular-nums">×{count(b.tag)}</span>
            )}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim()) return;
          onNote(shirt, note.trim());
          setNote("");
        }}
      >
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          aria-label={`Kort notering om nummer ${shirt}`}
          placeholder={`Kort om #${shirt} (valfritt)`}
          className="min-h-12 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3"
        />
        <button type="submit" className="min-h-12 rounded-lg border border-border px-3 font-semibold">
          Spara
        </button>
      </form>
    </div>
  );
}

function SubPanel({ shirts, onSub }: { shirts: number[]; onSub: (off: number | null, on: number | null) => void }) {
  const [off, setOff] = useState<number | null | undefined>(undefined);
  if (off === undefined) {
    return <NumberPad shirts={shirts} label="Byte: vem går ut?" skip="Vet inte" onPick={(n) => setOff(n)} />;
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">
        Ut: <strong className="text-foreground">{off ?? "?"}</strong>{" "}
        <button type="button" className="ml-2 min-h-11 underline" onClick={() => setOff(undefined)}>
          Ändra
        </button>
      </p>
      <NumberPad
        shirts={[]}
        label="Vem kommer in?"
        skip={off === null ? undefined : "Vet inte"}
        onPick={(n) => {
          onSub(off, n);
          setOff(undefined);
        }}
      />
    </div>
  );
}

function EventPanel({
  opponent,
  against,
  shirts,
  onGoal,
  onScorer,
  onSub,
}: {
  opponent: string;
  against: string | null;
  shirts: number[];
  onGoal: (kind: "goal_for" | "goal_against") => string;
  onScorer: (id: string, shirt: number | null) => void;
  onSub: (off: number | null, on: number | null) => void;
}) {
  const [scorerFor, setScorerFor] = useState<string | null>(null);
  if (scorerFor) {
    return (
      <NumberPad
        shirts={shirts}
        label={`Vem gjorde målet för ${opponent}?`}
        skip="Hoppa över"
        onPick={(n) => {
          if (n !== null) onScorer(scorerFor, n);
          setScorerFor(null);
        }}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={`${big} min-h-14`} onClick={() => setScorerFor(onGoal("goal_for"))}>
          ⚽ Mål {opponent}
        </button>
        <button type="button" className={`${big} min-h-14`} onClick={() => onGoal("goal_against")}>
          ⚽ Mål {against ?? "motståndaren"}
        </button>
      </div>
      <SubPanel shirts={shirts} onSub={onSub} />
    </div>
  );
}

/** The latest choice per row, and from when. */
function currentPhases(events: ScoutEvent[], halfMinutes: number): Partial<Record<PhaseCategory, { label: string; minute: string }>> {
  const current: Partial<Record<PhaseCategory, { label: string; minute: string }>> = {};
  for (const e of sortEvents(events)) {
    const category = e.kind === "phase" ? phaseCategory(e.tag) : null;
    if (category && current[category]?.label !== e.label) {
      current[category] = { label: e.label ?? "", minute: minuteLabel(e.half, e.second, halfMinutes) };
    }
  }
  return current;
}

/** How they play right now: one tap per row, held until the next tap in that row. */
function PhasePanel({
  current,
  onSet,
}: {
  current: Partial<Record<PhaseCategory, { label: string; minute: string }>>;
  onSet: (category: PhaseCategory, value: string, label: string) => void;
}) {
  const [formation, setFormation] = useState("");
  const option =
    "min-h-12 rounded-lg border border-border bg-surface px-1 text-sm font-semibold leading-tight active:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary focus-visible:outline-2 focus-visible:outline-primary-ink";
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Tryck när något ändras. Det gäller från nu tills du trycker på något annat i samma rad.</p>
      {PHASE_CATEGORIES.map((category) => {
        const now = current[category];
        const options = PHASE_OPTIONS[category];
        return (
          <div key={category} role="group" aria-label={PHASE_LABELS[category]} className="flex flex-col gap-1">
            <p className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">{PHASE_LABELS[category]}</span>
              {now && <span className="text-xs text-muted">sedan {now.minute}</span>}
            </p>
            <div className={`grid gap-1.5 ${category === "formation" ? "grid-cols-4" : "grid-cols-3"}`}>
              {options.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={now?.label === o.label}
                  className={option}
                  onClick={() => now?.label !== o.label && onSet(category, o.value, o.label)}
                >
                  {o.label}
                </button>
              ))}
              {category === "formation" && (
                <form
                  className="contents"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!isFormation(formation)) return;
                    onSet("formation", "custom", formation.trim());
                    setFormation("");
                  }}
                >
                  <input
                    value={formation}
                    onChange={(e) => setFormation(e.target.value.replace(/[^0-9-]/g, ""))}
                    inputMode="numeric"
                    maxLength={11}
                    aria-label="Annan formation"
                    placeholder="Annan"
                    className={`min-h-12 min-w-0 rounded-lg border bg-surface px-2 text-center text-sm font-semibold ${
                      now && !options.some((o) => o.label === now.label) ? "border-primary" : "border-border"
                    }`}
                  />
                </form>
              )}
            </div>
            {category === "formation" && now && !options.some((o) => o.label === now.label) && (
              <p className="text-xs font-semibold text-primary-ink">Just nu: {now.label}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** What has been noted so far, at a glance, and the whole list. */
function OverviewPanel({
  head,
  events,
  nowMinute,
  onRemove,
}: {
  head: ReportHead;
  events: ScoutEvent[];
  nowMinute: number;
  onRemove: (id: string) => void;
}) {
  const s = summarize(events, head.halfMinutes);
  const top = s.team.slice(0, 5);
  const max = Math.max(1, ...top.map((p) => p.count));
  const h = "mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted";
  return (
    <div className="flex flex-col gap-4">
      {s.phases.length > 0 && (
        <section aria-label="Matchens skeden">
          <p className={h}>Matchens skeden</p>
          <PhaseBars phases={s.phases} length={s.length} halfMinutes={head.halfMinutes} now={nowMinute} />
        </section>
      )}
      <section aria-label="Mest noterat om laget">
        <p className={h}>Mest noterat om laget</p>
        {top.length === 0 ? (
          <p className="text-sm text-muted">Inget än.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {top.map((p) => (
              <li key={p.tag} className="flex items-center gap-2 text-sm">
                <span className="w-36 shrink-0 truncate font-medium">{p.label}</span>
                <span className="h-2.5 flex-1 rounded-full bg-surface-muted">
                  <span className="block h-2.5 rounded-full bg-primary" style={{ width: `${(p.count / max) * 100}%` }} />
                </span>
                <span className="w-7 text-right tabular-nums text-muted">×{p.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {s.players.length > 0 && (
        <section aria-label="Nummer du noterat">
          <p className={h}>Nummer du noterat</p>
          <ul className="flex flex-wrap gap-1.5">
            {s.players.map((p) => (
              <li
                key={p.shirt}
                className={`rounded-full px-2.5 py-1 text-sm font-semibold ${p.isKey ? "bg-primary text-on-primary" : "bg-surface-muted"}`}
                title={p.tags.map((t) => t.label).join(", ")}
              >
                {p.isKey && "★ "}#{p.shirt} <span className="font-normal">{p.tags[0]?.label ?? ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Allt du noterat">
        <p className={h}>Allt du noterat ({events.length})</p>
        <ol className="divide-y divide-border">
          {[...events].reverse().map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-1">
              <span className="w-12 shrink-0 text-sm font-semibold tabular-nums">{minuteLabel(e.half, e.second, head.halfMinutes)}</span>
              <span className="min-w-0 flex-1 text-sm">{eventText(e, head)}</span>
              <button type="button" className="min-h-11 px-2 text-sm font-semibold text-danger underline" onClick={() => onRemove(e.id)}>
                Ta bort
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function NotePanel({ onNote }: { onNote: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!note.trim()) return;
        onNote(note.trim());
        setNote("");
      }}
    >
      <label htmlFor="live-note" className="font-semibold">
        Något knapparna inte täcker
      </label>
      <textarea
        id="live-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={200}
        rows={3}
        placeholder="t.ex. Nian faller ner djupt och hämtar bollen"
        className="rounded-lg border border-border bg-surface px-3 py-2"
      />
      <p className="text-xs text-muted">Tips: tryck på mikrofonen på tangentbordet och prata in texten. Skriv nummer, inte namn.</p>
      <button type="submit" className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-on-primary">
        Spara texten
      </button>
    </form>
  );
}

function Setup({
  head,
  upcoming,
  onStart,
}: {
  head: ReportHead;
  upcoming: UpcomingMatch[];
  onStart: (head: ReportHead) => void;
}) {
  const [opponent, setOpponent] = useState(head.opponent);
  const [against, setAgainst] = useState(head.against ?? "");
  const [playedOn, setPlayedOn] = useState(head.playedOn);
  const [halfMinutes, setHalfMinutes] = useState(head.halfMinutes);
  const [matchId, setMatchId] = useState(head.matchId ?? "");
  const input =
    "min-h-12 w-full rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
  return (
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!opponent.trim()) return;
        onStart({
          ...head,
          opponent: opponent.trim(),
          against: against.trim() || null,
          playedOn,
          halfMinutes,
          matchId: matchId || null,
        });
      }}
    >
      <h1 className="text-2xl font-semibold">Ny livrapport</h1>
      <p className="text-muted">
        Fyll i det här innan matchen, medan du har täckning. Sedan fungerar rapporten även utan nät och skickas när telefonen får kontakt.
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Laget du scoutar</span>
        <input className={input} value={opponent} onChange={(e) => setOpponent(e.target.value)} maxLength={80} required placeholder="t.ex. IK Norrby" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">De spelar mot (valfritt)</span>
        <input className={input} value={against} onChange={(e) => setAgainst(e.target.value)} maxLength={80} placeholder="t.ex. Vasalunds IF" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Datum</span>
          <input type="date" className={input} value={playedOn} onChange={(e) => setPlayedOn(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Halvlekens längd</span>
          <select className={input} value={halfMinutes} onChange={(e) => setHalfMinutes(Number(e.target.value))}>
            {[20, 25, 30, 35, 40, 45].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
      </div>
      {upcoming.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Er match mot dem (valfritt)</span>
          <select className={input} value={matchId} onChange={(e) => setMatchId(e.target.value)}>
            <option value="">Ingen</option>
            {upcoming.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm">
        Skriv spelarnas nummer, inte namn. Rapporterna tas bort automatiskt 12 månader efter matchen.
      </p>
      <button type="submit" className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-on-primary">
        Öppna livrapporten
      </button>
    </form>
  );
}
