"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { blanks } from "@/lib/board/templates";
import {
  addLiveDecision,
  addLivePoint,
  polishLiveMinutes,
  removeLiveDecision,
  saveFreeNotes,
  saveLiveNotes,
  saveReviewedMinutes,
  setMinutesMode,
} from "../../../actions";
import { area, buttonPrimary, buttonQuiet, decisionIcon, field, label, LockPill } from "../../../ui";

type Point = { id: string; title: string; notes: string; guide: string | null; boardOnly: boolean };
type Decision = { id: string; itemId: string | null; text: string; ownerId: string | null; dueOn: string | null };
type Person = { userId: string; name: string };
type Mode = "points" | "free";
type Step = "write" | "end" | "review";
type Meeting = { id: string; title: string; date: string; mode: Mode; freeNotes: string; minutesDone: boolean; body: string };

const SAVE_DELAY = 700;

export function Writer({
  clubId,
  meeting,
  points: startPoints,
  decisions: startDecisions,
  people,
  startStep,
}: {
  clubId: string;
  meeting: Meeting;
  points: Point[];
  decisions: Decision[];
  people: Person[];
  startStep: Step;
}) {
  const router = useRouter();
  const overview = `/klubb/${clubId}/styrelse?mote=${meeting.id}`;
  const [step, setStep] = useState<Step>(startStep);
  const [mode, setMode] = useState<Mode>(meeting.mode);
  const [points, setPoints] = useState(startPoints);
  const [free, setFree] = useState(meeting.freeNotes);
  const [decisions, setDecisions] = useState(startDecisions);
  const [current, setCurrent] = useState(() => Math.max(0, startPoints.findIndex((p) => !p.notes.trim() || blanks(p.notes).length > 0)));
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const pending = useRef(new Map<string, () => Promise<boolean>>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Saves whatever is waiting, now. Called by the timer, and before moving on.
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const jobs = [...pending.current.values()];
    pending.current.clear();
    if (!jobs.length) return true;
    setStatus("saving");
    const results = await Promise.all(jobs.map((job) => job()));
    const ok = results.every(Boolean);
    setStatus(ok ? "saved" : "error");
    return ok;
  }, []);

  const later = useCallback(
    (key: string, job: () => Promise<boolean>) => {
      pending.current.set(key, job);
      setStatus("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY);
    },
    [flush],
  );

  // Nothing typed is lost when the tab is closed mid-meeting: the browser asks first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current.size) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const writeNotes = (id: string, notes: string) => {
    setPoints((list) => list.map((p) => (p.id === id ? { ...p, notes } : p)));
    later(`p-${id}`, () => saveLiveNotes(clubId, meeting.id, id, notes));
  };
  const writeFree = (notes: string) => {
    setFree(notes);
    later("free", () => saveFreeNotes(clubId, meeting.id, notes));
  };
  const switchMode = async (next: Mode) => {
    if (next === mode) return;
    await flush();
    setMode(next);
    setStatus((await setMinutesMode(clubId, meeting.id, next)) ? "saved" : "error");
  };
  const go = async (next: Step) => {
    await flush();
    setStep(next);
    window.scrollTo(0, 0);
  };
  const goPoint = async (i: number) => {
    await flush();
    setCurrent(Math.max(0, Math.min(points.length - 1, i)));
  };

  const point = points[current];
  const written = points.filter((p) => p.notes.trim()).length;
  const blanksLeft = points.reduce((n, p) => n + blanks(p.notes).length + blanks(p.title).length, 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-auto bg-background">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
        <Link href={overview} onClick={() => void flush()} className={buttonQuiet}>
          ← <span className="hidden sm:inline">Till mötet</span>
        </Link>
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-primary-ink uppercase">
            {step === "write" ? "Mötet pågår" : step === "end" ? "Mötet är slut" : "Se över och finskriv"}
          </p>
          <h1 className="truncate text-lg font-semibold">
            {meeting.title} {meeting.date}
          </h1>
        </div>
        {step === "write" && (
          <div role="group" aria-label="Hur du skriver" className="inline-flex rounded-full border border-border bg-surface p-0.5">
            {(["points", "free"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => void switchMode(m)}
                className={`min-h-9 rounded-full px-3.5 text-sm font-semibold ${mode === m ? "bg-primary text-on-primary" : "text-muted hover:text-foreground"}`}
              >
                {m === "points" ? "Punkt för punkt" : "Fritext"}
              </button>
            ))}
          </div>
        )}
        <span className="ml-auto flex items-center gap-3">
          <SaveStatus status={status} />
          {step === "write" && (
            <button type="button" onClick={() => void go("end")} className={buttonPrimary}>
              Avsluta mötet
            </button>
          )}
        </span>
      </header>

      {step === "write" && mode === "points" && point && (
        <div className="mx-auto grid w-full max-w-6xl flex-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[17rem_1fr]">
          <nav aria-label="Dagordningen" className="lg:sticky lg:top-24 lg:self-start">
            <ol className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              {points.map((p, i) => {
                const taken = decisions.filter((d) => d.itemId === p.id).length;
                const done = p.notes.trim() && !blanks(p.notes).length;
                return (
                  <li key={p.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => void goPoint(i)}
                      aria-current={i === current ? "step" : undefined}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm ${i === current ? "bg-tile font-semibold" : "hover:bg-surface-muted"}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`num grid size-6 shrink-0 place-items-center rounded-full text-xs ${done ? "bg-primary text-on-primary" : "border border-border bg-surface text-muted"}`}
                      >
                        {done ? "✓" : i + 1}
                      </span>
                      <span className="max-w-[11rem] truncate lg:max-w-none lg:flex-1">{p.title}</span>
                      {taken > 0 && (
                        <span className="rounded-full bg-surface-muted px-1.5 text-[11px] font-semibold text-primary-ink" title={`${taken} beslut`}>
                          {taken}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
            <NewPoint
              onAdd={async (title) => {
                const made = await addLivePoint(clubId, meeting.id, title);
                if (!made) return setStatus("error");
                const known = new Map(points.map((p) => [p.id, p]));
                const list = made.order.map((o) => known.get(o.id) ?? { id: o.id, title: o.title, notes: "", guide: null, boardOnly: false });
                setPoints(list);
                setCurrent(list.findIndex((p) => p.id === made.id));
              }}
            />
          </nav>

          <section aria-labelledby="point-title" className="card flex min-w-0 flex-col p-5 sm:p-6">
            <p className="text-xs text-muted">
              Punkt {current + 1} av {points.length}
              {point.boardOnly && (
                <span className="ml-2">
                  <LockPill>Bara styrelsen</LockPill>
                </span>
              )}
            </p>
            <h2 id="point-title" className="mt-1 text-xl font-semibold">
              § {current + 1} {point.title}
            </h2>
            {point.guide && <p className="mt-1 text-sm text-muted">{point.guide}</p>}
            <label className={`${label} mt-4`}>
              Vad sades?
              <textarea
                key={point.id}
                value={point.notes}
                onChange={(e) => writeNotes(point.id, e.target.value)}
                onBlur={() => void flush()}
                rows={9}
                maxLength={4000}
                placeholder="Skriv det viktigaste som sägs. Korta meningar räcker, du kan finskriva efteråt."
                className={`${area} min-h-48 text-base leading-relaxed`}
              />
            </label>
            {blanks(point.notes).length > 0 && (
              <p className="mt-1 text-xs text-[#6b5310] dark:text-[#f1d48a]">
                Skriv över det som står inom [hakparentes], t.ex. namn och datum.
              </p>
            )}
            <Decisions
              clubId={clubId}
              meetingId={meeting.id}
              itemId={point.id}
              boardOnly={point.boardOnly}
              decisions={decisions.filter((d) => d.itemId === point.id)}
              people={people}
              onAdded={(d) => setDecisions((list) => [...list, d])}
              onRemoved={(id) => setDecisions((list) => list.filter((d) => d.id !== id))}
              onError={() => setStatus("error")}
            />
            <div className="mt-auto flex items-center gap-2 pt-6">
              <button type="button" disabled={current === 0} onClick={() => void goPoint(current - 1)} className={`${buttonQuiet} disabled:opacity-40`}>
                ← Förra
              </button>
              <span className="flex-1" />
              {current < points.length - 1 ? (
                <button type="button" onClick={() => void goPoint(current + 1)} className={buttonPrimary}>
                  Nästa punkt →
                </button>
              ) : (
                <button type="button" onClick={() => void go("end")} className={buttonPrimary}>
                  Avsluta mötet
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {step === "write" && mode === "points" && !point && (
        <div className="mx-auto w-full max-w-xl px-4 py-10">
          <p className="mb-3 text-muted">Mötet har inga punkter än. Lägg till den första, eller skriv i fritext.</p>
          <NewPoint
            open
            onAdd={async (title) => {
              const made = await addLivePoint(clubId, meeting.id, title);
              if (made) setPoints(made.order.map((o) => ({ id: o.id, title: o.title, notes: "", guide: null, boardOnly: false })));
            }}
          />
        </div>
      )}

      {step === "write" && mode === "free" && (
        <div className="mx-auto grid w-full max-w-6xl flex-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_22rem]">
          <section aria-labelledby="free-title" className="card flex min-w-0 flex-col p-5 sm:p-6">
            <h2 id="free-title" className="text-xl font-semibold">
              Anteckningar
            </h2>
            <p className="mt-1 text-sm text-muted">Skriv fritt, i den ordning det sägs. Finskrivningen kan fördela texten på dagordningens punkter efteråt.</p>
            <textarea
              aria-labelledby="free-title"
              value={free}
              onChange={(e) => writeFree(e.target.value)}
              onBlur={() => void flush()}
              maxLength={20000}
              placeholder={"Ordföranden öppnade mötet.\nEkonomi: kassören visade läget, 40 000 kr kvar i kassan …\nSportsligt: …"}
              className={`${area} mt-4 min-h-[55vh] flex-1 text-base leading-relaxed`}
            />
          </section>
          <aside className="card self-start p-5">
            <Decisions
              clubId={clubId}
              meetingId={meeting.id}
              itemId={null}
              boardOnly={false}
              decisions={decisions}
              people={people}
              onAdded={(d) => setDecisions((list) => [...list, d])}
              onRemoved={(id) => setDecisions((list) => list.filter((d) => d.id !== id))}
              onError={() => setStatus("error")}
              wholeMeeting
            />
          </aside>
        </div>
      )}

      {step === "end" && (
        <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-14">
          <section className="card p-6 sm:p-8">
            <h2 className="text-2xl font-semibold">Allt är sparat</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              <Stat value={mode === "free" ? (free.trim() ? "✓" : "–") : `${written}/${points.length}`} label={mode === "free" ? "anteckningar i fritext" : "punkter har anteckningar"} />
              <Stat value={String(decisions.length)} label={decisions.length === 1 ? "beslut, finns nu under Beslut" : "beslut, finns nu under Beslut"} />
              <Stat value={String(blanksLeft)} label="luckor kvar att fylla i" warn={blanksLeft > 0} />
            </ul>
            <p className="mt-6 text-sm text-muted">Vill du läsa igenom och snygga till texten innan den blir protokoll, eller räcker det som det är?</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => void go("review")} className={`${buttonPrimary} min-h-14 text-base`}>
                Se över och finskriv
              </button>
              <button
                type="button"
                onClick={async () => {
                  await flush();
                  router.push(`${overview}&sparat=1`);
                  router.refresh();
                }}
                className={`${buttonQuiet} min-h-14 text-base`}
              >
                Spara
              </button>
            </div>
            <button type="button" onClick={() => setStep("write")} className="mt-5 text-sm font-semibold text-primary-ink hover:underline">
              ← Tillbaka till mötet
            </button>
          </section>
        </div>
      )}

      {step === "review" && (
        <Review
          clubId={clubId}
          meeting={meeting}
          mode={mode}
          points={points}
          free={free}
          decisions={decisions}
          onBack={() => setStep("end")}
        />
      )}
    </div>
  );
}

function SaveStatus({ status }: { status: "saved" | "saving" | "error" }) {
  return (
    <span role="status" className={`text-xs font-semibold ${status === "error" ? "text-danger" : "text-muted"}`}>
      {status === "saving" ? "Sparar …" : status === "error" ? "Kunde inte spara. Kolla nätet." : "✓ Sparat"}
    </span>
  );
}

function Stat({ value, label, warn }: { value: string; label: string; warn?: boolean }) {
  return (
    <li className="rounded-xl border border-border bg-surface p-4">
      <div className={`num text-3xl leading-none ${warn ? "text-[#b8860b] dark:text-[#f1d48a]" : ""}`}>{value}</div>
      <div className="mt-1.5 text-sm text-muted">{label}</div>
    </li>
  );
}

function NewPoint({ onAdd, open = false }: { onAdd: (title: string) => Promise<unknown>; open?: boolean }) {
  const [shown, setShown] = useState(open);
  const [title, setTitle] = useState("");
  const [busy, startTransition] = useTransition();
  if (!shown) {
    return (
      <button type="button" onClick={() => setShown(true)} className="mt-2 px-2.5 text-sm font-semibold text-primary-ink hover:underline">
        + Egen punkt
      </button>
    );
  }
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        startTransition(async () => {
          await onAdd(title);
          setTitle("");
          setShown(open);
        });
      }}
    >
      <input aria-label="Ny punkt" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Ny punkt" className={field} />
      <button disabled={busy} className={buttonQuiet}>
        Lägg till
      </button>
    </form>
  );
}

/** Decisions taken under a point (or the whole meeting). Each goes into Beslut as soon as it is added. */
function Decisions({
  clubId,
  meetingId,
  itemId,
  boardOnly,
  decisions,
  people,
  onAdded,
  onRemoved,
  onError,
  wholeMeeting = false,
}: {
  clubId: string;
  meetingId: string;
  itemId: string | null;
  boardOnly: boolean;
  decisions: Decision[];
  people: Person[];
  onAdded: (d: Decision) => void;
  onRemoved: (id: string) => void;
  onError: () => void;
  wholeMeeting?: boolean;
}) {
  const [text, setText] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [busy, startTransition] = useTransition();
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  return (
    <div className={wholeMeeting ? "" : "mt-6 border-t border-border pt-5"}>
      <h3 className="flex items-center gap-2 font-semibold">
        {decisionIcon} {wholeMeeting ? "Beslut på mötet" : "Beslut under punkten"}
      </h3>
      <p className="mt-0.5 text-xs text-muted">Varje beslut hamnar direkt under Beslut, kopplat till det här mötet.</p>
      {decisions.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {decisions.map((d) => (
            <li key={d.id} className="flex items-start gap-2 rounded-xl border border-l-[3px] border-border border-l-primary bg-surface px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">Beslut:</span> {d.text}
                {(d.ownerId || d.dueOn) && (
                  <span className="block text-xs text-muted">{[d.ownerId ? nameOf.get(d.ownerId) : null, d.dueOn ? `senast ${d.dueOn}` : null].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              <button
                type="button"
                aria-label={`Ta bort beslutet: ${d.text}`}
                onClick={() =>
                  startTransition(async () => {
                    if (await removeLiveDecision(clubId, meetingId, d.id)) onRemoved(d.id);
                    else onError();
                  })
                }
                className="size-8 shrink-0 rounded text-muted hover:bg-surface-muted hover:text-danger"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-3 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          startTransition(async () => {
            const made = await addLiveDecision(clubId, meetingId, { itemId, text, ownerId: ownerId || null, dueOn: dueOn || null, boardOnly });
            if (!made) return onError();
            onAdded({ id: made.id, itemId, text: text.trim(), ownerId: ownerId || null, dueOn: dueOn || null });
            setText("");
            setOwnerId("");
            setDueOn("");
          });
        }}
      >
        <label className={label}>
          Vad beslutades?
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="T.ex. Köpa nya matchställ till A-laget" className={field} />
        </label>
        <div className={`grid gap-2 ${wholeMeeting ? "" : "sm:grid-cols-[1fr_10rem_auto]"}`}>
          <label className={label}>
            Ansvarig (valfritt)
            <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={field}>
              <option value="">Ingen ännu</option>
              {people.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Senast (valfritt)
            <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={field} />
          </label>
          <button disabled={busy || !text.trim()} className={`${buttonPrimary} self-end disabled:opacity-50`}>
            + Lägg till beslut
          </button>
        </div>
      </form>
    </div>
  );
}

/** Every point on one page, to read through and tidy before it becomes the minutes. */
function Review({
  clubId,
  meeting,
  mode,
  points,
  free,
  decisions,
  onBack,
}: {
  clubId: string;
  meeting: Meeting;
  mode: Mode;
  points: Point[];
  free: string;
  decisions: Decision[];
  onBack: () => void;
}) {
  const [texts, setTexts] = useState(() => Object.fromEntries(points.map((p) => [p.id, p.notes])));
  const [freeText, setFreeText] = useState(free);
  const [shownMode, setShownMode] = useState<Mode>(mode);
  const [found, setFound] = useState<{ pointId: string | null; text: string }[]>([]);
  const [before, setBefore] = useState<{ texts: Record<string, string>; mode: Mode } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const titleOf = new Map(points.map((p, i) => [p.id, `§ ${i + 1} ${p.title}`]));

  const polish = () =>
    startTransition(async () => {
      setMessage(null);
      const result = await polishLiveMinutes(clubId, meeting.id);
      if (!result.ok) return setMessage(result.message);
      setBefore({ texts, mode: shownMode });
      setTexts((old) => ({ ...old, ...Object.fromEntries(result.points.map((p) => [p.id, p.notes])) }));
      setShownMode("points");
      setFound(result.decisions);
    });

  return (
    <form action={saveReviewedMinutes.bind(null, clubId, meeting.id)} className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <input type="hidden" name="minutes_mode" value={shownMode} />
      <section className="card flex flex-wrap items-center gap-3 p-5">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Låt Regia finskriva</h2>
          <p className="text-sm text-muted">
            {mode === "free"
              ? "Fritexten delas upp på dagordningens punkter och skrivs i protokollets stil. Beslut som står i texten föreslås också."
              : "Anteckningarna skrivs om till hela meningar i protokollets stil. Inget läggs till. Du läser igenom innan något sparas."}
          </p>
        </div>
        {before ? (
          <button
            type="button"
            onClick={() => {
              setTexts(before.texts);
              setShownMode(before.mode);
              setFound([]);
              setBefore(null);
            }}
            className={buttonQuiet}
          >
            Ångra finskrivningen
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={polish} className={`${buttonPrimary} disabled:opacity-60`}>
            {busy ? "Finskriver …" : "Finskriv"}
          </button>
        )}
        {message && (
          <p role="alert" className="w-full text-sm text-danger">
            {message}
          </p>
        )}
        {before && <p className="w-full text-sm font-semibold text-primary-ink">Klart. Läs igenom texten nedan och ändra det som inte stämmer innan du sparar.</p>}
      </section>

      {shownMode === "free" ? (
        <section className="card p-5">
          <label className={label}>
            Anteckningar
            <textarea name="free_notes" value={freeText} onChange={(e) => setFreeText(e.target.value)} rows={16} maxLength={20000} className={`${area} text-base leading-relaxed`} />
          </label>
          {decisions.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {decisions.map((d) => (
                <li key={d.id} className="flex gap-2">
                  {decisionIcon}
                  <span>
                    <strong>{meeting.body} beslutade</strong> {d.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <ol className="card flex flex-col p-5">
          {points.map((p, i) => (
            <li key={p.id} className={`py-4 ${i ? "border-t border-border" : "pt-0"}`}>
              <label className={label}>
                <span className="text-base font-semibold text-foreground">
                  § {i + 1} {p.title}
                </span>
                <textarea
                  name={`notes_${p.id}`}
                  value={texts[p.id] ?? ""}
                  onChange={(e) => setTexts((old) => ({ ...old, [p.id]: e.target.value }))}
                  rows={Math.min(10, Math.max(2, (texts[p.id] ?? "").split("\n").length + 1))}
                  maxLength={4000}
                  className={`${area} text-[15px] leading-relaxed`}
                />
              </label>
              {decisions
                .filter((d) => d.itemId === p.id)
                .map((d) => (
                  <p key={d.id} className="mt-1.5 flex gap-2 text-sm">
                    {decisionIcon}
                    <span>
                      <strong>{meeting.body} beslutade</strong> {d.text}
                    </span>
                  </p>
                ))}
            </li>
          ))}
          {mode === "free" && freeText && <input type="hidden" name="free_notes" value={freeText} />}
        </ol>
      )}

      {found.length > 0 && (
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold">{decisionIcon} Beslut som finskrivningen hittade i texten</h2>
          <p className="text-sm text-muted">Bocka ur det som inte var ett beslut. De ikryssade läggs under Beslut, kopplade till mötet, när du sparar.</p>
          <ul className="mt-3 flex flex-col gap-2">
            {found.map((d, i) => (
              <li key={i}>
                <label className="flex items-start gap-2.5 text-sm">
                  <input type="checkbox" name="new_decision" value={`${d.pointId ?? ""}|${d.text}`} defaultChecked className="mt-0.5 size-4 accent-[var(--primary)]" />
                  <span>
                    {d.text}
                    {d.pointId && <span className="block text-xs text-muted">{titleOf.get(d.pointId)}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card flex flex-wrap items-center gap-3 p-5">
        <label className="flex flex-1 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="minutes_done" defaultChecked={meeting.minutesDone} className="size-4 accent-[var(--primary)]" />
          Protokollet är klart
        </label>
        <button type="button" onClick={onBack} className={buttonQuiet}>
          ← Tillbaka
        </button>
        <SaveButton />
      </section>
    </form>
  );
}

function SaveButton() {
  return <button className={buttonPrimary}>Spara protokollet</button>;
}
