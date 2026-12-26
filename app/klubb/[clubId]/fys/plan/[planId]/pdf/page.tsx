import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PitchMiniMap, TrainingPitch } from "@/components/training-pitch";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { loadPlan } from "@/lib/training-plan/data";
import {
  areaLabel,
  FOCUS_COLORS,
  FOCUS_LABELS,
  FOCUSES,
  isPerson,
  isWholePitch,
  minutesByFocus,
  pad,
  partName,
  timeline,
  totalMinutes,
  viewOf,
  whenLabel,
} from "@/lib/training-plan/model";
import { shortName } from "@/lib/training-plan/teams";
import { PrintButton } from "../../../../styrelse/moten/[meetingId]/protokoll/print-button";

export const metadata: Metadata = { title: `Träningsplan, PDF – ${APP_NAME}` };

// The session as A4 pages lying down: first the whole session, then one page
// per part with the pitch and what to think about. Saved as a PDF from the
// browser's print dialog, like the board's minutes.
export default function PlanPdfPage({
  params,
}: PageProps<"/klubb/[clubId]/fys/plan/[planId]/pdf">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <PlanPdf params={params} />
    </Suspense>
  );
}

const page =
  "sheet mx-auto flex aspect-[297/210] w-full max-w-[60rem] flex-col gap-3 overflow-hidden bg-white p-[3.2%] text-[#14171a] shadow-xl print:aspect-auto print:h-[186mm] print:max-w-none print:p-0 print:shadow-none";

async function PlanPdf({
  params,
}: Pick<PageProps<"/klubb/[clubId]/fys/plan/[planId]/pdf">, "params">) {
  const { clubId, planId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const plan = await loadPlan(context.supabase, context.team.id, planId);
  if (!plan) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const names = Object.fromEntries(
    squad.map((p) => [p.id, shortName(p.fullName)]),
  );
  const parts = timeline(plan.parts);
  const total = totalMinutes(plan.parts);
  const byFocus = minutesByFocus(plan.parts);
  const present = squad.filter((p) => !plan.absent.includes(p.id)).length;
  const pages = parts.length + 1;

  const head = (n: number) => (
    <div className="flex items-center gap-2 border-b-2 border-[#1f5c3a] pb-2 text-sm">
      <span className="font-semibold">{context.club.name}</span>
      <span className="text-[#5a6169]">
        · Träning {whenLabel(plan).toLowerCase()}
      </span>
      <span className="ml-auto text-xs text-[#5a6169]">
        Sida {n} av {pages}
      </span>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 overflow-auto bg-[#e3e8e5] print:static print:bg-white"
      data-testid="plan-pdf"
    >
      <style>{`@media print { @page { size: A4 landscape; margin: 12mm; } body * { visibility: hidden; } .sheets, .sheets * { visibility: visible; } .sheets { position: absolute; inset: 0 auto auto 0; width: 100%; } .sheet { break-after: page; } .sheet:last-child { break-after: auto; } }`}</style>
      <div className="mx-auto flex max-w-[60rem] flex-wrap items-center gap-2 px-4 pt-4 print:hidden">
        <Link
          href={`/klubb/${clubId}/fys/plan?pass=${plan.id}`}
          className="inline-flex min-h-11 items-center rounded-full bg-white px-4 font-medium text-[#14171a] shadow-sm"
        >
          ‹ Tillbaka
        </Link>
        <PrintButton
          label="Spara som PDF"
          className="inline-flex min-h-11 items-center rounded-full bg-[#1f5c3a] px-5 font-semibold text-white shadow-sm"
        />
      </div>
      <div className="sheets flex flex-col gap-6 px-4 py-6 print:gap-0 print:p-0">
        <section className={page}>
          {head(1)}
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold">
              {plan.title || "Träningspass"}
            </h1>
            <p className="text-sm text-[#5a6169]">
              {[`${total} min`, `${present} spelare`].join(" · ")}
            </p>
          </div>
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
            {parts.map((p) => (
              <i
                key={p.id}
                className="block h-full"
                style={{ flex: p.minutes, background: FOCUS_COLORS[p.focus] }}
              />
            ))}
          </div>
          <ol className="flex min-h-0 flex-1 flex-col">
            {parts.map((p, i) => (
              <li
                key={p.id}
                className="flex items-center gap-3 border-b border-black/10 py-1.5 last:border-0"
              >
                <span className="block h-[2.6rem] w-16 shrink-0 overflow-hidden rounded">
                  <TrainingPitch
                    view={{ x0: 0, y0: 0, x1: 105, y1: 68 }}
                    exercises={p.exercises}
                    labels={false}
                    decorative
                    className="h-full w-full"
                  />
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <b>
                    {i + 1}. {partName(p)}
                  </b>
                  <span className="block truncate text-[#5a6169]">
                    {p.exercises
                      .map((e) => e.points[0])
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span
                  className="w-14 text-xs font-semibold"
                  style={{ color: FOCUS_COLORS[p.focus] }}
                >
                  {FOCUS_LABELS[p.focus]}
                </span>
                <span className="w-14 text-right text-sm text-[#5a6169] tabular-nums">
                  {pad(p.from)}–{pad(p.to)}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex gap-4 text-xs">
            {FOCUSES.filter((f) => byFocus[f] > 0).map((f) => (
              <span key={f} className="flex items-center gap-1">
                <i
                  className="inline-block size-2.5 rounded-sm"
                  style={{ background: FOCUS_COLORS[f] }}
                />
                {FOCUS_LABELS[f]} {byFocus[f]} min
              </span>
            ))}
          </div>
        </section>

        {parts.map((p, i) => {
          const view = viewOf(p);
          return (
            <section key={p.id} className={page}>
              {head(i + 2)}
              <div className="flex min-h-0 flex-1 gap-4">
                <div className="relative min-h-0 flex-[1.5] overflow-hidden rounded-lg bg-[#2a6f43]">
                  <TrainingPitch
                    view={view}
                    exercises={p.exercises}
                    names={names}
                    className="absolute inset-0 h-full w-full"
                  />
                  {!isWholePitch(view) && (
                    <PitchMiniMap
                      exercises={p.exercises}
                      view={view}
                      className="absolute right-2 bottom-2 h-14 w-20 overflow-hidden rounded border-2 border-white"
                    />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
                  <p className="text-[#5a6169]">
                    Del {i + 1} · {pad(p.from)}–{pad(p.to)} min ·{" "}
                    <span
                      className="font-semibold"
                      style={{ color: FOCUS_COLORS[p.focus] }}
                    >
                      {FOCUS_LABELS[p.focus]}
                    </span>
                  </p>
                  {p.exercises.map((ex, j) => {
                    const people = ex.items.filter(isPerson).length;
                    return (
                      <div key={ex.id} className="flex flex-col gap-1">
                        <h2 className="text-lg leading-tight font-bold">
                          {p.exercises.length > 1
                            ? `${String.fromCharCode(65 + j)}. `
                            : ""}
                          {ex.name || "Övning"}
                        </h2>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                          <dt className="text-[#5a6169]">Yta</dt>
                          <dd className="text-right font-semibold">
                            {areaLabel(ex)}
                          </dd>
                          {(people || ex.players) && (
                            <>
                              <dt className="text-[#5a6169]">Spelare</dt>
                              <dd className="text-right font-semibold">
                                {people || ex.players}
                              </dd>
                            </>
                          )}
                          {ex.material && (
                            <>
                              <dt className="text-[#5a6169]">Material</dt>
                              <dd className="text-right font-semibold">
                                {ex.material}
                              </dd>
                            </>
                          )}
                        </dl>
                        {ex.points.length > 0 && (
                          <ul className="list-disc pl-4">
                            {ex.points.map((pt) => (
                              <li key={pt}>{pt}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
