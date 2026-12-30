import Link from "next/link";
import { TrainingPitch } from "@/components/training-pitch";
import { t } from "@/lib/i18n";
import {
  FOCUS_COLORS,
  FOCUS_LABELS,
  FOCUSES,
  minutesByFocus,
  pad,
  timeline,
  totalMinutes,
  viewOf,
  whenLabel,
  type TrainingPlan,
} from "@/lib/training-plan/model";
import { Card, Empty, TileEmpty } from "./cards";
import { TileValue } from "./tile";

export type HomePlans = { coming: TrainingPlan[]; latest: TrainingPlan | null };

/**
 * Träningsplan on Hem (TJ, 2026-12-27): the next planned session with its
 * pitch, minutes and focus; with two places the sessions after it too.
 */
export function TrainingPlanCard({
  base,
  data,
  wide,
}: {
  base: string;
  data: HomePlans | null;
  wide: boolean;
}) {
  const next = data?.coming[0] ?? null;
  const shown = next ?? data?.latest ?? null;
  const later = data?.coming.slice(1, 5) ?? [];
  const href = `${base}/fys/plan`;
  return (
    <Card
      title={t("home.plan.title", "Träningsplan")}
      href={href}
      linkLabel={t("home.plan.link", "Alla pass")}
      icon="training"
      compact={
        next ? (
          <TileValue
            value={`${Number(next.heldOn.slice(8, 10))}/${Number(next.heldOn.slice(5, 7))}`}
            label={next.title || t("home.plan.tile", "nästa pass")}
          />
        ) : (
          <TileEmpty>
            {t("home.plan.tileNone", "Inget pass planerat")}
          </TileEmpty>
        )
      }
    >
      {!shown ? (
        <Empty>
          <Link
            href={href}
            className="font-medium text-primary-ink hover:underline"
          >
            {t("home.plan.none", "＋ Planera ett pass")}
          </Link>
        </Empty>
      ) : (
        <>
        <PhonePlan plan={shown} href={href} later={later} heading={next ? t("home.plan.next", "Nästa pass") : t("home.plan.latest", "Senaste passet")} />
        <div
          className={`flex min-h-0 flex-1 gap-3 max-sm:hidden ${wide ? "flex-row" : "flex-col"}`}
        >
          <PlanBlock
            plan={shown}
            href={`${href}?pass=${shown.id}`}
            heading={
              next
                ? t("home.plan.next", "Nästa pass")
                : t("home.plan.latest", "Senaste passet")
            }
            wide={wide}
          />
          {wide && (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
              <div className="flex min-h-0 flex-col gap-1">
                <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {t("home.plan.parts", "Delar")}
                </span>
                <ol className="flex min-h-0 flex-col">
                  {timeline(shown.parts).map((part, i) => (
                    <li
                      key={part.id}
                      className="flex min-h-7 items-center gap-2 border-b border-border text-sm last:border-b-0"
                    >
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: FOCUS_COLORS[part.focus] }}
                        aria-hidden
                      />
                      <span className="w-16 shrink-0 text-xs text-muted tabular-nums">
                        {pad(part.from)}–{pad(part.to)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {part.exercises
                          .map((e) => e.name)
                          .filter(Boolean)
                          .join(" + ") || `Del ${i + 1}`}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
              {later.length > 0 && (
                <div className="flex min-h-0 flex-col gap-1">
                  <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                    {t("home.plan.later", "Sedan")}
                  </span>
                  <ul className="flex min-h-0 flex-col">
                    {later.map((p) => (
                      <li
                        key={p.id}
                        className="border-b border-border last:border-b-0"
                      >
                        <Link
                          href={`${href}?pass=${p.id}`}
                          className="peek flex min-h-8 items-center gap-2 text-sm"
                        >
                          <span className="w-28 shrink-0 text-xs text-muted tabular-nums">
                            {whenLabel(p)}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {p.title ||
                              t("home.plan.untitled", "Pass utan namn")}
                          </span>
                          <span className="text-xs text-muted tabular-nums">
                            {totalMinutes(p.parts)} min
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        </>
      )}
    </Card>
  );
}

function PlanBlock({
  plan,
  href,
  heading,
  wide,
}: {
  plan: TrainingPlan;
  href: string;
  heading: string;
  wide: boolean;
}) {
  const parts = timeline(plan.parts);
  const first = parts[0];
  const total = totalMinutes(plan.parts);
  const byFocus = minutesByFocus(plan.parts);
  return (
    <Link
      href={href}
      className={`peek flex min-h-0 min-w-0 flex-col gap-1.5 rounded-xl ${wide ? "w-[46%] shrink-0" : "flex-1"}`}
    >
      <span className="block min-h-16 w-full flex-1 basis-0 overflow-hidden rounded-lg bg-[#1d5434]">
        <TrainingPitch
          view={viewOf(first ?? { exercises: [] })}
          exercises={first?.exercises ?? []}
          labels={false}
          decorative
          className="block h-full w-full"
        />
      </span>
      <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
        {heading}
      </span>
      <span className="truncate font-semibold">
        {plan.title || "Pass utan namn"}
      </span>
      <span className="text-xs text-muted tabular-nums">
        {whenLabel(plan)} · {total} min · {parts.length}{" "}
        {parts.length === 1 ? "del" : "delar"}
      </span>
      {total > 0 && (
        <span
          className="flex h-1.5 overflow-hidden rounded-full bg-surface-muted"
          role="img"
          aria-label={FOCUSES.filter((f) => byFocus[f])
            .map((f) => `${FOCUS_LABELS[f]} ${byFocus[f]} min`)
            .join(", ")}
        >
          {FOCUSES.map((f) =>
            byFocus[f] ? (
              <span
                key={f}
                style={{
                  width: `${(byFocus[f] / total) * 100}%`,
                  background: FOCUS_COLORS[f],
                }}
              />
            ) : null,
          )}
        </span>
      )}
    </Link>
  );
}

/**
 * Träningsplan on a phone (TJ, 2026-12-30): the first part's pitch standing
 * up and smaller, the session's facts beside it, and the parts and the next
 * sessions under it, so more shows at once.
 */
function PhonePlan({
  plan,
  href,
  later,
  heading,
}: {
  plan: TrainingPlan;
  href: string;
  later: TrainingPlan[];
  heading: string;
}) {
  const parts = timeline(plan.parts);
  const first = parts[0];
  const total = totalMinutes(plan.parts);
  const byFocus = minutesByFocus(plan.parts);
  const label = "text-[11px] font-semibold tracking-wide text-muted uppercase";
  return (
    <div className="flex flex-col gap-3 sm:hidden" data-testid="plan-phone">
      <Link href={`${href}?pass=${plan.id}`} className="peek flex gap-3 rounded-xl">
        <span className="block aspect-[0.62] w-[42%] shrink-0 overflow-hidden rounded-lg bg-[#1d5434]">
          <TrainingPitch
            orientation="vertical"
            view={viewOf(first ?? { exercises: [] })}
            exercises={first?.exercises ?? []}
            labels={false}
            decorative
            className="block h-full w-full"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5 py-1">
          <span className={label}>{heading}</span>
          <span className="line-clamp-2 font-semibold leading-snug">{plan.title || t("home.plan.untitled", "Pass utan namn")}</span>
          <span className="text-xs text-muted tabular-nums">{whenLabel(plan)}</span>
          <span className="text-xs text-muted tabular-nums">
            {total} min · {parts.length} {parts.length === 1 ? "del" : "delar"}
          </span>
          {total > 0 && (
            <>
              <span className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
                {FOCUSES.map((f) =>
                  byFocus[f] ? <span key={f} style={{ width: `${(byFocus[f] / total) * 100}%`, background: FOCUS_COLORS[f] }} /> : null,
                )}
              </span>
              <span className="flex flex-col gap-0.5 text-xs">
                {FOCUSES.filter((f) => byFocus[f]).map((f) => (
                  <span key={f} className="flex items-center gap-1.5">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: FOCUS_COLORS[f] }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{FOCUS_LABELS[f]}</span>
                    <span className="text-muted tabular-nums">{byFocus[f]} min</span>
                  </span>
                ))}
              </span>
            </>
          )}
        </span>
      </Link>
      {parts.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={label}>{t("home.plan.parts", "Delar")}</span>
          <ol className="flex flex-col">
            {parts.map((part, i) => (
              <li key={part.id} className="flex min-h-9 items-center gap-2 border-b border-border text-sm last:border-b-0">
                <span className="size-2 shrink-0 rounded-full" style={{ background: FOCUS_COLORS[part.focus] }} aria-hidden />
                <span className="w-14 shrink-0 text-xs text-muted tabular-nums">
                  {pad(part.from)}–{pad(part.to)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {part.exercises
                    .map((e) => e.name)
                    .filter(Boolean)
                    .join(" + ") || `Del ${i + 1}`}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {later.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={label}>{t("home.plan.later", "Sedan")}</span>
          <ul className="flex flex-col">
            {later.map((p) => (
              <li key={p.id} className="border-b border-border last:border-b-0">
                <Link href={`${href}?pass=${p.id}`} className="peek flex min-h-11 items-center gap-2 text-sm">
                  <span className="w-24 shrink-0 text-xs text-muted tabular-nums">{whenLabel(p)}</span>
                  <span className="min-w-0 flex-1 truncate">{p.title || t("home.plan.untitled", "Pass utan namn")}</span>
                  <span className="text-xs text-muted tabular-nums">{totalMinutes(p.parts)} min</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
