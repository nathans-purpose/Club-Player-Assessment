import Link from "next/link";
import type { ReactNode } from "react";
import type { AttributeKey, Importance, PositionGroup } from "@/lib/playing-idea/attributes";
import { ATTRIBUTES, POSITION_GROUP_LABELS, POSITION_GROUPS } from "@/lib/playing-idea/attributes";
import { DEFAULT_FORMATION, findTacticalRole, FORMATIONS, isFormation, SLOT_SHORT } from "@/lib/playing-idea/formations";
import { kronor } from "@/lib/board/model";
import { effectiveValue, FORMATION_IN, FORMATION_OUT, NOT_CHOSEN, QUESTIONS, roleKey, type Answers } from "@/lib/playing-idea/questions";

// The pieces of Identitet's overview: one tile per part, showing what has been
// chosen at a glance. Editing happens on the part's own page, reached from
// "Din del"; a tile only says who fills it in.

/** A tile of the overview: small heading, who fills it in, and a link to the part's page. */
export function IdeaTile({
  title,
  owner,
  href,
  mine,
  className = "",
  children,
}: {
  title: string;
  /** Who fills it in, e.g. "Styrelsen". */
  owner: string;
  href: string;
  /** The member fills in this part: the link says Ändra instead of Visa. */
  mine: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`card card-glow flex min-w-0 flex-col gap-3 p-4 short:gap-2 short:p-3 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          <span className="truncate text-xs text-muted">{owner}</span>
        </div>
        <Link
          href={href}
          aria-label={`${mine ? "Ändra" : "Visa"} ${title.toLowerCase()}`}
          className="-my-2 -mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-[13px] font-medium text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          {mine ? <PencilIcon /> : null}
          {mine ? "Ändra" : "Visa"}
        </Link>
      </div>
      <div className="flex flex-1 flex-col gap-2">{children}</div>
    </section>
  );
}

/** "Inte ifyllt ännu", with who fills it in, or a button for the one who does. */
export function EmptyPart({ owner, href, mine }: { owner: string; href: string; mine: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2 text-sm text-muted">
      <p>{mine ? "Inte ifyllt ännu." : `Inte ifyllt ännu. ${owner} fyller i.`}</p>
      {mine && (
        <Link
          href={href}
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          Fyll i
        </Link>
      )}
    </div>
  );
}

/** Answers as short label–value rows. */
export function AnswerRows({ keys, answers }: { keys: string[]; answers: Answers }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm short:gap-y-1">
      {keys.map((key) => {
        const q = QUESTIONS[key];
        const value = q && effectiveValue(q, answers);
        const label = q?.options.find((o) => o.value === value)?.label;
        return (
          <div key={key} className="contents">
            <dt className="text-muted">{SHORT_LABELS[key] ?? q?.label}</dt>
            <dd className={`text-right font-medium ${label ? "" : "text-muted"}`}>{label ?? NOT_CHOSEN}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Shorter names for the overview's rows than the questions' own. */
const SHORT_LABELS: Record<string, string> = {
  "club_line.ambition": "Ambition",
  "squad.age_profile": "Ålder",
  "squad.recruitment": "Så fylls truppen",
  "squad.homegrown": "Egna produkter",
  "squad.depth": "Per position",
  "squad.size": "Storlek",
  "physical.intensity": "Intensitet",
  "physical.load": "Belastning",
  "game.style": "Med boll",
  "game.block": "Utan boll",
  "game.tempo": "Tempo",
  "game.line_height": "Backlinjen",
  "game.transition_attack": "Omställning",
  "game.set_piece_focus": "Fasta",
};

/**
 * A question's options as a row of steps with the chosen one lit, like a
 * slider: where the team sits between two ends (long ↔ short passing).
 */
export function OptionTrack({ questionKey, answers, label }: { questionKey: string; answers: Answers; label?: string }) {
  const q = QUESTIONS[questionKey];
  if (!q) return null;
  const value = effectiveValue(q, answers);
  const at = q.options.findIndex((o) => o.value === value);
  const name = label ?? SHORT_LABELS[questionKey] ?? q.label;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted">{name}</span>
        <span className={`truncate font-medium ${at < 0 ? "text-muted" : ""}`}>{at < 0 ? NOT_CHOSEN : q.options[at]!.label}</span>
      </div>
      <div
        role="img"
        aria-label={`${name}: ${at < 0 ? "inte valt" : `${q.options[at]!.label}, ${at + 1} av ${q.options.length}`}`}
        className="flex gap-1"
      >
        {q.options.map((o, i) => (
          <span
            key={o.value}
            title={o.label}
            className={`h-1.5 flex-1 rounded-full ${
              i === at ? "bg-primary" : at >= 0 && Math.abs(i - at) === 1 ? "bg-[color-mix(in_srgb,var(--primary)_28%,var(--surface-muted))]" : "bg-surface-muted"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

/** Only what has been chosen, as short labelled chips on one or two lines (Spelet). */
export function ChosenList({ keys, answers }: { keys: string[]; answers: Answers }) {
  const chosen = keys.flatMap((key) => {
    const q = QUESTIONS[key];
    const value = q && effectiveValue(q, answers);
    const label = q?.options.find((o) => o.value === value)?.label;
    return label ? [{ key, name: SHORT_LABELS[key] ?? q.label, label }] : [];
  });
  if (chosen.length === 0) return null;
  return (
    <dl className="flex flex-wrap gap-1.5 text-[13px]">
      {chosen.map((c) => (
        <div key={c.key} className="flex items-baseline gap-1.5 rounded-full bg-surface-muted px-2.5 py-1">
          <dt className="text-muted">{c.name}</dt>
          <dd className="font-medium">{c.label}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The formation with the ball on a small horizontal pitch, each slot named by its role. */
export function FormationPitch({ answers, children }: { answers: Answers; children?: ReactNode }) {
  const chosen = answers[FORMATION_IN];
  const picked = isFormation(chosen) ? chosen : undefined;
  // Without a chosen formation the pitch stays empty: nothing is preselected.
  const formation = picked ?? DEFAULT_FORMATION;
  const out = answers[FORMATION_OUT];
  const label = picked
    ? `${formation} med boll${isFormation(out) && out !== formation ? `, ${out} utan boll` : ""}`
    : `Formation: ${NOT_CHOSEN.toLowerCase()}`;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-sm">
        <span className={`num text-lg font-semibold ${picked ? "" : "text-muted"}`}>{picked ?? NOT_CHOSEN}</span>
        <span className="text-muted">{picked ? " med boll" : " formation"}</span>
        {isFormation(out) && out !== formation && (
          <>
            <span className="text-muted"> · </span>
            <span className="num font-semibold">{out}</span>
            <span className="text-muted"> utan</span>
          </>
        )}
      </p>
      {children}
      <div role="img" aria-label={label} className="relative min-h-36 flex-1 overflow-hidden rounded-xl bg-pitch">
        <svg viewBox="0 0 100 68" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <g fill="none" stroke="var(--pitch-line)" strokeWidth="1" className="[&>*]:[vector-effect:non-scaling-stroke]">
            <rect x="2" y="2" width="96" height="64" rx="0.5" />
            <line x1="50" y1="2" x2="50" y2="66" />
            <circle cx="50" cy="34" r="8" />
            <rect x="2" y="17" width="15" height="34" />
            <rect x="83" y="17" width="15" height="34" />
          </g>
        </svg>
        {picked && FORMATIONS[formation].map((slot) => {
          const role = findTacticalRole(slot.group, answers[roleKey(slot.key)]);
          return (
            <span
              key={slot.key}
              title={role ? `${slot.label}: ${role.name}` : slot.label}
              // Attack to the right: the slot's height up the pitch becomes the distance from the left.
              style={{ left: `${100 - slot.y}%`, top: `${slot.x}%` }}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-surface text-[10px] font-bold text-foreground shadow ring-2 ring-primary">
                {SLOT_SHORT[slot.key] ?? ""}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Low / normal / high answers as three-step bars. */
export function LevelBars({ keys, answers }: { keys: string[]; answers: Answers }) {
  return (
    <ul className="flex flex-col gap-2.5 short:gap-1.5">
      {keys.map((key) => (
        <li key={key}>
          <OptionTrack questionKey={key} answers={answers} label={SHORT_LABELS[key] ?? QUESTIONS[key]?.label} />
        </li>
      ))}
    </ul>
  );
}

/** Each position's most important attributes, the ones the players are assessed on first. */
export function ProfileList({ profile }: { profile: Record<PositionGroup, Partial<Record<AttributeKey, Importance>>> }) {
  return (
    <ul className="flex flex-1 flex-col justify-evenly gap-1.5 text-sm short:gap-1">
      {POSITION_GROUPS.map((group) => {
        const entries = Object.entries(profile[group]) as [AttributeKey, Importance][];
        const sorted = entries.sort((a, b) => b[1] - a[1]);
        const shown = sorted.slice(0, 4);
        return (
          <li key={group} className="flex min-w-0 items-center gap-2 max-sm:flex-wrap max-sm:gap-1">
            <span className="shrink-0 truncate text-muted max-sm:w-full sm:w-36 short:w-32">{POSITION_GROUP_LABELS[group]}</span>
            <span className="flex min-w-0 flex-1 flex-wrap gap-1">
              {shown.length === 0 && <span className="text-muted">–</span>}
              {shown.map(([key, importance]) => (
                <span
                  key={key}
                  className={`truncate rounded-full px-2 py-0.5 text-xs font-medium ${
                    importance === 3 ? "bg-[color-mix(in_srgb,var(--primary)_18%,var(--surface))] text-primary-ink" : "bg-surface-muted"
                  }`}
                >
                  {ATTRIBUTES[key].name}
                </span>
              ))}
            </span>
            {sorted.length > shown.length && <span className="shrink-0 text-xs text-muted">+{sorted.length - shown.length}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * This year's budget from the Ekonomi page: the result so far, and income and
 * costs against the budget as two bars. Filled in on Ekonomi, never here.
 */
export function BudgetSummary({
  clubId,
  year,
  totals,
  heading,
}: {
  clubId: string;
  year: number;
  totals: { income: number; incomeBudget: number; expense: number; expenseBudget: number; result: number; resultBudget: number } | null;
  /** Shown under Mål, so it needs a small heading of its own. */
  heading: boolean;
}) {
  const rows = totals
    ? [
        { key: "income", label: "Intäkter", actual: totals.income, budget: totals.incomeBudget },
        { key: "expense", label: "Kostnader", actual: totals.expense, budget: totals.expenseBudget },
      ]
    : [];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        {heading ? <h3 className="text-xs font-medium text-muted">Ekonomi {year}</h3> : <span className="text-xs text-muted">{year}</span>}
        <Link
          href={`/klubb/${clubId}/ekonomi`}
          className="-my-2 inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          Till Ekonomi <span aria-hidden="true">↗</span>
        </Link>
      </div>
      {!totals ? (
        <p className="text-sm text-muted">Ingen budget för {year} ännu.</p>
      ) : (
        <>
          <p className="text-sm">
            <span className={`num font-semibold ${totals.result >= 0 ? "text-primary-ink" : "text-danger"}`}>{kronor(totals.result, { sign: true })}</span>
            <span className="text-muted"> resultat · budget {kronor(totals.resultBudget, { sign: true })}</span>
          </p>
          {rows.map((r) => {
            const share = r.budget > 0 ? Math.min(r.actual / r.budget, 1) : 0;
            return (
              <div key={r.key} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2 text-[13px]">
                  <span className="text-muted">{r.label}</span>
                  <span className="num">
                    {kronor(r.actual)} <span className="text-muted">av {kronor(r.budget)}</span>
                  </span>
                </div>
                <div
                  role="img"
                  aria-label={`${r.label}: ${Math.round((r.budget > 0 ? r.actual / r.budget : 0) * 100)} procent av budget`}
                  className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
                >
                  <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

/** Free-text lines (goals, notes) as a short list. */
export function NoteLines({ notes, max = 3 }: { notes: { id: string; body: string; maxLevel?: 1 | 2 | null }[]; max?: number }) {
  const shown = notes.slice(0, max);
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {shown.map((n) => (
        <li key={n.id} className="flex gap-2">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
          <span className="line-clamp-2">
            {n.body}
            {n.maxLevel ? (
              <span className="ml-1.5 inline-flex translate-y-0.5 text-muted" title={n.maxLevel === 1 ? "Bara nivå 1 ser raden" : "Bara nivå 1 och 2 ser raden"}>
                <LockIcon />
                <span className="sr-only">{n.maxLevel === 1 ? "(bara nivå 1)" : "(bara nivå 1 och 2)"}</span>
              </span>
            ) : null}
          </span>
        </li>
      ))}
      {notes.length > shown.length && <li className="text-xs text-muted">+{notes.length - shown.length} till</li>}
    </ul>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
    </svg>
  );
}
