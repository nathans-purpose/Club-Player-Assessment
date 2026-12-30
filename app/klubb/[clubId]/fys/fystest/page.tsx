import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import {
  loadFitnessRatings,
  loadSquad,
  requireStaffTab,
} from "@/lib/staff-tabs/data";
import { card } from "../../spelide/ui";
import { RatingsForm } from "./ratings-form";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Fystest – ${APP_NAME}` };

export default function TestsPage({
  params,
  searchParams,
}: PageProps<"/klubb/[clubId]/fys/fystest">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <Tests params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Tests({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/fys/fystest">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <TestsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function TestsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { spelare } = query;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const ratings = await loadFitnessRatings(
    context.supabase,
    squad.map((p) => p.id),
  );
  const current = squad.find((p) => p.id === spelare) ?? squad[0];

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText
            as="h1"
            className="text-2xl font-semibold"
            {...te("fitness.tests.title", "Fystest")}
          />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "fitness.tests.intro",
                "Ge varje spelare 1–10 i snabbhet, uthållighet, styrka och kondition. Testar ni kan du skriva resultatet bredvid, annars räcker siffran.",
              )}
            />
          </InfoTip>
        </div>
      </div>
      {squad.length === 0 || !current ? (
        <p className={card}>
          {t("fitness.noPlayers", "Laget har inga spelare än.")}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
          <nav
            aria-label={t("fitness.tests.players", "Spelare")}
            className={`${card} max-h-[32rem] overflow-y-auto p-2`}
          >
            <ul>
              {squad.map((p) => {
                const done = Object.keys(ratings.get(p.id) ?? {}).length;
                return (
                  <li key={p.id}>
                    <Link
                      href={`?spelare=${p.id}`}
                      aria-current={p.id === current.id ? "page" : undefined}
                      className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm hover:bg-surface-muted aria-[current=page]:bg-surface-muted aria-[current=page]:font-semibold"
                    >
                      <span>{p.fullName}</span>
                      <span className="text-xs text-muted">{done}/4</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <RatingsForm
            key={current.id}
            clubId={clubId}
            playerId={current.id}
            playerName={current.fullName}
            readOnly={!context.access.writeFitness}
            initial={ratings.get(current.id) ?? {}}
            nextId={
              squad[squad.findIndex((p) => p.id === current.id) + 1]?.id ?? null
            }
          />
        </div>
      )}
    </>
  );
}
