import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { loadBoardAccess, loadBudget } from "@/lib/board/data";
import { APP_NAME } from "@/lib/config";
import { InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { loadPlayingIdea, loadStaff, identityRoleSwitch, loadStoredProfile, myWritableParts } from "@/lib/playing-idea/data";
import { partProgress } from "@/lib/playing-idea/questions";
import { canReadPart, IDEA_PARTS, PART_LABELS, PART_OWNERS, PART_SLUGS, PART_WRITERS, type Part } from "@/lib/playing-idea/staff";
import { IdentityHeader } from "../header";

export const metadata: Metadata = { title: `Din del – Identitet – ${APP_NAME}` };

// Din del: only the parts the member's role fills in, as steps in order, and
// for an admin the parts nobody in the club has a role for yet. The other
// roles' parts are not here; they are read on the overview.
export default function MinePage({ params }: PageProps<"/klubb/[clubId]/spelide/din-del">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Mine params={params} />
    </Suspense>
  );
}

const STEP_TEXT: Record<string, string> = {
  club_line: "Ambition, ungt eller erfaret, egna produkter.",
  goals: "Klubbens mål, i egna ord.",
  finance: "Budget och utfall, fylls i på Ekonomi-sidan.",
  squad: "Ålder, bredd per position, egna eller värvade.",
  game: "Med och utan boll, omställningar och fasta situationer.",
  planen: "Formation med och utan boll, och rollen på varje position.",
  kravprofil: "Vilka egenskaper spelarna bedöms på, per position.",
  physical: "Snabbhet, uthållighet, styrka och belastning.",
};

type Step = { key: string; label: string; text: string; href: string; status: "done" | "started" | "todo"; detail?: string };

async function Mine({ params }: Pick<PageProps<"/klubb/[clubId]/spelide/din-del">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  const { supabase, club, team } = context;
  const base = `/klubb/${clubId}/spelide`;
  if (!team) redirect(base);
  const thisYear = new Date().getUTCFullYear();
  const [staff, idea, stored, access] = await Promise.all([
    loadStaff(context),
    loadPlayingIdea(supabase, team.id),
    loadStoredProfile(supabase, team.id),
    loadBoardAccess(clubId),
  ]);
  const budget = access.finance ? await loadBudget(supabase, clubId, thisYear) : null;
  const writable = myWritableParts(context, staff);
  if (writable.length === 0) redirect(base);
  const me = staff.me;
  const own = writable.filter((p) => staff.acting.some((r) => PART_WRITERS[p].includes(r.area)));
  const standIn = writable.filter((p) => !own.includes(p));

  const notes = (part: Part) => idea.notes.filter((n) => n.part === part).length;
  const stepsOf = (part: Part): Step[] => {
    const progress = partProgress(part, idea.answers);
    const status = (answered: boolean, complete: boolean): Step["status"] => (complete ? "done" : answered ? "started" : "todo");
    const count =
      progress.total > 0 ? `${progress.answered} av ${progress.total} svar` : notes(part) > 0 ? `${notes(part)} ${notes(part) === 1 ? "rad" : "rader"}` : undefined;
    const main: Step = {
      key: part,
      label: PART_LABELS[part],
      text: STEP_TEXT[part]!,
      href: `${base}/${PART_SLUGS[part]}`,
      status:
        progress.total > 0
          ? status(progress.answered > 0, progress.answered === progress.total)
          : status(false, notes(part) > 0),
      detail: count,
    };
    // The board's budget is kept on the Ekonomi page: a step that leads there, after the goals.
    if (part === "goals" && budget && own.includes("goals")) {
      return [
        main,
        {
          key: "finance",
          label: "Ekonomi",
          text: STEP_TEXT.finance!,
          href: `/klubb/${clubId}/ekonomi`,
          status: budget.lines.length > 0 ? "done" : "todo",
          detail: budget.lines.length > 0 ? `Budget ${thisYear}` : `Ingen budget för ${thisYear}`,
        },
      ];
    }
    if (part !== "game") return [main];
    const hasFormation = Boolean(idea.answers["game.formation_in"]);
    return [
      main,
      { key: "planen", label: "Formation och roller", text: STEP_TEXT.planen!, href: `${base}/planen`, status: hasFormation ? "done" : "todo" },
      {
        key: "kravprofil",
        label: "Kravprofil",
        text: STEP_TEXT.kravprofil!,
        href: `${base}/kravprofil`,
        status: stored ? "done" : "todo",
        detail: stored ? "Sparad" : "Förslag, inte sparad",
      },
    ];
  };
  const ordered = (parts: Part[]) => IDEA_PARTS.filter((p) => parts.includes(p)).flatMap(stepsOf);
  const ownSteps = ordered(own);
  const standInSteps = ordered(standIn);
  // Progress and "Fortsätt" follow the role's own parts; standing in is a choice of its own below.
  const all = ownSteps.length > 0 ? ownSteps : standInSteps;
  const next = all.find((s) => s.status !== "done");
  const gameStarted = Object.keys(idea.answers).some((k) => k.startsWith("game."));
  // The other roles' parts the member may read: named here, filled in elsewhere.
  const others = IDEA_PARTS.filter((p) => !writable.includes(p) && canReadPart(staff.mine, p, staff.rules)).map((part) => ({
    part,
    started: Object.keys(idea.answers).some((k) => k.startsWith(`${part}.`)) || notes(part) > 0,
  }));

  return (
    <>
      <IdentityHeader kicker={[club.name, team.name].join(" · ")} showMine roleSwitch={identityRoleSwitch(clubId, staff)} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <section className="card card-glow flex flex-col gap-3 p-4 lg:col-span-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">{t("idea.mine.title", "Din del")}</h2>
            <InfoTip label={t("common.explain", "Förklaring")}>
              {t("idea.mine.body", "Här finns bara det din roll fyller i. Resten fyller de andra rollerna i, och allt syns under Översikt.")}
            </InfoTip>
          </div>
          <p className="text-sm">
            {me ? (
              <>
                {t("idea.mine.role", "Du fyller i som")} <strong>{staff.acting.map((r) => r.name).join(" och ")}</strong>.{" "}
              </>
            ) : null}
          </p>
          <Meter done={all.filter((s) => s.status === "done").length} total={all.length} />
          {!gameStarted && writable.includes("game") ? (
            <Link href={`${base}/kom-igang`} className={primaryButton}>
              {t("idea.start.cta", "Kom igång")}
            </Link>
          ) : next ? (
            <Link href={next.href} className={primaryButton}>
              {next.status === "todo" ? `Fyll i ${next.label.toLowerCase()}` : `Fortsätt med ${next.label.toLowerCase()}`}
            </Link>
          ) : (
            <p className="text-sm text-muted">{t("idea.mine.allDone", "Allt i din del är ifyllt. Du kan ändra när som helst.")}</p>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          {ownSteps.length > 0 && <StepList title={staff.acting.map((r) => r.name).join(" och ") || "Din roll"} steps={ownSteps} start={1} />}
          {standInSteps.length > 0 && (
            <StepList
              title={t("idea.mine.standIn", "Om du vill: delar där ingen har rollen ännu")}
              note={t("idea.mine.standInNote", "Du är admin och kan fylla i dem tills någon får rollen.")}
              steps={standInSteps}
              start={ownSteps.length + 1}
            />
          )}
          {others.length > 0 && (
            <section className="card flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <h2 className="text-sm font-semibold">{t("idea.mine.others", "Fylls i av andra")}</h2>
                <Link href={base} className="-my-2 inline-flex min-h-11 items-center text-[13px] font-medium text-primary-ink underline-offset-2 hover:underline">
                  {t("idea.mine.toOverview", "Se allt under Översikt")}
                </Link>
              </div>
              <ul className="flex flex-wrap gap-2">
                {others.map((o) => (
                  <li key={o.part} className="card-inset flex items-center gap-2 px-3 py-2 text-sm">
                    <span className="font-medium">{PART_LABELS[o.part]}</span>
                    <span className="text-muted">{PART_OWNERS[o.part]}</span>
                    <span className={`size-2 rounded-full ${o.started ? "bg-primary" : "bg-surface-muted ring-1 ring-border"}`} aria-hidden="true" />
                    <span className="sr-only">{o.started ? "påbörjad" : "inte ifylld"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

const primaryButton =
  "inline-flex min-h-11 items-center justify-center self-start rounded-full bg-primary px-5 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

function Meter({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={`${done} av ${total} steg klara`}
        className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <span className="num text-sm">
        {done}/{total}
      </span>
    </div>
  );
}

function StepList({ title, note, steps, start }: { title: string; note?: string; steps: Step[]; start: number }) {
  return (
    <section className="card flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {note && <span className="text-xs text-muted">{note}</span>}
      </div>
      <ol className="flex flex-col gap-1.5">
        {steps.map((s, i) => (
          <li key={s.key}>
            <Link
              href={s.href}
              className="card-inset flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
            >
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  s.status === "done" ? "bg-primary text-on-primary" : s.status === "started" ? "ring-2 ring-primary text-primary-ink" : "bg-surface-muted"
                }`}
              >
                {s.status === "done" ? "✓" : start + i}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{s.label}</span>
                <span className="truncate text-sm text-muted">{s.text}</span>
              </span>
              <span className="shrink-0 text-xs text-muted">
                {s.detail ?? (s.status === "done" ? "Klart" : s.status === "started" ? "Påbörjad" : "Inte ifylld")}
              </span>
              <span aria-hidden="true" className="text-muted">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
