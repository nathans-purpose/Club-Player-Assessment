import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadBoardYear, loadBudget, loadDecisions, loadMeetings, requireBoard } from "@/lib/board/data";
import { budgetTotals, kronor, shortDate } from "@/lib/board/model";
import { boardYearLabel, boardYearRange, GOAL_OUTCOME_LABELS, type GoalOutcome, isGoalOutcome } from "@/lib/board/year";
import { t } from "@/lib/i18n";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Året i korthet – Styrelse – ${APP_NAME}` };

const OUTCOME_TONES: Record<GoalOutcome, string> = {
  reached: "bg-[color-mix(in_srgb,var(--scale-high)_30%,var(--surface))] text-primary-ink",
  partly: "bg-[color-mix(in_srgb,var(--scale-mid)_32%,var(--surface))] text-[#6b5310] dark:text-[#f1d48a]",
  missed: "bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] text-danger",
};

// Året i korthet: one board year at a glance, the current one so far or an
// earlier one as it ended. A base for the annual report (verksamhetsberättelse).
export default function YearSummaryPage({ params }: PageProps<"/klubb/[clubId]/styrelse/aret">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <YearSummary params={params} />
    </Suspense>
  );
}

async function YearSummary({ params }: Pick<PageProps<"/klubb/[clubId]/styrelse/aret">, "params">) {
  const { clubId } = await params;
  return <YearSummaryKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function YearSummaryKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const { supabase, access } = await requireBoard(clubId);
  const year = await loadBoardYear(clubId);
  const range = boardYearRange(year.viewed, year.startMonth);
  const label = (y: number) => boardYearLabel(y, year.startMonth);
  const today = new Date().toISOString().slice(0, 10);
  const [meetings, decisions, budget, { data: reviews }] = await Promise.all([
    loadMeetings(supabase, clubId),
    loadDecisions(supabase, clubId, { year: year.viewed, past: true }),
    access.finance ? loadBudget(supabase, clubId, year.viewed, today, year.startMonth) : null,
    // The goals' review is the board's alone, like the hidden goals themselves.
    access.board
      ? supabase.from("board_goal_reviews").select("id, text, outcome, next").eq("club_id", clubId).eq("year", year.viewed).order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  const held = meetings.filter((m) => m.heldOn >= range.from && m.heldOn <= range.to && m.heldOn <= today);
  const own = decisions;
  const done = own.filter((d) => d.status === "done" && d.year === year.viewed);
  const movedOn = own.filter((d) => d.year > year.viewed);
  const dropped = own.filter((d) => d.dropped);
  const openNow = own.filter((d) => d.year === year.viewed && d.status !== "done" && !d.dropped);
  const totals = budget && budget.lines.length ? budgetTotals(budget.lines) : null;
  const result = totals ? totals.income - totals.expense : null;
  const minutesMissing = held.filter((m) => !m.minutesDone);

  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby="summary" className="card flex flex-col p-5">
        <h2 id="summary" className="font-semibold">
          {t("board.summary.title", "Året i korthet, {year}").replace("{year}", label(year.viewed))}
          {!year.past && <span className="ml-2 text-sm font-normal text-muted">{t("board.summary.soFar", "hittills")}</span>}
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Fact value={String(held.length)} label={t("board.summary.meetings", "möten")} />
          <Fact value={String(own.length)} label={t("board.summary.decisions", "beslut")} />
          <Fact
            value={String(done.length)}
            label={
              year.past
                ? t("board.summary.doneMoved", "klara, {n} följde med till {year}").replace("{n}", String(movedOn.length)).replace("{year}", label(year.viewed + 1))
                : t("board.summary.doneOpen", "klara, {n} öppna").replace("{n}", String(openNow.length))
            }
          />
          {result !== null ? (
            <Fact value={kronor(result, { sign: true })} label={t("board.summary.result", "i resultat")} tone={result >= 0 ? "text-primary-ink" : "text-danger"} />
          ) : (
            <Fact value="–" label={access.finance ? t("board.summary.noBudget", "ingen budget") : t("board.summary.financeHidden", "ekonomin visas för styrelsen")} />
          )}
        </dl>

        {access.board && (
          <>
            <h3 className="mt-6 mb-1 text-xs font-medium text-muted">{t("board.summary.goals", "Styrelsens mål {year}").replace("{year}", label(year.viewed))}</h3>
            {(reviews ?? []).length === 0 ? (
              <p className="text-sm text-muted">
                {year.past
                  ? t("board.summary.noGoals", "Inga mål gicks igenom vid årsskiftet.")
                  : t("board.summary.goalsLater", "Hur målen gick anger ni när nästa år startas.")}
              </p>
            ) : (
              <ul className="flex flex-col">
                {(reviews ?? []).map((r, i) => (
                  <li key={r.id as string} className={`flex items-center justify-between gap-3 py-2 text-sm ${i ? "border-t border-border" : ""}`}>
                    <span>{r.text as string}</span>
                    {isGoalOutcome(r.outcome) && (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${OUTCOME_TONES[r.outcome]}`}>{GOAL_OUTCOME_LABELS[r.outcome]}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {dropped.length > 0 && (
          <>
            <h3 className="mt-6 mb-1 text-xs font-medium text-muted">{t("board.summary.dropped", "Beslut som lades ner")}</h3>
            <ul className="flex flex-col">
              {dropped.map((d, i) => (
                <li key={d.id} className={`flex justify-between gap-3 py-2 text-sm ${i ? "border-t border-border" : ""}`}>
                  <span>{d.text}</span>
                  <span className="text-xs text-muted">{t("board.summary.atYearEnd", "vid årsskiftet")}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="held" className="card flex flex-col p-5">
        <h2 id="held" className="font-semibold">
          {t("board.summary.held", "Hållna möten")}
        </h2>
        {held.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("board.summary.noMeetings", "Inga möten hållna ännu.")}</p>
        ) : (
          <ul className="mt-2 flex flex-col">
            {held
              .sort((a, b) => a.heldOn.localeCompare(b.heldOn))
              .map((m, i) => (
                <li key={m.id} className={`flex items-center justify-between gap-2 py-2 text-sm ${i ? "border-t border-border" : ""}`}>
                  <span>
                    <span className="num mr-2 inline-block w-14">{shortDate(m.heldOn, today)}</span>
                    {m.title}
                  </span>
                  {!m.minutesDone && <span className="text-xs font-semibold text-[#6b5310] dark:text-[#f1d48a]">{t("board.summary.noMinutes", "protokoll ej klart")}</span>}
                </li>
              ))}
          </ul>
        )}
        {minutesMissing.length > 0 && (
          <p className="mt-auto pt-3 text-xs text-muted">
            {t("board.summary.minutesHint", "Protokoll kan skrivas klart under Möten, även efter årsskiftet.")}
          </p>
        )}
      </section>
    </div>
  );
}

function Fact({ value, label, tone }: { value: string; label: string; tone?: string }) {
  return (
    <div className="flex flex-col-reverse gap-1.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num text-3xl leading-none ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}
