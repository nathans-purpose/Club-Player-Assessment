"use client";

import { useActionState, useState, type ReactNode } from "react";
import { saveFeatures, type FeaturesState } from "@/app/klubb/[clubId]/installningar/funktioner/actions";
import { CLUB_FEATURES, type ClubFeature } from "@/lib/settings/features";

// Choosing the club's parts: a card per part with what it gives and who it
// suits, and next to it a small picture of Hem that adds or drops each part's
// card and menu item as it is ticked. The picture uses made-up example numbers.

export type FeatureCopy = { title: string; who: string; body: string; menuLabel: string };

export type FeaturePickerCopy = {
  features: Record<ClubFeature, FeatureCopy>;
  core: string;
  coreBody: string;
  preview: string;
  previewHint: string;
  example: string;
  menu: Record<"home" | "notices" | "squad" | "playingIdea" | "clubGroup", string>;
  cards: Record<"squad" | "pitch" | "club", string>;
  save: string;
  saving: string;
  saved: string;
  selected: string;
};

export function FeaturePicker({
  clubId,
  initial,
  next = null,
  copy,
  secondary,
}: {
  clubId: string;
  initial: readonly ClubFeature[];
  /** Kom igång: where to go once saved. */
  next?: string | null;
  copy: FeaturePickerCopy;
  /** Shown next to the save button, e.g. "Bestäm senare". */
  secondary?: ReactNode;
}) {
  const [state, action, pending] = useActionState<FeaturesState, FormData>(saveFeatures.bind(null, clubId, next), {
    status: "idle",
  });
  // Controlled, because React resets uncontrolled fields after a form action.
  const [chosen, setChosen] = useState<ClubFeature[]>([...initial]);
  const on = (f: ClubFeature) => chosen.includes(f);
  const toggle = (f: ClubFeature, checked: boolean) =>
    setChosen((c) => CLUB_FEATURES.filter((x) => (x === f ? checked : c.includes(x))));

  return (
    // Side by side once there is room (a container query: the settings column is narrower than Kom igång).
    <div className="@container">
    <form action={action} className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @3xl:items-start">
      {/* On narrow screens the picture comes first, so it is in view while ticking. */}
      <div className="flex flex-col gap-3">
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">{copy.selected}</legend>
          {CLUB_FEATURES.map((f) => (
            <label
              key={f}
              className={`flex cursor-pointer gap-3 rounded-xl border bg-surface p-3 transition-colors focus-within:outline-2 focus-within:outline-primary-ink ${
                on(f) ? "border-primary ring-1 ring-primary" : "border-border hover:bg-surface-muted"
              }`}
            >
              <input
                type="checkbox"
                name="features"
                value={f}
                checked={on(f)}
                onChange={(e) => toggle(f, e.target.checked)}
                className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-semibold">{copy.features[f].title}</span>
                <span className="text-sm font-medium text-primary-ink">{copy.features[f].who}</span>
                <span className="text-sm text-muted">{copy.features[f].body}</span>
              </span>
              {/* The example picture: the card this part puts on Hem. */}
              <span
                aria-hidden="true"
                className={`hidden w-32 shrink-0 transition-opacity @lg:block ${on(f) ? "" : "opacity-40 grayscale"}`}
              >
                <MiniCard kind={f} copy={copy} />
              </span>
            </label>
          ))}
        </fieldset>
        <div className="rounded-xl border border-dashed border-border p-3 text-sm">
          <p className="font-semibold">{copy.core}</p>
          <p className="text-muted">{copy.coreBody}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
          >
            {pending ? copy.saving : copy.save}
          </button>
          {secondary}
          <p role="status" className="text-sm">
            {!pending && state.status === "saved" && copy.saved}
          </p>
        </div>
        {state.status === "error" && (
          <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
            {state.message}
          </p>
        )}
      </div>

      <section aria-labelledby="feature-preview" className="order-first flex flex-col gap-2 @3xl:sticky @3xl:top-4 @3xl:order-none">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="feature-preview" className="font-semibold">
            {copy.preview}
          </h2>
          <p className="text-sm text-muted">{copy.previewHint}</p>
        </div>
        <HomePreview chosen={chosen} copy={copy} />
      </section>
    </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The picture of Hem
// ---------------------------------------------------------------------------

type CardKind = ClubFeature | "squad" | "pitch" | "club";

function HomePreview({ chosen, copy }: { chosen: readonly ClubFeature[]; copy: FeaturePickerCopy }) {
  const on = (f: ClubFeature) => chosen.includes(f);
  const main = [
    copy.menu.home,
    copy.menu.notices,
    copy.menu.squad,
    ...(["tactics", "scouting", "training", "match"] as const).filter(on).map((f) => copy.features[f].menuLabel),
  ];
  const club = [copy.menu.playingIdea, ...(on("season") ? [copy.features.season.menuLabel] : [])];
  // Same order as the real Hem (lib/home/summary.ts).
  const cards: CardKind[] = ["squad", ...(on("match") ? ["match" as const] : []), ...(on("training") ? ["training" as const] : []), "pitch", ...(on("scouting") ? ["scouting" as const] : []), "club"];

  return (
    <div
      role="img"
      aria-label={`${copy.preview}: ${[...main, ...club].join(", ")}`}
      className="overflow-hidden rounded-xl border border-border bg-background shadow-sm"
    >
      <div className="h-1 bg-brand-stripe" />
      <div className="flex">
        <div className="w-24 shrink-0 border-r border-border bg-surface p-2 text-[10px] leading-tight sm:w-28">
          <ul className="flex flex-col gap-0.5">
            {main.map((label, i) => (
              <li
                key={label}
                className={`feature-pop truncate rounded px-1.5 py-1 ${i === 0 ? "bg-primary font-semibold text-on-primary" : ""}`}
              >
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-2 px-1.5 text-[9px] font-medium text-muted">{copy.menu.clubGroup}</p>
          <ul className="mt-0.5 flex flex-col gap-0.5">
            {club.map((label) => (
              <li key={label} className="feature-pop truncate rounded px-1.5 py-1">
                {label}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 flex-1 p-2">
          <p className="mb-1.5 text-xs font-bold">
            {copy.menu.home} <span className="font-normal text-muted">· {copy.example}</span>
          </p>
          <div className="grid grid-cols-2 gap-1.5 xl:grid-cols-3">
            {cards.map((kind) => (
              <div key={kind} className="feature-pop">
                <MiniCard kind={kind} copy={copy} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-24 flex-col gap-1 overflow-hidden rounded-md border border-border bg-surface p-1.5 text-[9px] leading-tight">
      <p className="truncate text-[10px] font-semibold">{title}</p>
      {children}
    </div>
  );
}

const BAR = "h-1.5 rounded-full";

function MiniCard({ kind, copy }: { kind: CardKind; copy: FeaturePickerCopy }) {
  switch (kind) {
    case "tactics":
      // Taktik has no card on Hem; the picture shows the lineup with arrows.
      return (
        <MiniFrame title={copy.features.tactics.title}>
          <svg viewBox="0 0 100 60" className="flex-1 rounded-sm bg-pitch">
            <g fill="none" stroke="var(--pitch-line)" strokeWidth="1">
              <rect x="2" y="2" width="96" height="56" />
              <line x1="50" y1="2" x2="50" y2="58" />
            </g>
            {[
              [10, 30],
              [26, 12],
              [24, 25],
              [24, 35],
              [26, 48],
              [46, 20],
              [44, 30],
              [46, 40],
              [70, 14],
              [74, 30],
              [70, 46],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="3" fill="var(--scale-high)" />
            ))}
            <path d="M46 40 L66 50" stroke="var(--primary)" strokeWidth="1.6" strokeDasharray="3 2" fill="none" />
            <path d="M44 30 L70 16" stroke="#fff" strokeWidth="1.4" fill="none" />
          </svg>
        </MiniFrame>
      );
    case "squad":
      return (
        <MiniFrame title={copy.cards.squad}>
          <p className="text-sm font-bold leading-none">6,3</p>
          {[0.62, 0.66, 0.68, 0.55].map((w, i) => (
            <div key={i} className={`${BAR} bg-surface-muted`}>
              <div className={BAR} style={{ width: `${w * 100}%`, background: w < 0.6 ? "var(--scale-low)" : "#f0a030" }} />
            </div>
          ))}
        </MiniFrame>
      );
    case "match":
      return (
        <MiniFrame title={copy.features.match.title}>
          <p className="text-sm font-bold leading-none">14 p</p>
          <div className="flex flex-1 items-center gap-0.5">
            {[-1, 2, -2, 2, -1, 1, 1, 0, -2, 0].map((d, i) => (
              <div key={i} className="flex h-full flex-1 flex-col">
                <div className="flex flex-1 items-end">
                  {d > 0 && <div className="w-full bg-primary" style={{ height: `${d * 40}%` }} />}
                </div>
                <div className="h-px bg-border" />
                <div className="flex flex-1 items-start">
                  {d < 0 && <div className="w-full bg-danger" style={{ height: `${-d * 40}%` }} />}
                </div>
              </div>
            ))}
          </div>
        </MiniFrame>
      );
    case "training":
      return (
        <MiniFrame title={copy.features.training.title}>
          <p className="text-sm font-bold leading-none">84 %</p>
          <div className="flex flex-1 items-end gap-0.5">
            {[0.8, 0.8, 0.7, 0.75, 0.75, 0.68, 0.82, 0.74, 0.92, 0.8].map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-sm"
                style={{ height: `${h * 100}%`, background: h > 0.78 ? "var(--scale-high)" : "var(--scale-mid)" }}
              />
            ))}
          </div>
        </MiniFrame>
      );
    case "pitch":
      return (
        <MiniFrame title={copy.cards.pitch}>
          <div className="relative flex-1 rounded-sm bg-pitch">
            {[
              [50, 15],
              [20, 45],
              [50, 48],
              [80, 45],
              [25, 78],
              [75, 78],
              [50, 88],
            ].map(([x, y], i) => (
              <span
                key={i}
                className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-scale-high"
                style={{ left: `${x}%`, top: `${y}%` }}
              />
            ))}
          </div>
        </MiniFrame>
      );
    case "scouting":
      return (
        <MiniFrame title={copy.features.scouting.title}>
          <p className="text-sm font-bold leading-none">4</p>
          {[0.5, 1, 0.5].map((w, i) => (
            <div key={i} className={`${BAR} bg-surface-muted`}>
              <div className={`${BAR} bg-primary`} style={{ width: `${w * 100}%` }} />
            </div>
          ))}
        </MiniFrame>
      );
    case "season":
      return (
        <MiniFrame title={copy.features.season.title}>
          <p className="text-sm font-bold leading-none">7,2</p>
          <div className="flex flex-1 flex-col justify-center gap-1">
            {[0.72, 0.6, 0.8].map((w, i) => (
              <div key={i} className={`${BAR} bg-surface-muted`}>
                <div className={BAR} style={{ width: `${w * 100}%`, background: "var(--primary)" }} />
              </div>
            ))}
          </div>
        </MiniFrame>
      );
    case "table":
      return (
        <MiniFrame title={copy.features.table.title}>
          {[1, 2, 3, 4].map((place) => (
            <div key={place} className={`flex items-center gap-1 rounded px-0.5 text-[9px] leading-tight ${place === 3 ? "bg-surface-muted font-bold" : ""}`}>
              <span className="w-2 text-muted">{place}</span>
              <div className={`${BAR} flex-1 bg-surface-muted`} />
              <span>{[42, 39, 37, 33][place - 1]}</span>
            </div>
          ))}
        </MiniFrame>
      );
    case "club":
      return (
        <MiniFrame title={copy.cards.club}>
          <p className="text-sm font-bold leading-none">43 %</p>
          {[0.6, 0.8, 0.3].map((w, i) => (
            <div key={i} className={`${BAR} bg-surface-muted`}>
              <div className={`${BAR} bg-primary`} style={{ width: `${w * 100}%` }} />
            </div>
          ))}
        </MiniFrame>
      );
  }
}
