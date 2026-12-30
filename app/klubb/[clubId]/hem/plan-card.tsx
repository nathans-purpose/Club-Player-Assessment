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
      compactFill
      compact={
        next ? (
          // The phone (TJ, 2026-12-30): a small pitch of the first part, when, what and the split of the minutes.
          <PlanTile plan={next} />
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
        <div
          className={`flex min-h-0 flex-1 gap-3 ${wide ? "flex-row" : "flex-col"}`}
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

function PlanTile({ plan }: { plan: TrainingPlan }) {
  const parts = timeline(plan.parts);
  const first = parts[0];
  const total = totalMinutes(plan.parts);
  const byFocus = minutesByFocus(plan.parts);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <span className="relative block min-h-8 flex-1 overflow-hidden rounded-md bg-[#1d5434]">
        <TrainingPitch
          orientation="vertical"
          view={viewOf(first ?? { exercises: [] })}
          exercises={first?.exercises ?? []}
          labels={false}
          decorative
          className="absolute inset-0 block h-full w-full"
        />
      </span>
      <span className="truncate text-[13px] font-semibold leading-tight">{plan.title || t("home.plan.untitled", "Pass utan namn")}</span>
      <span className="truncate text-[11px] text-muted tabular-nums">
        {whenLabel(plan)} · {total} min
      </span>
      {total > 0 && (
        <span className="flex h-1 shrink-0 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
          {FOCUSES.map((f) =>
            byFocus[f] ? <span key={f} style={{ width: `${(byFocus[f] / total) * 100}%`, background: FOCUS_COLORS[f] }} /> : null,
          )}
        </span>
      )}
    </div>
  );
}
