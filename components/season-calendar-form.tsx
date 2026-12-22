"use client";

import { useActionState, useState, type ReactNode } from "react";
import { saveSeasonCalendar, type CalendarState } from "@/app/klubb/[clubId]/installningar/sasong/actions";
import {
  addMonths,
  CONFIRM_DAY_CHOICES,
  makeDate,
  monthChoices,
  monthLabel,
  monthOf,
  sessionsPerWeek,
  suggestPeriods,
  WEEKDAY_SHORT,
  WEEKDAYS,
  type DateKind,
  type SeasonCalendar,
  type SeasonDate,
  type TrainingPeriod,
} from "@/lib/season/calendar";
import { SeasonTimeline } from "./season-timeline";

// Säsongens upplägg: the key dates (a month is enough, the day when known),
// the training schedule for the whole year or per part of it, and how early
// the squad is confirmed. Used in Kom igång and under Inställningar.

type DateRow = { kind: DateKind; month: string; day: number | null; note: string };
type PeriodRow = TrainingPeriod & { id: number };

const input =
  "min-h-11 rounded-lg border border-border bg-surface px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const card = "flex flex-col gap-3 rounded-xl border border-border bg-surface p-4";

const SINGLE_DATES: { kind: DateKind; label: string; hint: string }[] = [
  { kind: "preseason_start", label: "Försäsongen börjar", hint: "Har den redan börjat? Välj månaden den började." },
  { kind: "league_start", label: "Serien börjar", hint: "Vet ni dagen för första matchen, skriv in den." },
  { kind: "league_end", label: "Säsongen slutar", hint: "Valfritt. Sista matchen eller sista månaden." },
];

const toRow = (d: SeasonDate): DateRow => ({
  kind: d.kind,
  month: monthOf(d.date),
  day: d.exact ? Number(d.date.slice(8, 10)) : null,
  note: d.note ?? "",
});

export function SeasonCalendarForm({
  clubId,
  calendar,
  today,
  next = null,
  saveLabel = "Spara",
  secondary,
}: {
  clubId: string;
  calendar: SeasonCalendar;
  /** YYYY-MM-DD, from the server so the months offered don't shift between server and browser. */
  today: string;
  /** Kom igång: where to go once saved. */
  next?: string | null;
  saveLabel?: string;
  /** Shown next to the save button, e.g. "Fyll i senare". */
  secondary?: ReactNode;
}) {
  const [state, action, pending] = useActionState<CalendarState, FormData>(saveSeasonCalendar.bind(null, clubId, next), {
    status: "idle",
  });

  const [label, setLabel] = useState(calendar.label);
  const [hasCup, setHasCup] = useState<boolean | null>(calendar.hasCup);
  const [confirmDays, setConfirmDays] = useState(calendar.confirmDays);
  const [singles, setSingles] = useState<Partial<Record<DateKind, DateRow>>>(() =>
    Object.fromEntries(calendar.dates.filter((d) => d.kind !== "cup_match").map((d) => [d.kind, toRow(d)])),
  );
  const [cupMatches, setCupMatches] = useState<(DateRow & { id: number })[]>(() =>
    calendar.dates.filter((d) => d.kind === "cup_match").map((d, i) => ({ ...toRow(d), id: i })),
  );
  const [sameAllYear, setSameAllYear] = useState(calendar.periods.length <= 1 && !calendar.periods[0]?.fromMonth);
  const [periods, setPeriods] = useState<PeriodRow[]>(() =>
    calendar.periods.length
      ? calendar.periods.map((p, i) => ({ ...p, id: i }))
      : [{ id: 0, name: "Hela året", fromMonth: null, toMonth: null, weekdays: [], perWeek: null }],
  );
  const [nextId, setNextId] = useState(100);
  const newId = () => {
    setNextId((n) => n + 1);
    return nextId;
  };

  // The saved months stay pickable even when they are far back.
  const [months] = useState(() =>
    monthChoices(
      today,
      calendar.dates.map((d) => monthOf(d.date)).concat(calendar.periods.flatMap((p) => [p.fromMonth ?? "", p.toMonth ?? ""]).filter(Boolean)),
    ),
  );

  // What the timeline and the suggestions see, before saving.
  const draftDates: SeasonDate[] = [
    ...Object.values(singles).filter((d): d is DateRow => Boolean(d?.month)),
    ...(hasCup === false ? [] : cupMatches.filter((d) => d.month)),
  ]
    .filter((d) => hasCup !== false || d.kind !== "cup_start")
    .map((d) => ({ kind: d.kind, ...makeDate(d.month, d.day), note: d.note || null }));

  const shownPeriods = sameAllYear
    ? [{ ...(periods.find((p) => !p.fromMonth) ?? periods[0]), name: "Hela året", fromMonth: null, toMonth: null }]
    : periods.filter((p) => p.fromMonth);

  const payload = JSON.stringify({
    label: label.trim(),
    hasCup,
    confirmDays,
    dates: [
      ...Object.values(singles).filter((d): d is DateRow => Boolean(d?.month)),
      ...cupMatches.filter((d) => d.month),
    ].map((d) => ({ kind: d.kind, month: d.month, day: d.day, note: d.note.trim() || null })),
    periods: shownPeriods.map((p) => ({
      name: p.name.trim() || "Period",
      fromMonth: p.fromMonth,
      toMonth: p.toMonth,
      weekdays: p.weekdays,
      perWeek: p.weekdays.length ? null : p.perWeek,
    })),
  });

  const setSingle = (kind: DateKind, row: Partial<DateRow> | null) =>
    setSingles((s) => {
      if (row === null) {
        const copy = { ...s };
        delete copy[kind];
        return copy;
      }
      return { ...s, [kind]: { kind, month: "", day: null, note: "", ...s[kind], ...row } };
    });

  const updatePeriod = (id: number, change: Partial<TrainingPeriod>) =>
    setPeriods((ps) => ps.map((p) => (p.id === id ? { ...p, ...change } : p)));

  const switchToPeriods = () => {
    setSameAllYear(false);
    if (!periods.some((p) => p.fromMonth)) {
      const suggested = suggestPeriods(draftDates);
      const base = nextId;
      setNextId((n) => n + 10);
      setPeriods((ps) => [
        ...ps.filter((p) => !p.fromMonth),
        ...(suggested.length
          ? suggested.map((p, i) => ({ ...p, id: base + i }))
          : [{ id: base, name: "Period 1", fromMonth: monthOf(today), toMonth: monthOf(today), weekdays: [], perWeek: null }]),
      ]);
    }
  };

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="calendar" value={payload} />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {/* Dates */}
        <section className={card} aria-labelledby="season-dates">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="season-dates" className="text-sm font-semibold uppercase tracking-wide text-muted">
              Säsongens datum
            </h2>
            <label className="flex items-center gap-2 text-sm">
              <span className="font-medium">Säsong</span>
              <input value={label} maxLength={20} onChange={(e) => setLabel(e.target.value)} className={`${input} w-24`} />
            </label>
          </div>

          <SeasonTimeline dates={draftDates} today={today} />

          {SINGLE_DATES.slice(0, 1).map((d) => (
            <DateField key={d.kind} {...d} row={singles[d.kind]} months={months} onChange={(r) => setSingle(d.kind, r)} />
          ))}

          <fieldset className="flex flex-col gap-2 rounded-lg bg-surface-muted/60 p-3">
            <legend className="sr-only">Cup</legend>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">Spelar ni cup?</span>
              <div className="flex gap-1" role="radiogroup" aria-label="Spelar ni cup?">
                {([
                  [true, "Ja"],
                  [false, "Nej"],
                ] as const).map(([value, text]) => (
                  <button
                    key={text}
                    type="button"
                    role="radio"
                    aria-checked={hasCup === value}
                    onClick={() => setHasCup(hasCup === value ? null : value)}
                    className={`min-h-11 min-w-14 rounded-lg border px-3 text-sm font-semibold ${
                      hasCup === value ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:bg-surface-muted"
                    }`}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
            {hasCup && (
              <>
                <DateField
                  kind="cup_start"
                  label="Cupen börjar"
                  hint="Valfritt. Har den börjat, välj månaden den började."
                  row={singles.cup_start}
                  months={months}
                  onChange={(r) => setSingle("cup_start", r)}
                />
                <ul className="flex flex-col gap-2">
                  {cupMatches.map((m, i) => (
                    <li key={m.id} className="flex flex-wrap items-end gap-2">
                      <MonthDay
                        idPrefix={`cup-${m.id}`}
                        label={`Cupmatch ${i + 1}`}
                        month={m.month}
                        day={m.day}
                        months={months}
                        onChange={(r) => setCupMatches((cs) => cs.map((c) => (c.id === m.id ? { ...c, ...r } : c)))}
                      />
                      <label className="flex min-w-40 flex-1 flex-col text-sm">
                        <span className="sr-only">Motståndare eller omgång, cupmatch {i + 1}</span>
                        <input
                          value={m.note}
                          maxLength={60}
                          placeholder="Mot vem? (valfritt)"
                          onChange={(e) => setCupMatches((cs) => cs.map((c) => (c.id === m.id ? { ...c, note: e.target.value } : c)))}
                          className={input}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setCupMatches((cs) => cs.filter((c) => c.id !== m.id))}
                        className="min-h-11 px-2 text-sm font-semibold text-danger underline"
                        aria-label={`Ta bort cupmatch ${i + 1}`}
                      >
                        Ta bort
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setCupMatches((cs) => [...cs, { id: newId(), kind: "cup_match", month: "", day: null, note: "" }])}
                  className="min-h-11 self-start rounded-lg border border-dashed border-border px-3 text-sm font-medium hover:bg-surface"
                >
                  + Lägg till cupmatch
                </button>
              </>
            )}
          </fieldset>

          {SINGLE_DATES.slice(1).map((d) => (
            <DateField key={d.kind} {...d} row={singles[d.kind]} months={months} onChange={(r) => setSingle(d.kind, r)} />
          ))}
        </section>

        <div className="flex flex-col gap-4">
          {/* Training */}
          <section className={card} aria-labelledby="season-training">
            <h2 id="season-training" className="text-sm font-semibold uppercase tracking-wide text-muted">
              Träning
            </h2>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-muted p-1" role="radiogroup" aria-label="Träningsschema">
              {([
                [true, "Samma hela året"],
                [false, "Olika under året"],
              ] as const).map(([value, text]) => (
                <button
                  key={text}
                  type="button"
                  role="radio"
                  aria-checked={sameAllYear === value}
                  onClick={() => (value ? setSameAllYear(true) : switchToPeriods())}
                  className={`min-h-11 rounded-md text-sm font-semibold ${sameAllYear === value ? "bg-surface shadow-sm" : "text-muted"}`}
                >
                  {text}
                </button>
              ))}
            </div>

            {sameAllYear ? (
              <PeriodEditor
                period={shownPeriods[0]}
                months={months}
                wholeYear
                onChange={(c) => {
                  const target = periods.find((p) => !p.fromMonth) ?? periods[0];
                  if (target) updatePeriod(target.id, c);
                  else setPeriods((ps) => [...ps, { id: newId(), name: "Hela året", fromMonth: null, toMonth: null, weekdays: [], perWeek: null, ...c }]);
                }}
              />
            ) : (
              <>
                <ul className="flex flex-col gap-3">
                  {periods
                    .filter((p) => p.fromMonth)
                    .map((p) => (
                      <li key={p.id} className="rounded-lg border border-border p-3">
                        <PeriodEditor
                          period={p}
                          months={months}
                          onChange={(c) => updatePeriod(p.id, c)}
                          onRemove={() => setPeriods((ps) => ps.filter((x) => x.id !== p.id))}
                        />
                      </li>
                    ))}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const last = periods.filter((p) => p.fromMonth).at(-1);
                      const from = last?.toMonth ? addMonths(last.toMonth, 1) : monthOf(today);
                      setPeriods((ps) => [
                        ...ps,
                        { id: newId(), name: `Period ${ps.filter((p) => p.fromMonth).length + 1}`, fromMonth: from, toMonth: from, weekdays: [], perWeek: null },
                      ]);
                    }}
                    className="min-h-11 rounded-lg border border-dashed border-border px-3 text-sm font-medium hover:bg-surface-muted"
                  >
                    + Lägg till period
                  </button>
                  {suggestPeriods(draftDates).length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const base = nextId;
                        setNextId((n) => n + 10);
                        setPeriods((ps) => [...ps.filter((p) => !p.fromMonth), ...suggestPeriods(draftDates).map((p, i) => ({ ...p, id: base + i }))]);
                      }}
                      className="min-h-11 px-2 text-sm font-semibold underline"
                    >
                      Föreslå utifrån datumen
                    </button>
                  )}
                </div>
              </>
            )}
          </section>

          {/* Squad */}
          <section className={card} aria-labelledby="season-squad">
            <h2 id="season-squad" className="text-sm font-semibold uppercase tracking-wide text-muted">
              Trupp
            </h2>
            <label className="flex flex-wrap items-center gap-2">
              <span>Fastställ truppen</span>
              <select value={confirmDays} onChange={(e) => setConfirmDays(Number(e.target.value))} className={input}>
                {[...new Set([...CONFIRM_DAY_CHOICES, confirmDays])]
                  .sort((a, b) => a - b)
                  .map((d) => (
                    <option key={d} value={d}>
                      {d % 7 === 0 ? `${d / 7} ${d === 7 ? "vecka" : "veckor"}` : `${d} dagar`}
                    </option>
                  ))}
              </select>
              <span>före seriestart</span>
            </label>
            <p className="text-sm text-muted">
              Fyll truppen under försäsongen. Så här långt före seriestarten får de som fastställer truppen en notis om att markera
              vilka spelare som är kvar.
            </p>
          </section>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Sparar …" : saveLabel}
        </button>
        {secondary}
        <p role="status" className="text-sm">
          {!pending && state.status === "saved" && "Sparat"}
        </p>
      </div>
      {state.status === "error" && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {state.message}
        </p>
      )}
    </form>
  );
}

function DateField({
  kind,
  label,
  hint,
  row,
  months,
  onChange,
}: {
  kind: DateKind;
  label: string;
  hint: string;
  row: DateRow | undefined;
  months: string[];
  onChange: (row: Partial<DateRow> | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <MonthDay
        idPrefix={kind}
        label={label}
        month={row?.month ?? ""}
        day={row?.day ?? null}
        months={months}
        onChange={(r) => onChange(r.month === "" ? null : r)}
      />
      <p className="text-xs text-muted">{hint}</p>
    </div>
  );
}

function MonthDay({
  idPrefix,
  label,
  month,
  day,
  months,
  onChange,
}: {
  idPrefix: string;
  label: string;
  month: string;
  day: number | null;
  months: string[];
  onChange: (row: { month: string; day: number | null }) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex min-w-40 flex-1 flex-col text-sm">
        <label htmlFor={`${idPrefix}-month`} className="font-medium">
          {label}
        </label>
        <select
          id={`${idPrefix}-month`}
          value={month}
          onChange={(e) => onChange({ month: e.target.value, day: e.target.value ? day : null })}
          className={input}
        >
          <option value="">Inte bestämt</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      </div>
      <label className="flex w-20 flex-col text-sm">
        <span className="text-muted">Dag</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          value={day ?? ""}
          disabled={!month}
          placeholder="–"
          aria-label={`${label}, dag (valfritt)`}
          onChange={(e) => onChange({ month, day: e.target.value ? Number(e.target.value) : null })}
          className={`${input} disabled:opacity-50`}
        />
      </label>
    </div>
  );
}

function PeriodEditor({
  period,
  months,
  wholeYear = false,
  onChange,
  onRemove,
}: {
  period: TrainingPeriod;
  months: string[];
  wholeYear?: boolean;
  onChange: (change: Partial<TrainingPeriod>) => void;
  onRemove?: () => void;
}) {
  const toggle = (d: number) =>
    onChange({ weekdays: period.weekdays.includes(d) ? period.weekdays.filter((x) => x !== d) : [...period.weekdays, d].sort() });
  const count = sessionsPerWeek(period);
  return (
    <div className="flex flex-col gap-2">
      {!wholeYear && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex basis-full flex-col text-sm sm:basis-auto sm:min-w-32 sm:flex-1">
            <span className="font-medium">Period</span>
            <input value={period.name} maxLength={40} onChange={(e) => onChange({ name: e.target.value })} className={input} />
          </label>
          <label className="flex flex-col text-sm">
            <span className="text-muted">Från</span>
            <select value={period.fromMonth ?? ""} onChange={(e) => onChange({ fromMonth: e.target.value })} className={input}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m, true)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-sm">
            <span className="text-muted">Till och med</span>
            <select value={period.toMonth ?? ""} onChange={(e) => onChange({ toMonth: e.target.value })} className={input}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m, true)}
                </option>
              ))}
            </select>
          </label>
          {onRemove && (
            <button type="button" onClick={onRemove} className="min-h-11 px-2 text-sm font-semibold text-danger underline">
              Ta bort
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Träningsdagar, ${period.name}`}>
        {WEEKDAYS.map((d) => {
          const on = period.weekdays.includes(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(d)}
              className={`min-h-11 min-w-11 rounded-lg border px-2 text-sm font-semibold ${
                on ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:bg-surface-muted"
              }`}
            >
              {WEEKDAY_SHORT[d]}
            </button>
          );
        })}
        <span className="ml-auto pl-1 text-sm font-semibold tabular-nums">
          {count ? `${count} ${count === 1 ? "gång" : "gånger"} i veckan` : ""}
        </span>
      </div>
      {period.weekdays.length === 0 && (
        <label className="flex items-center gap-2 text-sm text-muted">
          Inga fasta dagar? Antal gånger i veckan:
          <input
            type="number"
            min={1}
            max={14}
            value={period.perWeek ?? ""}
            onChange={(e) => onChange({ perWeek: e.target.value ? Number(e.target.value) : null })}
            className={`${input} w-16`}
          />
        </label>
      )}
    </div>
  );
}
