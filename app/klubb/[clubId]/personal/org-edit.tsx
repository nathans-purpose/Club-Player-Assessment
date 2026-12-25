import Link from "next/link";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import type { StaffRoleOption } from "@/lib/personnel/data";
import type { StaffPerson } from "@/lib/personnel/model";
import { flatten, type OrgNode, type OrgPerson, personKey } from "@/lib/personnel/org";
import { buttonPrimary, buttonQuiet, field, label } from "../styrelse/ui";
import {
  addOrgPerson,
  addOrgUnit,
  moveOrgPerson,
  moveOrgUnit,
  removeOrgPerson,
  removeOrgUnit,
  renameOrgUnit,
  updateOrgPerson,
} from "./actions";

// Changing the organisation chart right in the chart (TJ, 2026-12-25): the
// chart looks the same while it is changed. Press a group or a person and a
// small window opens with what can be done there. Moving is done by pressing
// "Flytta" and then "Hit" at the new place in the chart, so it works with a
// finger and a keyboard as well as a mouse. People who are not in Personal
// yet are added right here and land in Personal's list too.

/** What is being moved: a group ("g") or a person's place in a group ("m"). */
export type Moving = { kind: "group"; id: string; name: string; below: Set<string> } | { kind: "person"; id: string; name: string; unitId: string };

export type OrgEdit = {
  clubId: string;
  base: string;
  moving: Moving | null;
  people: StaffPerson[];
  roles: StaffRoleOption[];
};

/** Reads "?flytta=g-<id>" or "?flytta=m-<id>" against the tree. */
export function readMoving(value: unknown, roots: OrgNode[]): Moving | null {
  if (typeof value !== "string") return null;
  const groups = flatten(roots);
  if (value.startsWith("g-")) {
    const g = groups.find((n) => n.id === value.slice(2));
    return g ? { kind: "group", id: g.id, name: g.name, below: new Set(flatten([g]).map((n) => n.id)) } : null;
  }
  if (value.startsWith("m-")) {
    const id = value.slice(2);
    for (const g of groups) {
      const p = [...(g.lead ? [g.lead] : []), ...g.members].find((m) => m.memberId === id);
      if (p) return { kind: "person", id, name: p.name, unitId: g.id };
    }
  }
  return null;
}

export const groupPopover = (id: string) => `org-g-${id}`;
export const personPopover = (memberId: string) => `org-p-${memberId}`;

/** Makes a group or a person in the chart a button that opens its window. */
export function Trigger({ target, label: name, children, className = "" }: { target: string; label: string; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      popoverTarget={target}
      aria-label={name}
      className={`group/edit relative block cursor-pointer rounded-2xl text-left outline-offset-2 hover:outline-2 hover:outline-dashed hover:outline-primary focus-visible:outline-2 focus-visible:outline-primary-ink ${className}`}
    >
      {children}
    </button>
  );
}

const hitButton =
  "inline-flex min-h-8 items-center gap-1 rounded-full bg-primary px-3 text-xs font-bold text-on-primary shadow-sm hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/** While a group is moved: "Hit" on every group it may go under. While a person is moved: on every other group. */
export function GroupTarget({ node, e }: { node: OrgNode; e: OrgEdit }) {
  const m = e.moving;
  if (!m) return null;
  if (m.kind === "group" && !m.below.has(node.id)) {
    return (
      <form action={moveOrgUnit.bind(null, e.clubId, m.id, node.id, null)}>
        <button className={hitButton} aria-label={`${t("staff.org.moveHere", "Flytta hit")}: ${t("staff.org.under", "under")} ${node.name}`}>
          ↓ {t("staff.org.here", "Hit")}
        </button>
      </form>
    );
  }
  if (m.kind === "person" && m.unitId !== node.id) {
    return (
      <form action={moveOrgPerson.bind(null, e.clubId, m.id, node.id)}>
        <button className={hitButton} aria-label={`${t("staff.org.moveHere", "Flytta hit")}: ${node.name}`}>
          ↓ {t("staff.org.here", "Hit")}
        </button>
      </form>
    );
  }
  return null;
}

/** While a group is moved: "Hit" on every person it may hang under. */
export function PersonTarget({ person, e }: { person: OrgPerson; e: OrgEdit }) {
  const m = e.moving;
  if (!m || m.kind !== "group" || m.below.has(person.unitId)) return null;
  return (
    <form action={moveOrgUnit.bind(null, e.clubId, m.id, person.unitId, person.memberId)}>
      <button className={hitButton} aria-label={`${t("staff.org.moveHere", "Flytta hit")}: ${t("staff.org.under", "under")} ${person.name}`}>
        ↓ {t("staff.org.here", "Hit")}
      </button>
    </form>
  );
}

/** The bar above the chart while it is changed. */
export function EditBar({ e, done, unplacedCount }: { e: OrgEdit; done: string; unplacedCount: number }) {
  const m = e.moving;
  const edit = `${e.base}?redigera=1`;
  if (m) {
    return (
      <div className="card flex flex-wrap items-center gap-3 p-3 text-sm" role="status">
        <span className="font-semibold">
          {t("staff.org.moving", "Flyttar {name}.").replace("{name}", m.name)}
        </span>
        <span className="text-muted">
          {m.kind === "group"
            ? t("staff.org.movingGroupHint", "Tryck Hit på gruppen eller personen den ska ligga under.")
            : t("staff.org.movingPersonHint", "Tryck Hit på gruppen personen ska till.")}
        </span>
        <span className="ml-auto flex gap-2">
          {m.kind === "group" && (
            <form action={moveOrgUnit.bind(null, e.clubId, m.id, null, null)}>
              <button className={buttonQuiet}>{t("staff.org.toTop", "Högst upp")}</button>
            </form>
          )}
          <Link href={edit} className={buttonQuiet}>
            {t("board.cancel", "Avbryt")}
          </Link>
        </span>
      </div>
    );
  }
  return (
    <div className="card flex flex-wrap items-center gap-3 p-3 text-sm">
      <span className="text-muted">
        {t("staff.org.editHint", "Tryck på en grupp eller en person i schemat för att ändra, lägga till eller flytta.")}
        {unplacedCount > 0 && ` ${t("staff.org.unplacedHint", "{n} i Personal har ingen plats än.").replace("{n}", String(unplacedCount))}`}
      </span>
      <span className="ml-auto flex flex-wrap gap-2">
        <button type="button" popoverTarget="org-new-top" className={buttonQuiet}>
          + {t("staff.org.newTop", "Ny grupp högst upp")}
        </button>
        <Link href={done} className={buttonPrimary}>
          {t("staff.org.done", "Klar")}
        </Link>
      </span>
      <Window id="org-new-top" title={t("staff.org.newTop", "Ny grupp högst upp")}>
        <NewGroupForm action={addOrgUnit.bind(null, e.clubId, null, null)} />
      </Window>
    </div>
  );
}

/**
 * Titles offered in the task field (TJ, 2026-12-25: clearer words than the role
 * name). The title is only what the person is called; their role still decides
 * what they may do. Anything else can be typed.
 */
export const ORG_TITLES = [
  "Ordförande",
  "Vice ordförande",
  "Klubbchef (CEO)",
  "Ekonomiansvarig (CFO)",
  "Kassör",
  "Sekreterare",
  "Ledamot",
  "Suppleant",
  "Sportchef",
  "Huvudtränare",
  "Assisterande tränare",
  "Målvaktstränare",
  "Fystränare",
  "Huvudscout",
  "Scout",
  "Analytiker",
  "Fysioterapeut",
  "Marknadsansvarig",
];
const TITLE_LIST = "org-titles";

/** Every group's and person's window, once each, outside the chart (the chart is drawn twice: wide and stacked). */
export function EditWindows({ roots, e }: { roots: OrgNode[]; e: OrgEdit }) {
  const groups = flatten(roots);
  // Where each person already sits, so the same person can be added to more groups knowingly.
  const placedIn = new Map<string, string[]>();
  for (const g of groups) for (const p of [...(g.lead ? [g.lead] : []), ...g.members]) placedIn.set(p.key, [...(placedIn.get(p.key) ?? []), g.name]);
  return (
    <>
      <datalist id={TITLE_LIST}>
        {ORG_TITLES.map((title) => (
          <option key={title} value={title} />
        ))}
      </datalist>
      {groups.map((g) => (
        <GroupWindow key={g.id} node={g} e={e} placedIn={placedIn} />
      ))}
      {groups.flatMap((g) => [...(g.lead ? [g.lead] : []), ...g.members].map((p) => <PersonWindow key={p.memberId} person={p} group={g} e={e} />))}
    </>
  );
}

/** A small window in the middle of the screen; Esc or Stäng closes it. */
function Window({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div
      id={id}
      popover="auto"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-border bg-surface p-5 text-foreground shadow-2xl backdrop:bg-black/35"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        <button type="button" popoverTarget={id} popoverTargetAction="hide" className="-mt-1 -mr-2 grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-muted" aria-label={t("common.close", "Stäng")}>
          ×
        </button>
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

function NewGroupForm({ action }: { action: (form: FormData) => Promise<void> }) {
  return (
    <form action={action} className="flex gap-2">
      <input name="name" required maxLength={60} aria-label={t("staff.org.groupName", "Gruppens namn")} placeholder={t("staff.org.newGroupHint", "t.ex. U19, Valberedning, Kansli")} className={field} />
      <button className={`${buttonPrimary} shrink-0`}>{t("staff.org.add", "Lägg till")}</button>
    </form>
  );
}

/** A person's task in the group and whether they lead it, on one row. */
function TaskAndLead() {
  return (
    <div className="flex items-center gap-3">
      <input name="title" list={TITLE_LIST} maxLength={60} aria-label={t("staff.org.task", "Titel i gruppen")} placeholder={t("staff.org.taskHint", "Titel, t.ex. Ordförande")} className={field} />
      <label className="flex min-h-10 shrink-0 items-center gap-2 text-sm">
        <input type="checkbox" name="lead" value="1" className="size-4 accent-[var(--primary)]" />
        {t("staff.org.makeLead", "Leder gruppen")}
      </label>
    </div>
  );
}

function GroupWindow({ node, e, placedIn }: { node: OrgNode; e: OrgEdit; placedIn: Map<string, string[]> }) {
  const here = new Set([...(node.lead ? [node.lead] : []), ...node.members].map((p) => p.key));
  const free = e.people.filter((p) => !here.has(personKey(p)));
  return (
    <Window id={groupPopover(node.id)} title={node.name}>
      <Section title={t("staff.org.addPerson", "Lägg till person")}>
        {free.length > 0 && (
          <form action={addOrgPerson.bind(null, e.clubId, node.id)} className="flex flex-col gap-2">
            <div className="flex gap-2">
              <select name="person" required defaultValue="" aria-label={t("staff.org.fromList", "Person från Personal")} className={field}>
                <option value="" disabled>
                  {t("staff.org.pick", "Välj från Personal …")}
                </option>
                {free.map((p) => (
                  <option key={personKey(p)} value={personKey(p)}>
                    {p.name}
                    {p.roleName ? ` (${p.roleName})` : ""}
                    {placedIn.has(personKey(p)) ? ` · ${t("staff.org.alsoIn", "finns i")} ${placedIn.get(personKey(p))!.join(", ")}` : ""}
                  </option>
                ))}
              </select>
              <button className={`${buttonPrimary} shrink-0`}>{t("staff.org.add", "Lägg till")}</button>
            </div>
            <TaskAndLead />
          </form>
        )}
        <details className="rounded-xl bg-surface-muted p-3" open={free.length === 0}>
          <summary className="cursor-pointer text-sm font-semibold">+ {t("staff.org.newPerson", "Ny person som inte finns i Personal")}</summary>
          <form action={addOrgPerson.bind(null, e.clubId, node.id)} className="mt-3 flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <label className={label}>
                {t("staff.field.name", "Namn")}
                <input name="new_name" required maxLength={80} className={field} />
              </label>
              <label className={label}>
                {t("staff.field.role", "Roll")}
                <select name="staff_role_id" defaultValue="" className={field}>
                  <option value="">{t("staff.noRole", "Utan roll")}</option>
                  {e.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <TaskAndLead />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">{t("staff.org.newPersonNote", "Läggs också till i Personal.")}</span>
              <button className={`${buttonPrimary} shrink-0`}>{t("staff.org.add", "Lägg till")}</button>
            </div>
          </form>
        </details>
      </Section>

      <Section title={t("staff.org.newGroupUnder", "Ny grupp under {name}").replace("{name}", node.name)}>
        <NewGroupForm action={addOrgUnit.bind(null, e.clubId, node.id, null)} />
      </Section>

      <Section title={t("staff.org.group", "Gruppen")}>
        <form action={renameOrgUnit.bind(null, e.clubId, node.id)} className="flex gap-2">
          <input name="name" required maxLength={60} defaultValue={node.name} aria-label={t("staff.org.groupName", "Gruppens namn")} className={field} />
          <button className={`${buttonQuiet} shrink-0`}>{t("staff.org.rename", "Byt namn")}</button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href={`${e.base}?redigera=1&flytta=g-${node.id}`} className={buttonQuiet}>
            ↕ {t("staff.org.move", "Flytta gruppen")}
          </Link>
          <form action={removeOrgUnit.bind(null, e.clubId, node.id)}>
            <button className="min-h-10 text-sm font-semibold text-danger hover:underline">
              {node.children.length > 0 ? t("staff.org.removeWithChildren", "Ta bort med grupperna under") : t("staff.org.remove", "Ta bort gruppen")}
            </button>
          </form>
        </div>
      </Section>
    </Window>
  );
}

function PersonWindow({ person, group, e }: { person: OrgPerson; group: OrgNode; e: OrgEdit }) {
  return (
    <Window id={personPopover(person.memberId)} title={person.name}>
      <p className="-mt-2 text-sm text-muted">
        {[person.roleName, group.name].filter(Boolean).join(" · ")}
      </p>
      <Section title={t("staff.org.inGroup", "I gruppen")}>
        <form action={updateOrgPerson.bind(null, e.clubId, group.id, person.memberId)} className="flex flex-col gap-2">
          <label className={label}>
            {t("staff.org.task", "Titel i gruppen")}
            <input name="title" list={TITLE_LIST} maxLength={60} defaultValue={person.title ?? ""} placeholder={t("staff.org.taskHint", "Välj eller skriv, t.ex. Ordförande")} className={field} />
          </label>
          <div className="flex items-center justify-between gap-2">
            <label className="flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" name="lead" value="1" defaultChecked={person.lead} className="size-4 accent-[var(--primary)]" />
              {t("staff.org.makeLead", "Leder gruppen")}
            </label>
            <button className={buttonPrimary}>{t("board.save", "Spara")}</button>
          </div>
        </form>
      </Section>

      <Section title={t("staff.org.newGroupUnderPerson", "Ny grupp under {name}").replace("{name}", person.name)}>
        <NewGroupForm action={addOrgUnit.bind(null, e.clubId, group.id, person.memberId)} />
      </Section>

      <Section title={t("staff.org.place", "Platsen")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href={`${e.base}?redigera=1&flytta=m-${person.memberId}`} className={buttonQuiet}>
            ↕ {t("staff.org.movePerson", "Flytta till annan grupp")}
          </Link>
          <form action={removeOrgPerson.bind(null, e.clubId, person.memberId)}>
            <button className="min-h-10 text-sm font-semibold text-danger hover:underline">{t("staff.org.takeOut", "Ta bort ur gruppen")}</button>
          </form>
        </div>
        <Link href={`${e.base}?person=${person.key}`} className="text-sm font-semibold text-primary-ink hover:underline">
          {t("staff.org.details", "Ändra uppgifter i Personal")} →
        </Link>
      </Section>
    </Window>
  );
}
