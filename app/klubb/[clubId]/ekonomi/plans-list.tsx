import { Peek } from "@/components/peek";
import { type FinanceEntry, kronor, shortDate } from "@/lib/board/model";
import { describeEvery, type FinancePlan, planPayments, planStatus, type PlanStatus } from "@/lib/board/plans";
import { t } from "@/lib/i18n";
import { BookPayment, EndPlan } from "./plan-buttons";

// Återkommande under Poster (TJ, 2026-12-25): each recurring payment with how
// often it comes, how far it has come and what is next. A payment that is due
// is booked with one press; the row opens the plan's whole structure.

export function PlansList({ clubId, plans, entries, today }: { clubId: string; plans: FinancePlan[]; entries: FinanceEntry[]; today: string }) {
  const rows = plans
    .map((plan) => ({ plan, status: planStatus(plan, entries, today) }))
    .filter(({ plan, status }) => status.due.length > 0 || (status.next !== null && !(plan.endedOn && plan.endedOn < today)));
  if (rows.length === 0) return null;
  return (
    <section aria-label={t("board.finance.recurring", "Återkommande")} className="flex flex-col gap-1">
      <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">{t("board.finance.recurring", "Återkommande")}</h2>
      <ul className="flex flex-col text-sm">
        {rows.map(({ plan, status }) => {
          const firstDue = status.due[0];
          return (
            <li key={plan.id} className="flex items-center gap-2 border-t border-border py-1.5 first:border-t-0">
              <Peek
                label={`${plan.description}: ${t("board.finance.showPlan", "visa hela upplägget")}`}
                title={plan.description}
                closeLabel={t("common.close", "Stäng")}
                className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-1.5"
                detail={<PlanDetail clubId={clubId} plan={plan} status={status} today={today} />}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{plan.description}</span>
                  <span className="block truncate text-xs text-muted">
                    {plan.lineName} · {describeEvery(plan.everyUnit, plan.everyCount)} · {summary(plan, status)}
                  </span>
                </span>
                <span className="text-right text-xs">
                  {status.due.length > 0 ? (
                    <span className="font-semibold text-danger">
                      {status.due.length === 1
                        ? t("board.finance.dueOne", "Att bokföra")
                        : t("board.finance.dueMany", "{n} att bokföra").replace("{n}", String(status.due.length))}
                    </span>
                  ) : status.next ? (
                    <span className="text-muted">
                      {t("board.finance.next", "Nästa")} <span className="num">{shortDate(status.next.date, today)}</span>
                    </span>
                  ) : null}
                </span>
              </Peek>
              {firstDue && (
                <BookPayment
                  clubId={clubId}
                  planId={plan.id}
                  index={firstDue.index}
                  strong
                  label={`${t("board.finance.book", "Bokför")} ${kronor(firstDue.amount)}`}
                  aria={`${t("board.finance.book", "Bokför")} ${plan.description} ${firstDue.date}`}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function summary(plan: FinancePlan, status: PlanStatus) {
  const each = plan.parts ? `${kronor(status.total ?? 0)} i ${plan.parts.length} delar` : `${kronor(plan.amount ?? 0)} per gång`;
  const done = status.length === null ? `${status.booked.size} bokförda` : `${status.booked.size} av ${status.length} bokförda`;
  return `${each} · ${done}`;
}

/** The plan's structure: every payment with its date, amount and whether it is booked, due or still to come. */
function PlanDetail({ clubId, plan, status, today }: { clubId: string; plan: FinancePlan; status: PlanStatus; today: string }) {
  const until = plan.endedOn ?? "9999-12-31";
  const payments = planPayments(plan, plan.firstDate, until, status.length ?? Math.max(status.booked.size + status.due.length + 6, 12));
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="num grid grid-cols-3 gap-2 rounded-xl bg-surface-muted p-3 text-center">
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.howOften", "Hur ofta")}</dt>
          <dd className="font-sans font-semibold">{describeEvery(plan.everyUnit, plan.everyCount)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.booked", "Bokfört")}</dt>
          <dd className="font-semibold text-primary-ink">{kronor(status.paid)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">
            {status.total === null ? t("board.finance.untilFurther", "Tills vidare") : t("board.finance.total", "Totalt")}
          </dt>
          <dd className="font-semibold">{status.total === null ? `${kronor(plan.amount ?? 0)}/${t("board.finance.time", "gång")}` : kronor(status.total)}</dd>
        </div>
      </dl>
      <ol className="flex max-h-[45dvh] flex-col overflow-y-auto">
        {payments.map((p) => {
          const booked = status.booked.has(p.index);
          const due = !booked && p.date <= today;
          return (
            <li key={p.index} className="flex min-h-10 items-center gap-3 border-t border-border py-1.5 first:border-t-0">
              <span className="num w-6 shrink-0 text-xs text-muted">{p.index + 1}.</span>
              <span className="num w-20 shrink-0">{shortDate(p.date, today)}</span>
              <span className="num flex-1 text-right">{kronor(p.amount)}</span>
              <span className="w-28 shrink-0 text-right text-xs">
                {booked ? (
                  <span className="font-semibold text-primary-ink">{t("board.finance.isBooked", "Bokförd")}</span>
                ) : (
                  <BookPayment
                    clubId={clubId}
                    planId={plan.id}
                    index={p.index}
                    strong={due}
                    label={due ? t("board.finance.book", "Bokför") : t("board.finance.bookEarly", "Bokför nu")}
                    aria={`${t("board.finance.book", "Bokför")} ${plan.description} ${p.date}`}
                  />
                )}
              </span>
            </li>
          );
        })}
        {status.length === null && !plan.endedOn && (
          <li className="border-t border-border py-2 text-xs text-muted">{t("board.finance.andSoOn", "… och så vidare tills ni avslutar den.")}</li>
        )}
      </ol>
      {!plan.endedOn && (
        <div className="flex justify-end">
          <EndPlan clubId={clubId} planId={plan.id} description={plan.description} />
        </div>
      )}
    </div>
  );
}
