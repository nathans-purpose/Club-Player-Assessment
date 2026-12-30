import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { ATTRIBUTES, POSITION_GROUP_LABELS, POSITION_GROUPS } from "@/lib/playing-idea/attributes";
import { loadNeeds, loadProfileOrDefault, loadScouted, loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { comingYears, defaultWanted, OLDER_AGE, planCell, profileAttributes, SCOUT_STATUS_LABELS } from "@/lib/staff-tabs/scouting";
import { card } from "../../spelide/ui";
import { NeedInput } from "./need-input";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Kommande säsonger – ${APP_NAME}` };

export default function PlanPage({ params }: PageProps<"/klubb/[clubId]/scouting/planering">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Plan params={params} />
    </Suspense>
  );
}

const STATUS_CLASS = { ok: "bg-scale-high/25", thin: "bg-scale-mid/35", short: "bg-scale-low/30" } as const;

async function Plan({ params }: Pick<PageProps<"/klubb/[clubId]/scouting/planering">, "params">) {
  const { clubId } = await params;
  return <PlanKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function PlanKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context?.access.scouting) notFound();
  const [squad, needs, profile, scouted] = await Promise.all([
    loadSquad(context.supabase, context.team.id, context.season?.id ?? null),
    loadNeeds(context.supabase, context.team.id),
    loadProfileOrDefault(context.supabase, context.team.id),
    loadScouted(context.supabase, context.team.id),
  ]);
  const years = comingYears(context.season?.label ?? null);
  const missingGroup = squad.filter((p) => !p.group).length;
  const missingBirth = squad.filter((p) => !p.birthYear).length;
  const guessed = squad.filter((p) => p.groupGuessed).length;
  const wanted = (year: number, g: (typeof POSITION_GROUPS)[number]) =>
    needs.get(`${year}:${g}`) ?? defaultWanted(g, context.team.gameFormat);
  const grid = POSITION_GROUPS.map((g) => ({
    group: g,
    cells: years.map((y) => ({ year: y, set: needs.has(`${y}:${g}`), ...planCell(squad, g, y, wanted(y, g), context.trackContracts) })),
    lookingFor: profileAttributes(profile[g])
      .filter((a) => a.importance === 3)
      .map((a) => ATTRIBUTES[a.key].name),
    candidates: scouted.filter((s) => s.group === g && s.status !== "closed"),
  }));
  const biggest = grid.filter((r) => r.cells[0].status !== "ok").sort((a, b) => a.cells[0].left - a.cells[0].wanted - (b.cells[0].left - b.cells[0].wanted));

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-semibold" {...te("scouting.plan.title", "Planera kommande säsonger")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "scouting.plan.intro",
                "Per position: hur många som finns kvar varje år, hur många ni vill ha, vad identiteten kräver och vilka scoutade spelare som kan fylla luckan.",
              )}
            />
          </InfoTip>
        </div>
      </div>

      <section aria-labelledby="plan" className={`${card} overflow-x-auto`}>
        <h2 id="plan" className="sr-only">
          {t("scouting.plan.table", "Plan per position")}
        </h2>
        <table className="w-full min-w-[52rem] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th scope="col" className="p-2">{t("scouting.plan.position", "Position")}</th>
              <th scope="col" className="p-2">{t("scouting.plan.lookingFor", "Vad vi letar efter")}</th>
              {years.map((y) => (
                <th key={y} scope="col" className="p-2">{y}</th>
              ))}
              <th scope="col" className="p-2">{t("scouting.plan.candidates", "Kandidater från scouting")}</th>
            </tr>
          </thead>
          <tbody>
            {grid.map((row) => (
              <tr key={row.group} className="border-t border-border align-top">
                <th scope="row" className="p-2 text-left font-semibold">{POSITION_GROUP_LABELS[row.group]}</th>
                <td className="p-2 text-muted">{row.lookingFor.join(", ") || "–"}</td>
                {row.cells.map((c) => (
                  <td key={c.year} className="p-2">
                    <div className={`rounded-lg px-2 py-1.5 ${STATUS_CLASS[c.status]}`}>
                      <span className="font-semibold">
                        {c.left} {t("scouting.plan.left", "kvar")}
                      </span>
                      <span className="flex items-center gap-1 text-xs">
                        {t("scouting.plan.of", "vill ha")}
                        {context.access.writeNeeds ? (
                          <NeedInput clubId={clubId} year={c.year} group={row.group} groupLabel={POSITION_GROUP_LABELS[row.group]} value={c.wanted} isSet={c.set} />
                        ) : (
                          <b>{c.wanted}</b>
                        )}
                      </span>
                      {c.older > 0 && (
                        <span className="block text-xs">
                          {c.older} {t("scouting.plan.older", "är {age}+").replace("{age}", String(OLDER_AGE))}
                        </span>
                      )}
                    </div>
                  </td>
                ))}
                <td className="p-2">
                  {row.candidates.length === 0 ? (
                    <span className="text-muted">{t("scouting.plan.noCandidates", "Ingen än")}</span>
                  ) : (
                    <ul>
                      {row.candidates.map((s) => (
                        <li key={s.id}>
                          <Link href={`/klubb/${clubId}/scouting/${s.id}`} className="inline-flex min-h-8 items-center underline">
                            {s.fullName}
                          </Link>{" "}
                          <span className="text-xs text-muted">
                            ({SCOUT_STATUS_LABELS[s.status].toLowerCase()}
                            {s.targetYear ? `, ${s.targetYear}` : ""})
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">
          {context.trackContracts
            ? t("scouting.plan.legendContracts", "Grönt räcker, gult räcker bara om de äldre spelarna fortsätter, rött saknar spelare. En spelare räknas som kvar så länge kontraktet löper.")
            : t("scouting.plan.legend", "Grönt räcker, gult räcker bara om de äldre spelarna fortsätter, rött saknar spelare. Utan kontrakt räknas hela truppen som kvar; åldern visar var det kan bli tunt.")}{" "}
          {t("scouting.plan.defaultWanted", "\"Vill ha\" är förifyllt efter lagets spelform tills någon ändrar det.")}
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="biggest" className={card}>
          <h2 id="biggest" className="text-lg font-semibold">
            {t("scouting.plan.biggest", "Störst behov {year}").replace("{year}", String(years[0]))}
          </h2>
          {biggest.length === 0 ? (
            <p className="text-sm text-muted">{t("scouting.plan.noGaps", "Alla positioner räcker till.")}</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {biggest.map((r) => (
                <li key={r.group} className="py-2">
                  <b>{POSITION_GROUP_LABELS[r.group]}</b>:{" "}
                  {r.cells[0].status === "short"
                    ? t("scouting.plan.short", "{left} kvar, ni vill ha {wanted}.")
                        .replace("{left}", String(r.cells[0].left))
                        .replace("{wanted}", String(r.cells[0].wanted))
                    : t("scouting.plan.thin", "räcker bara om de {n} äldre fortsätter.").replace("{n}", String(r.cells[0].older))}
                </li>
              ))}
            </ul>
          )}
          <Link href={`/klubb/${clubId}/matcher/monster`} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline">
            {t("scouting.plan.patternsLink", "Se vad matcherna säger om vad laget behöver")}
          </Link>
        </section>
        <section aria-labelledby="data" className={card}>
          <h2 id="data" className="text-lg font-semibold">
            {t("scouting.plan.dataTitle", "Underlaget")}
          </h2>
          <ul className="mt-1 flex flex-col gap-1 text-sm text-muted">
            <li>{t("scouting.plan.groupFrom", "Positionen kommer från spelarnas naturliga position i bedömningarna, annars lagdelen.")}</li>
            {guessed > 0 && (
              <li>
                {t(
                  "scouting.plan.guessed",
                  "{n} spelare har ingen bedömd position än och räknas efter lagdel: försvar som mittback, mittfält som central mittfältare. Ytterbackar och yttrar syns när positionerna är bedömda.",
                ).replace("{n}", String(guessed))}
              </li>
            )}
            {missingGroup > 0 && <li>{t("scouting.plan.missingGroup", "{n} spelare saknar position och räknas inte.").replace("{n}", String(missingGroup))}</li>}
            {missingBirth > 0 && (
              <li>
                {t("scouting.plan.missingBirth", "{n} spelare saknar födelseår.").replace("{n}", String(missingBirth))}{" "}
                <Link href={`/klubb/${clubId}/alder`} className="underline">
                  {t("scouting.plan.fillIn", "Fyll i")}
                </Link>
              </li>
            )}
            <li>
              {context.trackContracts
                ? t("scouting.plan.contractsOn", "Klubben följer kontrakt.")
                : t("scouting.plan.contractsOff", "Klubben följer inte kontrakt. En admin kan slå på det under Trupp › Ålder och kontrakt.")}
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
