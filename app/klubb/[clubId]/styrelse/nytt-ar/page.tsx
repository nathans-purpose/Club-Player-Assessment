import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadBoardYear, loadBudget, loadCalendarItems, loadDecisions, loadMeetings, loadMemberNames, requireBoard } from "@/lib/board/data";
import { budgetTotals, isOpen, longDate } from "@/lib/board/model";
import { boardYearLabel, boardYearRange, suggestMeetings, yearToReview } from "@/lib/board/year";
import { t } from "@/lib/i18n";
import { StartBoardYearWizard, type WizardData } from "./wizard";

export const metadata: Metadata = { title: `Starta styrelseåret – ${APP_NAME}` };

// Starta styrelseåret (TJ, 2026-12-24): the board goes through what follows
// from the year before and what is new. Decisions, the year wheel and the
// meetings, the goals and the budget, then a summary. Nothing is deleted.
export default function StartBoardYearPage({ params }: PageProps<"/klubb/[clubId]/styrelse/nytt-ar">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <StartBoardYear params={params} />
    </Suspense>
  );
}

async function StartBoardYear({ params }: Pick<PageProps<"/klubb/[clubId]/styrelse/nytt-ar">, "params">) {
  const { clubId } = await params;
  const { supabase } = await requireBoard(clubId, { boardOnly: true });
  const by = await loadBoardYear(clubId);
  const today = new Date().toISOString().slice(0, 10);
  const target = yearToReview(today, by.startMonth, { year: by.current, reviewed: by.reviewed });
  const label = (y: number) => boardYearLabel(y, by.startMonth);

  if (target === null) {
    const next = boardYearRange(by.current + 1, by.startMonth).from;
    const [y, m] = next.split("-").map(Number);
    const opens = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}-01`;
    return (
      <section className="card p-6">
        <h2 className="text-lg font-semibold">{t("board.newYear.notYet", "Styrelseåret {year} är redan genomgånget").replace("{year}", label(by.current))}</h2>
        <p className="mt-2 text-sm text-muted">
          {t("board.newYear.opens", "Genomgången inför {year} öppnar {date}, en månad innan året börjar.")
            .replace("{year}", label(by.current + 1))
            .replace("{date}", longDate(opens))}
        </p>
        <Link href={`/klubb/${clubId}/styrelse`} className="mt-4 inline-flex text-sm font-semibold text-primary-ink hover:underline">
          {t("board.newYear.back", "Tillbaka till Styrelse")}
        </Link>
      </section>
    );
  }

  const previous = target - 1;
  const prevRange = boardYearRange(previous, by.startMonth);
  const [all, meetings, people, ownItems, prevItems, budget, nextBudget, { data: teams }] = await Promise.all([
    loadDecisions(supabase, clubId),
    loadMeetings(supabase, clubId),
    loadMemberNames(supabase, clubId),
    loadCalendarItems(supabase, clubId, target),
    loadCalendarItems(supabase, clubId, previous),
    loadBudget(supabase, clubId, previous, today, by.startMonth),
    loadBudget(supabase, clubId, target, today, by.startMonth),
    supabase.from("teams").select("id, name").eq("club_id", clubId).order("sort_order").order("created_at"),
  ]);
  const teamIds = (teams ?? []).map((t) => t.id as string);
  const { data: goals } = teamIds.length
    ? await supabase.from("playing_idea_notes").select("id, team_id, body").in("team_id", teamIds).eq("part", "goals").order("sort_order").order("created_at")
    : { data: [] };
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  const meetingOf = new Map(meetings.map((m) => [m.id, m]));
  // Open decisions from before the new year, also those that already followed along by themselves.
  const open = all.filter((d) => isOpen(d) && (d.year < target || (d.carriedFrom !== null && d.carriedFrom < target)));
  const prevBoardMeetings = meetings.filter((m) => (m.kind === "board" || m.kind === "constituent") && m.heldOn >= prevRange.from && m.heldOn <= prevRange.to);
  const latest = [...prevBoardMeetings].sort((a, b) => b.heldOn.localeCompare(a.heldOn))[0];
  const totals = budgetTotals(budget.lines);

  const data: WizardData = {
    clubId,
    year: target,
    label: label(target),
    previousLabel: label(previous),
    startMonth: by.startMonth,
    startedByItself: target === by.current && !by.reviewed,
    decisions: open
      .map((d) => ({
        id: d.id,
        text: d.text,
        owner: d.ownerId ? (nameOf.get(d.ownerId) ?? null) : null,
        dueOn: d.dueOn,
        status: d.status,
        late: d.dueOn !== null && d.dueOn < today,
        meetingOn: d.meetingId ? (meetingOf.get(d.meetingId)?.heldOn ?? null) : null,
      }))
      .sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999")),
    doneLastYear: all.filter((d) => d.year === previous && d.status === "done").length,
    calendar: (ownItems.length ? ownItems : prevItems).map((i) => ({ title: i.title, month: i.month, day: i.day, kind: i.kind, note: i.note })),
    meetings: suggestMeetings(
      prevBoardMeetings.map((m) => m.heldOn),
      target,
      by.startMonth,
    ).filter((d) => !meetings.some((m) => m.heldOn === d)),
    meetingTime: latest?.startsAt ?? null,
    meetingPlace: latest?.place ?? null,
    goals: (goals ?? []).map((g) => ({
      id: g.id as string,
      teamId: g.team_id as string,
      team: ((teams ?? []).find((t) => t.id === g.team_id)?.name as string | undefined) ?? "",
      text: g.body as string,
    })),
    teams: (teams ?? []).map((t) => ({ id: t.id as string, name: t.name as string })),
    budget: budget.lines.length
      ? { income: totals.incomeBudget, expense: totals.expenseBudget, incomeActual: totals.income, expenseActual: totals.expense }
      : null,
    hasNextBudget: nextBudget.lines.length > 0,
    budgetRows: budget.lines.map(({ id, kind, name, budget: amount, actual }) => ({ id, kind, name, budget: amount, actual })),
  };
  return <StartBoardYearWizard data={data} />;
}
