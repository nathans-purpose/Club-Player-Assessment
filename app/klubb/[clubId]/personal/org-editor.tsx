import Link from "next/link";
import { t } from "@/lib/i18n";
import type { StaffPerson } from "@/lib/personnel/model";
import { flatten, type OrgNode, personKey } from "@/lib/personnel/org";
import { buttonPrimary, buttonQuiet, field, Initials, label } from "../styrelse/ui";
import { placeOrgPerson, removeOrgPerson, removeOrgUnit, saveOrgUnit } from "./actions";

// The board's editor for the organisation chart: make groups, put them under
// each other, choose who leads each group and who is in it. Every group is a
// tile of the same height in a grid, so the page stays even and scrolls only
// up and down.

export function OrgEditor({
  clubId,
  roots,
  people,
  unplaced,
  done,
}: {
  clubId: string;
  roots: OrgNode[];
  people: StaffPerson[];
  unplaced: StaffPerson[];
  done: string;
}) {
  const groups = flatten(roots);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <form action={saveOrgUnit.bind(null, clubId)} className="card flex flex-wrap items-end gap-3 p-4">
          <label className={`${label} min-w-48 flex-1`}>
            {t("staff.org.newGroup", "Ny grupp")}
            <input name="name" required maxLength={60} placeholder={t("staff.org.newGroupHint", "t.ex. U19, Valberedning, Kansli")} className={field} />
          </label>
          <label className={`${label} min-w-48 flex-1`}>
            {t("staff.org.under", "Under")}
            <ParentSelect groups={groups} />
          </label>
          <button className={buttonPrimary}>{t("staff.org.addGroup", "Lägg till grupp")}</button>
          <Link href={done} className={buttonQuiet}>
            {t("staff.org.done", "Klar")}
          </Link>
        </form>
        <div className="card p-4 text-sm">
          <div className="font-semibold">{t("staff.org.unplaced", "Inte placerade")} <span className="num font-normal text-muted">{unplaced.length}</span></div>
          {unplaced.length === 0 ? (
            <p className="mt-1 text-muted">{t("staff.org.allPlaced", "Alla i Personal har en plats i schemat.")}</p>
          ) : (
            <p className="mt-1 text-muted">{unplaced.map((p) => p.name).join(", ")}</p>
          )}
        </div>
      </div>

      <div className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <GroupEditor key={g.id} clubId={clubId} node={g} groups={groups} people={people} />
        ))}
      </div>
    </div>
  );
}

/**
 * Where a group sits: right under a group, or under one person in that group
 * (e.g. Ekonomi under the board's CFO), who then shows as responsible for it.
 */
function ParentSelect({ groups, node }: { groups: OrgNode[]; node?: OrgNode }) {
  // A group cannot go under itself or under a group below it.
  const below = new Set(node ? flatten([node]).map((n) => n.id) : []);
  const current = node?.parentId ? (node.responsible ? `${node.parentId}:${node.responsible.memberId}` : node.parentId) : "";
  return (
    <select name="parent" defaultValue={current} className={field}>
      <option value="">{t("staff.org.top", "Högst upp")}</option>
      {groups
        .filter((g) => !below.has(g.id))
        .map((g) => {
          const people = [...(g.lead ? [g.lead] : []), ...g.members];
          return (
            <optgroup key={g.id} label={`${"– ".repeat(g.depth)}${g.name}`}>
              <option value={g.id}>{g.name}</option>
              {people.map((p) => (
                <option key={p.memberId} value={`${g.id}:${p.memberId}`}>
                  {g.name} › {p.name}
                  {p.title ? ` (${p.title})` : ""}
                </option>
              ))}
            </optgroup>
          );
        })}
    </select>
  );
}

function GroupEditor({ clubId, node, groups, people }: { clubId: string; node: OrgNode; groups: OrgNode[]; people: StaffPerson[] }) {
  const placed = [...(node.lead ? [{ ...node.lead, lead: true }] : []), ...node.members.map((m) => ({ ...m, lead: false }))];
  const here = new Set(placed.map((p) => p.key));
  const free = people.filter((p) => !here.has(personKey(p)));
  return (
    <section aria-label={node.name} className="card flex h-full flex-col gap-3 p-4">
      <form action={saveOrgUnit.bind(null, clubId)} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        <input type="hidden" name="id" value={node.id} />
        <label className={label}>
          {t("staff.org.name", "Grupp")}
          <input name="name" required maxLength={60} defaultValue={node.name} className={`${field} font-semibold text-foreground`} />
        </label>
        <label className={label}>
          {t("staff.org.under", "Under")}
          <ParentSelect groups={groups} node={node} />
        </label>
        <button className={buttonQuiet}>{t("board.save", "Spara")}</button>
      </form>

      <ul className="flex flex-1 flex-col divide-y divide-border">
        {placed.length === 0 && <li className="py-2 text-sm text-muted">{t("staff.org.empty", "Ingen i gruppen ännu.")}</li>}
        {placed.map((p) => (
          <li key={p.memberId} className="flex min-h-10 items-center justify-between gap-2 py-1">
            <span className="flex min-w-0 items-center">
              <Initials name={p.name} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {p.name}
                  {p.lead && <span className="ml-1.5 rounded-full bg-tile px-1.5 py-px text-[10px] font-bold text-primary-ink uppercase">{t("staff.org.leads", "Leder")}</span>}
                </span>
                <span className="block truncate text-xs text-muted">{p.title ?? p.roleName ?? t("staff.noRole", "Utan roll")}</span>
              </span>
            </span>
            <form action={removeOrgPerson.bind(null, clubId, p.memberId)}>
              <button aria-label={`${t("staff.org.takeOut", "Ta bort ur gruppen")}: ${p.name}`} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-muted hover:text-danger">
                ×
              </button>
            </form>
          </li>
        ))}
      </ul>

      {free.length > 0 && (
        <form action={placeOrgPerson.bind(null, clubId, node.id)} className="flex flex-col gap-2 rounded-xl bg-surface-muted p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className={label}>
              {t("staff.org.person", "Person")}
              <select name="person" required className={field}>
                {free.map((p) => (
                  <option key={personKey(p)} value={personKey(p)}>
                    {p.name}
                    {p.roleName ? ` (${p.roleName})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              {t("staff.org.task", "Uppgift i gruppen")}
              <input name="title" maxLength={60} placeholder={t("staff.org.taskHint", "t.ex. Ordförande")} className={field} />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" name="lead" value="1" className="size-4 accent-[var(--primary)]" />
              {t("staff.org.makeLead", "Leder gruppen")}
            </label>
            <button className={buttonQuiet}>{t("staff.org.place", "Lägg till")}</button>
          </div>
        </form>
      )}

      <form action={removeOrgUnit.bind(null, clubId, node.id)} className="border-t border-border pt-2">
        <button className="text-xs font-semibold text-danger hover:underline">
          {node.children.length > 0
            ? t("staff.org.removeWithChildren", "Ta bort gruppen och grupperna under den")
            : t("staff.org.remove", "Ta bort gruppen")}
        </button>
      </form>
    </section>
  );
}
