"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type DecisionStatus, kronor, MONTHS_SHORT, monthName, shortDate, STATUS_LABELS } from "@/lib/board/model";
import {
  type BudgetStart,
  DECISION_CHOICE_LABELS,
  type DecisionChoice,
  GOAL_NEXT_LABELS,
  GOAL_OUTCOME_LABELS,
  type GoalNext,
  type GoalOutcome,
} from "@/lib/board/year";
import { startBoardYear } from "../actions";
import { buttonPrimary, buttonQuiet, field } from "../ui";

export type WizardData = {
  clubId: string;
  year: number;
  label: string;
  previousLabel: string;
  startMonth: number;
  /** The year began by itself and everything open followed along; this is the review afterwards. */
  startedByItself: boolean;
  decisions: {
    id: string;
    text: string;
    owner: string | null;
    dueOn: string | null;
    status: DecisionStatus;
    late: boolean;
    meetingOn: string | null;
  }[];
  doneLastYear: number;
  calendar: { title: string; month: number; day: number | null; kind: "board" | "finance"; note: string | null }[];
  meetings: string[];
  meetingTime: string | null;
  meetingPlace: string | null;
  goals: { id: string; teamId: string; team: string; text: string }[];
  teams: { id: string; name: string }[];
  budget: { income: number; expense: number; incomeActual: number; expenseActual: number } | null;
  hasNextBudget: boolean;
};

type Item = WizardData["calendar"][number] & { key: string; keep: boolean; fresh: boolean };

const STEPS = ["Beslut", "Årshjul och möten", "Mål och budget", "Klart"] as const;

const box = "card flex flex-col p-5";
const choiceOn: Record<string, string> = {
  carry: "bg-surface text-primary-ink shadow-sm",
  keep: "bg-surface text-primary-ink shadow-sm",
  reached: "bg-surface text-primary-ink shadow-sm",
  done: "bg-surface text-primary-ink shadow-sm",
  drop: "bg-surface text-danger shadow-sm",
  remove: "bg-surface text-danger shadow-sm",
  missed: "bg-surface text-danger shadow-sm",
  end: "bg-surface shadow-sm",
  rewrite: "bg-surface shadow-sm",
  partly: "bg-surface shadow-sm",
};

/** A row of choices where one is on, like the board's status buttons. */
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-xl bg-surface-muted p-0.5">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`min-h-8 rounded-[10px] px-2.5 text-xs font-semibold whitespace-nowrap ${value === v ? choiceOn[v] : "text-muted hover:text-foreground"}`}
        >
          {text}
        </button>
      ))}
    </span>
  );
}

export function StartBoardYearWizard({ data }: { data: WizardData }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Step 1: every open decision follows along unless the board says otherwise.
  const [choices, setChoices] = useState<Record<string, DecisionChoice>>(() => Object.fromEntries(data.decisions.map((d) => [d.id, "carry"])));
  const [dues, setDues] = useState<Record<string, string>>({});

  // Step 2: last year's wheel, each kept unless removed, and new ones.
  const [items, setItems] = useState<Item[]>(() => data.calendar.map((c, i) => ({ ...c, key: `c${i}`, keep: true, fresh: false })));
  const [draft, setDraft] = useState({ title: "", month: data.startMonth, day: "" });
  const [meetingDays, setMeetingDays] = useState<Set<string>>(() => new Set(data.meetings));
  const [noMeetings, setNoMeetings] = useState(data.meetings.length === 0);
  const [time, setTime] = useState(data.meetingTime ?? "18:30");
  const [place, setPlace] = useState(data.meetingPlace ?? "");

  // Step 3: how each goal went and what happens with it.
  const [outcomes, setOutcomes] = useState<Record<string, GoalOutcome>>({});
  const [nexts, setNexts] = useState<Record<string, GoalNext>>(() => Object.fromEntries(data.goals.map((g) => [g.id, "keep"])));
  const [rewrites, setRewrites] = useState<Record<string, string>>({});
  const [newGoals, setNewGoals] = useState<{ teamId: string; text: string }[]>([]);
  const [budgetStart, setBudgetStart] = useState<BudgetStart>(data.budget ? "same" : "template");

  const count = (c: DecisionChoice) => data.decisions.filter((d) => choices[d.id] === c).length;
  const keptItems = items.filter((i) => i.keep);
  const chosenMeetings = noMeetings ? [] : data.meetings.filter((d) => meetingDays.has(d));
  const goalCount = (n: GoalNext) => data.goals.filter((g) => nexts[g.id] === n).length;

  function finish() {
    setError(null);
    start(async () => {
      const result = await startBoardYear(data.clubId, {
        year: data.year,
        decisions: data.decisions.map((d) => ({ id: d.id, action: choices[d.id] ?? "carry", dueOn: dues[d.id] || null })),
        calendar: keptItems.map(({ title, month, day, kind, note }) => ({ title, month, day, kind, note })),
        meetings: chosenMeetings,
        meetingTime: time || null,
        meetingPlace: place || null,
        goals: data.goals.map((g) => ({
          id: g.id,
          teamId: g.teamId,
          text: g.text,
          outcome: outcomes[g.id] ?? null,
          next: nexts[g.id] ?? "keep",
          rewrite: rewrites[g.id] ?? null,
        })),
        newGoals: newGoals.filter((g) => g.text.trim()),
        budget: data.hasNextBudget ? "none" : budgetStart,
      }).catch(() => ({ ok: false, message: "Det gick inte att spara. Försök igen." }));
      if (!result.ok) setError(result.message ?? "Det gick inte att spara.");
      else router.push(`/klubb/${data.clubId}/styrelse/beslut`);
    });
  }

  const nav = (
    <div className="mt-auto flex flex-wrap justify-end gap-2 pt-4">
      {step > 0 && (
        <button type="button" className={buttonQuiet} onClick={() => setStep(step - 1)}>
          ← Tillbaka
        </button>
      )}
      {step < STEPS.length - 1 ? (
        <button type="button" className={buttonPrimary} onClick={() => setStep(step + 1)}>
          Nästa: {STEPS[step + 1]} →
        </button>
      ) : (
        <button type="button" className={buttonPrimary} disabled={pending} onClick={finish}>
          {pending ? "Sparar …" : data.startedByItself ? `Spara genomgången av ${data.label}` : `Starta styrelseåret ${data.label}`}
        </button>
      )}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <h2 className="text-xl font-semibold">
            {data.startedByItself ? `Gå igenom styrelseåret ${data.label}` : `Starta styrelseåret ${data.label}`}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {data.startedByItself
              ? `Året började av sig självt och allt öppet följde med. Välj nu vad som ska med och vad som är nytt.`
              : `Gå igenom vad som följer med från ${data.previousLabel}. Inget tas bort, ${data.previousLabel} går alltid att läsa.`}
          </p>
        </div>
        <ol className="ml-auto flex flex-wrap gap-1.5" aria-label="Steg">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => setStep(i)}
                aria-current={i === step ? "step" : undefined}
                className={`inline-flex min-h-9 items-center gap-2 rounded-full border border-border py-1 pr-3 pl-1 text-sm ${i === step ? "bg-surface font-semibold" : "bg-surface/60 text-muted"}`}
              >
                <span
                  className={`num grid size-6 place-items-center rounded-full text-xs ${i === step ? "bg-primary text-on-primary" : i < step ? "bg-tile text-primary-ink" : "bg-surface-muted"}`}
                >
                  {i < step ? "✓" : i + 1}
                </span>
                {s}
              </button>
            </li>
          ))}
        </ol>
      </div>

      {step === 0 && (
        <div className="grid flex-1 gap-4 lg:grid-cols-[1fr_22rem]">
          <section className={box} aria-labelledby="s1">
            <h3 id="s1" className="font-semibold">
              Öppna beslut från {data.previousLabel}
            </h3>
            <p className="mt-1 text-sm text-muted">
              Välj för varje beslut om det följer med till {data.label}, är klart eller läggs ner. Det som följer med får märket ”från {data.previousLabel}” i Beslut.
            </p>
            {data.decisions.length === 0 ? (
              <p className="mt-6 text-sm text-muted">Inga öppna beslut. Allt från {data.previousLabel} är klart.</p>
            ) : (
              <ul className="mt-3 flex flex-col">
                {data.decisions.map((d, i) => (
                  <li key={d.id} className={`grid gap-2 py-3 sm:grid-cols-[1fr_9rem_auto] sm:items-center ${i ? "border-t border-border" : ""}`}>
                    <div className="min-w-0 text-sm">
                      <p>{d.text}</p>
                      <p className="text-xs text-muted">
                        {[d.owner, d.meetingOn ? `möte ${shortDate(d.meetingOn)}` : null, d.late ? STATUS_LABELS.late : STATUS_LABELS[d.status]]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <label className="text-xs text-muted">
                      <span className="sr-only">Senast</span>
                      <input
                        type="date"
                        value={dues[d.id] ?? d.dueOn ?? ""}
                        disabled={choices[d.id] !== "carry"}
                        onChange={(e) => setDues({ ...dues, [d.id]: e.target.value })}
                        className={`${field} num disabled:opacity-50`}
                      />
                    </label>
                    <Choice
                      label={`Vad händer med ”${d.text}”?`}
                      value={choices[d.id] ?? "carry"}
                      options={(["carry", "done", "drop"] as DecisionChoice[]).map((c) => [c, DECISION_CHOICE_LABELS[c]])}
                      onChange={(v) => setChoices({ ...choices, [d.id]: v })}
                    />
                  </li>
                ))}
              </ul>
            )}
            {nav}
          </section>
          <aside className="flex flex-col gap-4">
            <section className={`${box} flex-1`} aria-label={`Till ${data.label}`}>
              <h3 className="font-semibold">Till {data.label}</h3>
              <dl className="mt-2 text-sm">
                {(["carry", "done", "drop"] as DecisionChoice[]).map((c) => (
                  <div key={c} className="flex justify-between border-b border-border py-3">
                    <dt>{DECISION_CHOICE_LABELS[c]}</dt>
                    <dd className="num text-lg">{count(c)}</dd>
                  </div>
                ))}
                <div className="flex justify-between py-3 text-muted">
                  <dt>Klara under {data.previousLabel}</dt>
                  <dd className="num">{data.doneLastYear}</dd>
                </div>
              </dl>
            </section>
            <p className="rounded-xl border border-border bg-surface p-3 text-xs text-muted">
              Beslut som läggs ner sparas med det märket under {data.previousLabel}, så det syns i efterhand vad som hände.
            </p>
          </aside>
        </div>
      )}

      {step === 1 && (
        <div className="grid flex-1 gap-4 lg:grid-cols-2">
          <section className={box} aria-labelledby="s2a">
            <h3 id="s2a" className="font-semibold">
              Årshjulet {data.label}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {data.label} får ett eget årshjul. Behåll eller ta bort förra årets punkter och lägg till nya. Det du ändrar här ändrar inte {data.previousLabel}.
            </p>
            <ul className="mt-2 flex flex-col">
              {items.map((it, i) => (
                <li key={it.key} className={`flex flex-wrap items-center gap-2 py-2 ${i ? "border-t border-border" : ""}`}>
                  <span className={`min-w-0 flex-1 text-sm ${it.keep ? "" : "text-muted line-through"}`}>
                    {it.title}
                    {it.fresh && <span className="ml-2 rounded-full bg-tile px-2 py-0.5 text-[11px] font-semibold text-primary-ink">Ny</span>}
                  </span>
                  <span className="num w-16 text-sm text-muted">{it.day ? `${it.day} ${MONTHS_SHORT[it.month - 1]}` : MONTHS_SHORT[it.month - 1]}</span>
                  <Choice
                    label={it.title}
                    value={it.keep ? "keep" : "remove"}
                    options={[
                      ["keep", "Behåll"],
                      ["remove", "Ta bort"],
                    ]}
                    onChange={(v) => setItems(items.map((x) => (x.key === it.key ? { ...x, keep: v === "keep" } : x)))}
                  />
                </li>
              ))}
            </ul>
            <form
              className="mt-3 grid grid-cols-[1fr_7rem_4rem_auto] items-end gap-2 border-t border-border pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.title.trim()) return;
                const day = Number(draft.day);
                setItems([
                  ...items,
                  { key: `n${items.length}`, title: draft.title.trim().slice(0, 80), month: draft.month, day: day >= 1 && day <= 31 ? day : null, kind: "board", note: null, keep: true, fresh: true },
                ]);
                setDraft({ ...draft, title: "", day: "" });
              }}
            >
              <label className="text-xs text-muted">
                Ny punkt för {data.label}
                <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={80} className={field} />
              </label>
              <label className="text-xs text-muted">
                Månad
                <select value={draft.month} onChange={(e) => setDraft({ ...draft, month: Number(e.target.value) })} className={field}>
                  {MONTHS_SHORT.map((_, i) => (
                    <option key={i} value={i + 1}>
                      {monthName(i + 1)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-muted">
                Dag
                <input value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value.replace(/\D/g, "").slice(0, 2) })} inputMode="numeric" className={field} />
              </label>
              <button className={buttonQuiet}>+ Lägg till</button>
            </form>
          </section>
          <section className={box} aria-labelledby="s2b">
            <h3 id="s2b" className="font-semibold">
              Mötesplan {data.label}
            </h3>
            {data.meetings.length === 0 ? (
              <p className="mt-1 text-sm text-muted">
                Det finns inga styrelsemöten från {data.previousLabel} att utgå från. Lägg in mötena under Möten när ni vet datumen.
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted">
                  Förslag utifrån hur ni träffades {data.previousLabel}: samma veckodag i samma vecka av månaden. Bocka ur det som inte passar.
                </p>
                <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {data.meetings.map((d) => (
                    <label key={d} className={`flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm ${noMeetings ? "opacity-50" : ""}`}>
                      <input
                        type="checkbox"
                        disabled={noMeetings}
                        checked={meetingDays.has(d)}
                        onChange={(e) => {
                          const next = new Set(meetingDays);
                          if (e.target.checked) next.add(d);
                          else next.delete(d);
                          setMeetingDays(next);
                        }}
                      />
                      Styrelsemöte <span className="num ml-auto">{shortDate(d)}</span>
                    </label>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-[7rem_1fr] gap-2">
                  <label className="text-xs text-muted">
                    Tid
                    <input type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={noMeetings} className={field} />
                  </label>
                  <label className="text-xs text-muted">
                    Plats
                    <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={80} disabled={noMeetings} className={field} />
                  </label>
                </div>
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={noMeetings} onChange={(e) => setNoMeetings(e.target.checked)} /> Lägg inte in några möten nu
                </label>
              </>
            )}
            <dl className="mt-4 text-sm">
              <div className="flex justify-between border-t border-border py-2.5">
                <dt>Punkter i årshjulet</dt>
                <dd className="num">{keptItems.length}</dd>
              </div>
              <div className="flex justify-between border-t border-border py-2.5">
                <dt>Möten som läggs in</dt>
                <dd className="num">{chosenMeetings.length}</dd>
              </div>
            </dl>
            {nav}
          </section>
        </div>
      )}

      {step === 2 && (
        <div className="grid flex-1 gap-4 lg:grid-cols-[1fr_22rem]">
          <section className={box} aria-labelledby="s3a">
            <h3 id="s3a" className="font-semibold">
              Styrelsens mål
            </h3>
            <p className="mt-1 text-sm text-muted">
              Målen i Identitet gällde {data.previousLabel}. Ange hur det gick, och om målet ska behållas, skrivas om för {data.label} eller avslutas. Hur det gick sparas under {data.previousLabel}.
            </p>
            {data.goals.length === 0 && <p className="mt-4 text-sm text-muted">Styrelsen har inga mål i Identitet ännu.</p>}
            <ul className="mt-2 flex flex-col">
              {data.goals.map((g, i) => (
                <li key={g.id} className={`grid gap-2 py-3 md:grid-cols-[1fr_auto_auto] md:items-start ${i ? "border-t border-border" : ""}`}>
                  <p className="text-sm">
                    {g.text}
                    {data.teams.length > 1 && <span className="block text-xs text-muted">{g.team}</span>}
                  </p>
                  <Choice
                    label={`Hur gick det med ”${g.text}”?`}
                    value={outcomes[g.id] ?? null}
                    options={(["reached", "partly", "missed"] as GoalOutcome[]).map((o) => [o, GOAL_OUTCOME_LABELS[o]])}
                    onChange={(v) => setOutcomes({ ...outcomes, [g.id]: v })}
                  />
                  <div className="flex flex-col gap-1.5">
                    <Choice
                      label={`Vad händer med ”${g.text}” ${data.label}?`}
                      value={nexts[g.id] ?? "keep"}
                      options={(["keep", "rewrite", "end"] as GoalNext[]).map((n) => [n, GOAL_NEXT_LABELS[n]])}
                      onChange={(v) => setNexts({ ...nexts, [g.id]: v })}
                    />
                    {nexts[g.id] === "rewrite" && (
                      <input
                        aria-label={`Nytt mål i stället för ”${g.text}”`}
                        value={rewrites[g.id] ?? g.text}
                        onChange={(e) => setRewrites({ ...rewrites, [g.id]: e.target.value })}
                        maxLength={500}
                        className={field}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {newGoals.map((g, i) => (
              <div key={i} className="mt-2 flex gap-2">
                <input
                  aria-label={`Nytt mål ${i + 1}`}
                  value={g.text}
                  placeholder={`Mål för ${data.label}`}
                  onChange={(e) => setNewGoals(newGoals.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                  maxLength={500}
                  className={field}
                />
                {data.teams.length > 1 && (
                  <select
                    aria-label="Lag"
                    value={g.teamId}
                    onChange={(e) => setNewGoals(newGoals.map((x, j) => (j === i ? { ...x, teamId: e.target.value } : x)))}
                    className={`${field} w-40`}
                  >
                    {data.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
            {data.teams.length > 0 && (
              <button
                type="button"
                className="mt-2 self-start text-sm font-semibold text-primary-ink hover:underline"
                onClick={() => setNewGoals([...newGoals, { teamId: data.teams[0].id, text: "" }])}
              >
                + Nytt mål för {data.label}
              </button>
            )}
            {nav}
          </section>
          <section className={box} aria-labelledby="s3b">
            <h3 id="s3b" className="font-semibold">
              Budget {data.label}
            </h3>
            {data.hasNextBudget ? (
              <p className="mt-1 text-sm text-muted">Budgeten för {data.label} är redan påbörjad i Ekonomi och lämnas som den är.</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted">Vad ska budgeten börja med?</p>
                <div role="radiogroup" aria-label="Budgeten börjar med" className="mt-3 flex flex-col gap-2">
                  {(
                    [
                      ["same", `Samma rader och belopp som ${data.previousLabel}`, "Ändra sedan det som blir annorlunda."],
                      ["rows", "Samma rader, tomma belopp", null],
                      ["template", "Börja från mallen", "De rader en förening brukar ha."],
                    ] as [BudgetStart, string, string | null][]
                  )
                    .filter(([v]) => data.budget || v === "template")
                    .map(([v, title, hint]) => (
                      <label key={v} className={`flex cursor-pointer gap-2 rounded-xl border p-3 text-sm ${budgetStart === v ? "border-primary ring-1 ring-primary" : "border-border"}`}>
                        <input type="radio" name="budget" checked={budgetStart === v} onChange={() => setBudgetStart(v)} />
                        <span>
                          <span className="font-semibold">{title}</span>
                          {hint && <span className="block text-xs text-muted">{hint}</span>}
                        </span>
                      </label>
                    ))}
                </div>
              </>
            )}
            {data.budget && (
              <table className="mt-4 w-full text-sm">
                <thead>
                  <tr className="text-xs text-muted">
                    <th className="pb-1 text-left font-medium" />
                    <th className="pb-1 text-right font-medium">{data.previousLabel} budget</th>
                    <th className="pb-1 text-right font-medium">{data.previousLabel} utfall</th>
                  </tr>
                </thead>
                <tbody className="num">
                  <tr className="border-t border-border">
                    <td className="py-2 font-sans">Intäkter</td>
                    <td className="text-right">{kronor(data.budget.income)}</td>
                    <td className="text-right">{kronor(data.budget.incomeActual)}</td>
                  </tr>
                  <tr className="border-t border-border">
                    <td className="py-2 font-sans">Kostnader</td>
                    <td className="text-right">{kronor(data.budget.expense)}</td>
                    <td className="text-right">{kronor(data.budget.expenseActual)}</td>
                  </tr>
                  <tr className="border-t border-border font-semibold">
                    <td className="py-2 font-sans">Resultat</td>
                    <td className="text-right">{kronor(data.budget.income - data.budget.expense, { sign: true })}</td>
                    <td className="text-right">{kronor(data.budget.incomeActual - data.budget.expenseActual, { sign: true })}</td>
                  </tr>
                </tbody>
              </table>
            )}
            <p className="mt-auto rounded-xl border border-border bg-surface p-3 text-xs text-muted">
              Poster och kvitton stannar på {data.previousLabel}. Den budgeten låses inte, så sena kvitton kan läggas in.
            </p>
          </section>
        </div>
      )}

      {step === 3 && (
        <section className={`${box} flex-1`} aria-labelledby="s4">
          <h3 id="s4" className="font-semibold">
            Så blir {data.label}
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Summary title="Beslut" lines={[`${count("carry")} följer med`, `${count("done")} klara`, `${count("drop")} läggs ner`]} />
            <Summary
              title="Årshjul"
              lines={[`${keptItems.filter((i) => !i.fresh).length} punkter följer med`, `${keptItems.filter((i) => i.fresh).length} nya`, `${items.length - keptItems.length} tas bort`]}
            />
            <Summary title="Möten" lines={[chosenMeetings.length ? `${chosenMeetings.length} styrelsemöten läggs in` : "Inga möten läggs in nu", chosenMeetings.length ? `${time}${place ? `, ${place}` : ""}` : ""]} />
            <Summary
              title="Mål och budget"
              lines={[
                `${goalCount("keep")} mål behålls, ${goalCount("rewrite")} skrivs om, ${goalCount("end")} avslutas`,
                newGoals.filter((g) => g.text.trim()).length ? `${newGoals.filter((g) => g.text.trim()).length} nya mål` : "",
                data.hasNextBudget
                  ? "Budgeten är redan påbörjad"
                  : budgetStart === "same"
                    ? `Budget: samma som ${data.previousLabel}`
                    : budgetStart === "rows"
                      ? "Budget: samma rader, tomma belopp"
                      : "Budget: från mallen",
              ]}
            />
          </div>
          <p className="mt-4 text-sm text-muted">
            Inget raderas. {data.previousLabel} går att öppna i årsväljaren uppe till höger, med möten, beslut och Året i korthet.
          </p>
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          {nav}
        </section>
      )}
    </div>
  );
}

function Summary({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="font-semibold">{title}</p>
      <ul className="mt-2 flex flex-col gap-1 text-sm text-muted">
        {lines.filter(Boolean).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}
