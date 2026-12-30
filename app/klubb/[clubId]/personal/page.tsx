import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { InfoLine, InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { kronor } from "@/lib/board/model";
import { t } from "@/lib/i18n";
import { loadOrg, loadStaff, requireStaffList, type StaffRoleOption } from "@/lib/personnel/data";
import { buildOrgTree, unplaced } from "@/lib/personnel/org";
import {
  ENGAGEMENT_LABELS,
  ENGAGEMENTS,
  formerStaff,
  GROUP_LABELS,
  groupStaff,
  monthYear,
  PAY_PERIOD_LABELS,
  PAY_PERIODS,
  type StaffGroup,
  type StaffPerson,
  summarize,
  tenure,
} from "@/lib/personnel/model";
import { buttonPrimary, buttonQuiet, field, Initials, label, LockPill } from "../styrelse/ui";
import { removeStaffPerson, saveStaffPerson, startOrgChart } from "./actions";
import { OrgChart } from "./org-chart";
import { EditBar, readMoving } from "./org-edit";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Personal – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/personal">;

/** Each part of the club in its own strength of the club colour, for the bar and the cards. */
const GROUP_SHADES: Record<StaffGroup, string> = {
  board: "color-mix(in srgb, var(--primary) 100%, var(--surface))",
  sporting: "color-mix(in srgb, var(--primary) 78%, var(--surface))",
  recruitment: "color-mix(in srgb, var(--primary) 58%, var(--surface))",
  medical: "color-mix(in srgb, var(--primary) 42%, var(--surface))",
  office: "color-mix(in srgb, var(--primary) 28%, var(--surface))",
  other: "color-mix(in srgb, var(--muted) 30%, var(--surface))",
};

/** A person in the address: "u-<user id>" for members, "s-<row id>" for hand-added people. */
const keyOf = (p: StaffPerson) => (p.userId ? `u-${p.userId}` : `s-${p.id}`);

// Personal: everyone working for the club, by part of the club (TJ,
// 2026-12-24): the board and owners, the sporting side, recruitment, medical.
// Members show by themselves; the board adds since when, commission, form of
// engagement and pay, and adds people without an account by hand. Readers of
// Styrelse see the list; only the board sees and writes the pay.
export default function StaffPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Staff params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Staff({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <StaffKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function StaffKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { supabase, access } = await requireStaffList(clubId);
  const today = new Date().toISOString().slice(0, 10);
  const { people, roles } = await loadStaff(supabase, clubId, { withPay: access.board });
  const groups = groupStaff(people, today);
  const former = formerStaff(people, today);
  const summary = summarize(people, today);
  const base = `/klubb/${clubId}/personal`;
  const asked = typeof query.person === "string" ? query.person : null;
  const editing = access.board ? (asked === "ny" ? "new" : (people.find((p) => keyOf(p) === asked) ?? null)) : null;
  // Organisation is what Personal opens on (TJ, 2026-12-25); Lista is one tab away.
  const orgView = query.vy !== "lista" && !asked;
  const orgHref = base;
  const listHref = `${base}?vy=lista`;

  if (orgView) {
    const { units, members } = await loadOrg(supabase, clubId);
    const roots = buildOrgTree(units, members, people, today);
    const editOrg = access.board && query.redigera === "1";
    const current = people.filter((p) => !former.includes(p));
    const edit = { clubId, base, moving: readMoving(query.flytta, roots), people: current, roles };
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold">{t("staff.title", "Personal")}</h1>
            <InfoTip label={t("staff.org.about", "Om schemat")}>
              {t(
                "staff.org.aboutText",
                "Klubbens organisation som grupper under varandra. Varje grupp kan ha en som leder den och fler personer i den, hämtade från Personal. Siffran är hur många som finns i gruppen och under den. Styrelsen ändrar schemat.",
              )}
            </InfoTip>
            <ViewTabs base={base} org />
          </div>
          {access.board && !editOrg && roots.length > 0 && (
            <Link href={`${orgHref}?redigera=1`} className={buttonPrimary}>
              {t("staff.org.edit", "Redigera schema")}
            </Link>
          )}
        </div>
        {editOrg ? (
          <>
            <EditBar e={edit} done={orgHref} unplacedCount={unplaced(roots, people, today).length} />
            <OrgChart roots={roots} edit={edit} />
          </>
        ) : roots.length > 0 ? (
          <OrgChart roots={roots} />
        ) : (
          <div className="card flex flex-col items-start gap-3 p-5 text-sm">
            {access.board ? (
              <InfoLine
                className="text-muted"
                text={t("staff.org.emptyBoard.short", "Inget schema ännu.")}
                info={t("staff.org.emptyBoard.info", "Börja med ett förslag byggt på rollerna i Personal, eller börja tomt.")}
              />
            ) : (
              <p className="text-muted">{t("staff.org.emptyRead", "Styrelsen har inte lagt upp något schema ännu.")}</p>
            )}
            {access.board && (
              <div className="flex flex-wrap gap-2">
                <form action={startOrgChart.bind(null, clubId)}>
                  <button className={buttonPrimary}>{t("staff.org.start", "Börja med ett förslag")}</button>
                </form>
                <Link href={`${orgHref}?redigera=1`} className={buttonQuiet}>
                  {t("staff.org.startEmpty", "Börja tomt")}
                </Link>
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold">{t("staff.title", "Personal")}</h1>
          <InfoTip label={t("staff.about", "Om listan")}>
            {t(
              "staff.aboutText",
              "Alla med konto och en roll i klubben syns här av sig själva. Styrelsen fyller i resten och lägger till personer utan konto. Roller ändras under Inställningar. Lönen ser bara styrelsen.",
            )}
          </InfoTip>
          {!editing && <ViewTabs base={base} org={false} />}
        </div>
        {access.board && !editing && (
          <Link href={`${base}?person=ny`} className={buttonPrimary}>
            {t("staff.add", "Lägg till person")}
          </Link>
        )}
      </div>

      {editing ? (
        <EditForm clubId={clubId} person={editing === "new" ? null : editing} roles={roles} cancel={listHref} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-[1fr_1fr_1fr_1.6fr]">
            <Kpi value={String(summary.total)} label={t("staff.kpi.total", "personer i klubbens arbete")} />
            <Kpi
              value={`${summary.paid} / ${summary.volunteers}`}
              label={t("staff.kpi.paid", "med lön eller arvode / ideella")}
            />
            {access.board ? (
              <Kpi
                value={summary.monthlyCost === null ? "–" : kronor(summary.monthlyCost)}
                label={
                  t("staff.kpi.cost", "i lön och arvoden per månad") +
                  (summary.variablePay > 0 ? `, ${t("staff.kpi.plus", "plus {n} per timme eller match").replace("{n}", String(summary.variablePay))}` : "")
                }
                lock={t("staff.boardOnly", "Bara styrelsen")}
                wide
              />
            ) : (
              <Kpi value={String(summary.contractsEnding)} label={t("staff.kpi.contracts", "avtal som går ut inom 90 dagar")} wide />
            )}
            <Spread groups={groups.map((g) => ({ group: g.group, count: g.people.length }))} total={summary.total} />
          </div>

          {groups.length === 0 ? (
            <InfoLine
              className="card p-5 text-sm text-muted"
              text={t("staff.empty.short", "Ingen personal ännu.")}
              info={t("staff.empty.info", "Lägg till de som arbetar för klubben.")}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {groups.map((g) => (
                <GroupCard key={g.group} group={g.group} people={g.people} today={today} base={base} board={access.board} />
              ))}
            </div>
          )}

          {former.length > 0 && (
            <details className="card p-5">
              <summary className="cursor-pointer text-sm font-semibold">
                {t("staff.former", "Tidigare personal")} ({former.length})
              </summary>
              <ul className="mt-3 flex flex-col divide-y divide-border text-sm">
                {former.map((p) => (
                  <li key={keyOf(p)} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="flex items-center">
                      <Initials name={p.name} />
                      {p.name}
                      <span className="ml-2 text-muted">{[p.roleName, p.title].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="flex items-center gap-3 text-muted">
                      {[p.startedOn && monthYear(p.startedOn), p.endedOn && monthYear(p.endedOn)].filter(Boolean).join(" – ")}
                      {access.board && (
                        <Link href={`${base}?person=${keyOf(p)}`} className="font-semibold text-primary-ink hover:underline">
                          {t("staff.edit", "Ändra")}
                        </Link>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </>
  );
}

/** Lista or Organisation: the same people, as a list or as the club's chart. */
function ViewTabs({ base, org }: { base: string; org: boolean }) {
  const tabs = [
    { href: base, label: t("staff.view.org", "Organisation"), current: org },
    { href: `${base}?vy=lista`, label: t("staff.view.list", "Lista"), current: !org },
  ];
  return (
    <nav aria-label={t("staff.view", "Visa")} className="flex rounded-full bg-surface-muted p-1">
      {tabs.map((v) => (
        <Link
          key={v.href}
          href={v.href}
          aria-current={v.current ? "page" : undefined}
          className={`inline-flex min-h-8 items-center rounded-full px-3.5 text-sm font-semibold whitespace-nowrap ${
            v.current ? "bg-surface shadow-sm" : "text-muted hover:text-foreground"
          }`}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

function Kpi({ value, label, lock, wide }: { value: string; label: string; lock?: string; wide?: boolean }) {
  return (
    <div className={`card p-4 sm:p-5 ${wide ? "col-span-2 sm:col-span-1" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="num text-2xl leading-none whitespace-nowrap sm:text-3xl">{value}</div>
        {lock && <LockPill>{lock}</LockPill>}
      </div>
      <div className="mt-1.5 text-sm text-muted">{label}</div>
    </div>
  );
}

/** How the staff is spread over the parts of the club: one bar, a share per part. */
function Spread({ groups, total }: { groups: { group: StaffGroup; count: number }[]; total: number }) {
  return (
    <div className="card col-span-2 p-4 sm:col-span-3 sm:p-5 xl:col-span-1">
      <div className="text-xs text-muted">{t("staff.spread", "Fördelning")}</div>
      <div className="mt-2.5 flex h-3 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
        {groups.map((g) => (
          <span key={g.group} style={{ width: `${(g.count / Math.max(total, 1)) * 100}%`, background: GROUP_SHADES[g.group] }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {groups.map((g) => (
          <li key={g.group} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: GROUP_SHADES[g.group] }} />
            {GROUP_LABELS[g.group]} <span className="num text-muted">{g.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GroupCard({
  group,
  people,
  today,
  base,
  board,
}: {
  group: StaffGroup;
  people: StaffPerson[];
  today: string;
  base: string;
  board: boolean;
}) {
  return (
    <section aria-labelledby={`staff-${group}`} className="card h-full p-5 pt-4">
      <h2 id={`staff-${group}`} className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: GROUP_SHADES[group] }} />
        {GROUP_LABELS[group]}
        <span className="num font-normal text-muted">{people.length}</span>
      </h2>
      <ul className="flex flex-col divide-y divide-border">
        {people.map((p) => {
          const since = p.startedOn ? `${t("staff.since", "sedan")} ${p.startedOn.slice(0, 4)} (${tenure(p.startedOn, today) ?? ""})` : null;
          const row = (
            <>
              <span className="flex min-w-0 items-center">
                <Initials name={p.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block text-xs text-muted sm:truncate">
                    {[p.roleName ?? t("staff.noRole", "Utan roll"), p.title, since].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </span>
              <span className="flex flex-col items-end gap-0.5 text-xs">
                {p.engagement && <span className="rounded-full bg-surface-muted px-2 py-0.5 font-semibold whitespace-nowrap">{ENGAGEMENT_LABELS[p.engagement]}</span>}
                {board && p.pay && (
                  <span className="num whitespace-nowrap">
                    {kronor(p.pay.amount)} <span className="text-muted">{PAY_PERIOD_LABELS[p.pay.period]}</span>
                  </span>
                )}
              </span>
            </>
          );
          const grid = "grid min-h-11 grid-cols-[1fr_auto] items-center gap-x-3 py-1.5";
          return (
            <li key={keyOf(p)}>
              {board ? (
                <Link href={`${base}?person=${keyOf(p)}`} aria-label={`${t("staff.edit", "Ändra")} ${p.name}`} className={`${grid} -mx-2 rounded-lg px-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink`}>
                  {row}
                </Link>
              ) : (
                <div className={grid}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function EditForm({ clubId, person, roles, cancel }: { clubId: string; person: StaffPerson | null; roles: StaffRoleOption[]; cancel: string }) {
  const member = person?.userId ?? null;
  return (
    <section className="card max-w-3xl p-5" aria-label={person ? person.name : t("staff.add", "Lägg till person")}>
      <h2 className="mb-1 text-base font-semibold">{person ? person.name : t("staff.add", "Lägg till person")}</h2>
      {member && (
        <p className="mb-3 text-sm text-muted">
          {person?.roleName ?? t("staff.noRole", "Utan roll")} · {t("staff.memberNote", "namn och roll kommer från personens konto och ändras under Inställningar")}
        </p>
      )}
      <form action={saveStaffPerson.bind(null, clubId)} className="mt-3 flex flex-col gap-4">
        {person?.id && <input type="hidden" name="id" value={person.id} />}
        {member && <input type="hidden" name="user_id" value={member} />}
        <div className="grid gap-3 sm:grid-cols-2">
          {!member && (
            <>
              <label className={label}>
                {t("staff.field.name", "Namn")}
                <input name="name" required maxLength={80} defaultValue={person?.name ?? ""} className={field} />
              </label>
              <label className={label}>
                {t("staff.field.role", "Roll")}
                <select name="staff_role_id" defaultValue={person?.roleId ?? ""} className={field}>
                  <option value="">{t("staff.noRole", "Utan roll")}</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className={label}>
            {t("staff.field.title", "Uppdrag")}
            <input name="title" maxLength={60} placeholder={t("staff.field.titleHint", "t.ex. Ordförande, Kassör, Materialare")} defaultValue={person?.title ?? ""} className={field} />
          </label>
          <label className={label}>
            {t("staff.field.started", "I klubben sedan")}
            <input type="date" name="started_on" defaultValue={person?.startedOn ?? ""} className={field} />
          </label>
          <label className={label}>
            {t("staff.field.engagement", "Form")}
            <select name="engagement" defaultValue={person?.engagement ?? ""} className={field}>
              <option value="">–</option>
              {ENGAGEMENTS.map((e) => (
                <option key={e} value={e}>
                  {ENGAGEMENT_LABELS[e]}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            {t("staff.field.extent", "Omfattning")}
            <input name="extent" maxLength={40} placeholder={t("staff.field.extentHint", "t.ex. 50 % eller 6 h i veckan")} defaultValue={person?.extent ?? ""} className={field} />
          </label>
          <label className={label}>
            {t("staff.field.contract", "Avtal till")}
            <input type="date" name="contract_until" defaultValue={person?.contractUntil ?? ""} className={field} />
          </label>
          <label className={label}>
            {t("staff.field.ended", "Slutade")}
            <input type="date" name="ended_on" defaultValue={person?.endedOn ?? ""} className={field} />
          </label>
        </div>

        <fieldset className="rounded-xl bg-surface-muted p-4">
          <legend className="sr-only">{t("staff.field.pay", "Lön eller arvode")}</legend>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            {t("staff.field.pay", "Lön eller arvode")}
            <LockPill>{t("staff.boardOnly", "Bara styrelsen")}</LockPill>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
            <label className={label}>
              {t("staff.field.amount", "Belopp före skatt, kr")}
              <input name="pay_amount" inputMode="numeric" defaultValue={person?.pay?.amount ?? ""} className={`${field} num text-right`} />
            </label>
            <label className={label}>
              {t("staff.field.period", "Per")}
              <select name="pay_period" defaultValue={person?.pay?.period ?? "month"} className={field}>
                {PAY_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {PAY_PERIOD_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              {t("staff.field.payNote", "Om lönen")}
              <input name="pay_note" maxLength={120} placeholder={t("staff.field.payNoteHint", "t.ex. plus reseersättning")} defaultValue={person?.pay?.note ?? ""} className={field} />
            </label>
          </div>
        </fieldset>

        <label className={label}>
          {t("staff.field.note", "Anteckning")}
          <textarea name="note" rows={2} maxLength={300} defaultValue={person?.note ?? ""} className={`${field} py-2`} />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonPrimary}>{t("board.save", "Spara")}</button>
          <Link href={cancel} className={buttonQuiet}>
            {t("board.cancel", "Avbryt")}
          </Link>
        </div>
      </form>
      {person?.id && (
        <form action={removeStaffPerson.bind(null, clubId, person.id)} className="mt-4 border-t border-border pt-4">
          <button className="text-sm font-semibold text-danger hover:underline">
            {member ? t("staff.clear", "Rensa det styrelsen skrivit om personen") : t("staff.remove", "Ta bort personen ur listan")}
          </button>
        </form>
      )}
    </section>
  );
}
