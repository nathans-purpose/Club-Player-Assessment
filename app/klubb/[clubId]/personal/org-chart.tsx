import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import type { OrgNode, OrgPerson } from "@/lib/personnel/org";
import { Initials } from "../styrelse/ui";
import { OrgLines } from "./org-lines";
import { EditWindows, GroupTarget, groupPopover, type OrgEdit, PersonTarget, personPopover, Trigger } from "./org-edit";

// Organisation chart in Personal (TJ, 2026-12-25, after TJ's example picture):
// person cards with their task, groups with the number of people under them,
// and dotted lines between the levels.
//
// No sideways scrolling (TJ's rule): only the level under the top spreads out
// in a row, its columns share the width; everything further down stacks in
// its column. On phones and narrow windows the whole chart stacks.

/** The top in the club colour, the next level lighter, then plain. */
const tone = (depth: number) =>
  depth === 0
    ? "var(--primary)"
    : depth === 1
      ? "color-mix(in srgb, var(--primary) 55%, var(--surface))"
      : "color-mix(in srgb, var(--muted) 45%, var(--surface))";

const dotted = "border-dotted border-[color-mix(in_srgb,var(--muted)_70%,transparent)]";

/** Set while the board changes the chart: groups and people become buttons (org-edit.tsx). */
type E = { e?: OrgEdit };

export function OrgChart({ roots, edit }: { roots: OrgNode[]; edit?: OrgEdit }) {
  // A tall tree scrolls down inside its own area on the computer, never sideways (TJ, 2026-12-25).
  return (
    <>
      <div className={`flex flex-col gap-8 ${edit ? "lg:max-h-[calc(100dvh-13rem)]" : "lg:max-h-[calc(100dvh-8.5rem)]"} lg:overflow-x-hidden lg:overflow-y-auto lg:px-1 lg:pt-1 lg:pb-2`}>
        {roots.map((root) => (
          <div key={root.id}>
            <div className="max-lg:hidden">
              <OrgLines>
                <WideTree node={root} e={edit} />
              </OrgLines>
            </div>
            <div className="lg:hidden">
              <Stacked node={root} e={edit} />
            </div>
          </div>
        ))}
      </div>
      {edit && !edit.moving && <EditWindows roots={roots} e={edit} />}
    </>
  );
}

/** How many tiles a group spreads over in the wide chart: one per group two levels down. */
const spread = (node: OrgNode): number =>
  node.depth >= 2 || node.children.length === 0 ? 1 : node.children.reduce((sum, c) => sum + spread(c), 0);

/**
 * The wide chart: the top group in the middle, its groups side by side below
 * it, and their groups side by side again as tiles of the same height. A
 * column gets as much width as it has tiles. Further down, groups stack
 * inside their tile.
 */
function WideTree({ node, e }: { node: OrgNode } & E) {
  // A group at the second level, or one with nothing under it, ends in a tile.
  if (node.depth >= 2 || (node.depth > 0 && node.children.length === 0)) return <Tile node={node} e={e} />;
  // The group's other people sit in a row on both sides of its line, never on it.
  // Someone with a group under them goes at the end nearest that group, and
  // their own line runs from them down to it (OrgLines).
  const half = node.children.length / 2;
  const sideOf = new Map(node.children.flatMap((c, i) => (c.responsible ? [[c.responsible.memberId, i < half ? "left" : "right"] as const] : [])));
  const plain = node.members.filter((m) => !sideOf.has(m.memberId));
  const cut = Math.ceil(plain.length / 2);
  const left = [...node.members.filter((m) => sideOf.get(m.memberId) === "left"), ...plain.slice(0, cut)];
  const right = [...plain.slice(cut), ...node.members.filter((m) => sideOf.get(m.memberId) === "right")];
  const anchor = [`g-${node.id}`, node.lead ? `m-${node.lead.memberId}` : ""].join(" ").trim();
  const top = node.lead ? `m-${node.lead.memberId}` : `g-${node.id}`;
  const chips = (people: OrgPerson[], side: "left" | "right") => (
    <ul className={`flex min-w-0 flex-1 flex-wrap gap-2 ${side === "left" ? "justify-end" : "justify-start"}`}>
      {people.map((m) => (
        <li key={m.memberId} className="flex flex-col items-center">
          {/* Everyone in the group hangs from its leader (TJ, 2026-12-25). */}
          <span aria-hidden="true" className="block h-0 w-0" data-org-child={top} data-org-kind="member" />
          <MemberChip person={m} e={e} />
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label={node.name} className="flex w-full flex-col items-center">
      <div data-org-anchor={anchor} className="flex w-full flex-col items-center">
        <GroupPill node={node} e={e} />
        {node.lead && <Stem />}
        {node.lead && <LeadCard person={node.lead} depth={node.depth} e={e} />}
      </div>
      {node.members.length > 0 && (
        <div className="mt-7 flex w-full items-start">
          {chips(left, "left")}
          {/* The group's line passes down through this gap. */}
          <span aria-hidden="true" className="w-10 shrink-0" />
          {chips(right, "right")}
        </div>
      )}
      {node.children.length > 0 && (
        <ul className="mt-4 flex w-full flex-1 items-stretch">
          {node.children.map((child) => (
            <li key={child.id} className="flex min-w-0 flex-col items-center px-1.5 pt-10" style={{ flex: `${spread(child)} 1 0` }}>
              <span
                aria-hidden="true"
                className="block h-0 w-0"
                data-org-child={child.responsible ? `m-${child.responsible.memberId}` : `g-${node.id}`}
                data-org-kind={child.responsible ? "person" : "group"}
              />
              <WideTree node={child} e={e} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A group at the bottom of the wide chart: its leader, the group, and a tile with its people and any groups under it. */
function Tile({ node, e }: { node: OrgNode } & E) {
  const hasBody = node.members.length > 0 || node.children.length > 0;
  return (
    <section aria-label={node.name} className="flex w-full max-w-[20rem] flex-1 flex-col items-center">
      <GroupPill node={node} e={e} />
      {node.lead && <Stem />}
      {node.lead && <LeadCard person={node.lead} depth={node.depth} e={e} />}
      {/* Nothing more under the group: the tree simply ends here (TJ, 2026-12-25). */}
      {hasBody && (
        <>
          <Stem short />
          <div className="card flex w-full flex-1 flex-col gap-3 p-3">
            {node.members.length > 0 && <MemberList people={node.members} e={e} />}
            {node.children.map((c) => (
              <Branch key={c.id} node={c} e={e} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** A group further down: a dotted line on the left, its leader and people, its own groups indented. */
function Branch({ node, e }: { node: OrgNode } & E) {
  return (
    <section aria-label={node.name} className={`border-l-2 pl-3 ${dotted}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Editable e={e} target={groupPopover(node.id)} label={`${t("staff.org.change", "Ändra")} ${node.name}`} className="min-w-0 rounded-md px-1 -mx-1">
          <h3 className="truncate text-sm font-semibold">
            <Level depth={node.depth} />
            {node.name}
          </h3>
        </Editable>
        {e && <GroupTarget node={node} e={e} />}
        <Count n={node.total} depth={node.depth} />
      </div>
      {node.responsible && (
        <p className="-mt-1 mb-1 text-xs text-muted">
          {t("staff.org.under", "Under")} {node.responsible.name}
        </p>
      )}
      {node.lead && <MemberRow person={node.lead} lead e={e} />}
      {node.members.length > 0 && <MemberList people={node.members} e={e} />}
      {node.children.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          {node.children.map((c) => (
            <Branch key={c.id} node={c} e={e} />
          ))}
        </div>
      )}
    </section>
  );
}

/** The phone and narrow windows: the same tree, top to bottom. */
function Stacked({ node, e }: { node: OrgNode } & E) {
  return (
    <section aria-label={node.name} className="flex flex-col gap-2">
      {node.responsible && (
        <p className="text-xs text-muted">
          {t("staff.org.under", "Under")} <span className="font-semibold text-foreground">{node.responsible.name}</span>
          {node.responsible.title ? ` · ${node.responsible.title}` : ""}
        </p>
      )}
      <div className="flex items-center gap-2">
        <GroupPill node={node} inline e={e} />
      </div>
      {node.lead && <LeadCard person={node.lead} depth={node.depth} e={e} />}
      {node.members.length > 0 && (
        <div className="card p-3">
          <MemberList people={node.members} e={e} />
        </div>
      )}
      {node.children.length > 0 && (
        <div className={`ml-3 flex flex-col gap-4 border-l-2 pt-1 pl-4 ${dotted}`}>
          {node.children.map((c) => (
            <Stacked key={c.id} node={c} e={e} />
          ))}
        </div>
      )}
    </section>
  );
}

function Stem({ short }: { short?: boolean }) {
  return <span aria-hidden="true" className={`${short ? "h-3" : "h-5"} border-l-2 ${dotted}`} />;
}

/** A leader: picture circle on the left edge, the task as a tag in the corner, as in TJ's example. */
function LeadCard({ person, depth, e }: { person: OrgPerson; depth: number } & E) {
  const color = tone(depth);
  const tag = person.title ?? person.roleName;
  const card = (
    <span className="relative block w-full pl-6">
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-0 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border-[3px] bg-tile text-sm font-semibold text-primary-ink"
        style={{ borderColor: color }}
      >
        {initials(person.name)}
      </span>
      <span className="relative block min-h-16 rounded-2xl border-[3px] bg-surface py-3 pr-3 pl-9 shadow-sm" style={{ borderColor: color }}>
        {tag && (
          <span
            className="absolute -top-[3px] right-3 max-w-[70%] truncate rounded-b-md px-2 py-0.5 text-[10px] font-bold tracking-wide text-on-primary uppercase"
            style={{ background: color }}
          >
            {tag}
          </span>
        )}
        <span className="mt-2 block truncate text-sm font-semibold">{person.name}</span>
      </span>
    </span>
  );
  return (
    <div className="flex w-full max-w-64 flex-col items-center gap-1.5">
      <Editable e={e} target={personPopover(person.memberId)} label={`${t("staff.org.change", "Ändra")} ${person.name}`} className="w-full">
        {card}
      </Editable>
      {e && <PersonTarget person={person} e={e} />}
    </div>
  );
}

/** In edit mode a part of the chart opens its window when pressed; otherwise it is just shown. */
function Editable({ e, target, label, className, children }: { e?: OrgEdit; target: string; label: string; className?: string; children: ReactNode }) {
  if (!e || e.moving) return <span className={`block ${className ?? ""}`}>{children}</span>;
  return (
    <Trigger target={target} label={label} className={className}>
      {children}
    </Trigger>
  );
}

/** A group, with the number of people in it and under it on its lower edge. */
function GroupPill({ node, inline, e }: { node: OrgNode; inline?: boolean } & E) {
  return (
    <div className={`flex items-center gap-2 ${inline ? "" : "flex-col"}`}>
      <div className={`relative ${inline ? "" : "pb-2.5"}`}>
        <Editable e={e} target={groupPopover(node.id)} label={`${t("staff.org.change", "Ändra")} ${node.name}`} className="rounded-xl">
          <span
            role="heading"
            aria-level={2}
            className="block rounded-xl border-2 bg-surface px-5 py-2 text-center text-sm font-semibold whitespace-nowrap"
            style={{ borderColor: tone(node.depth + (node.depth === 0 ? 0 : 1)) }}
          >
            <Level depth={node.depth} />
            {node.name}
            {inline && <span className="num ml-2 font-normal text-muted">{node.total}</span>}
          </span>
        </Editable>
        {!inline && (
          <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2">
            <Count n={node.total} depth={node.depth} />
          </span>
        )}
      </div>
      {e && <GroupTarget node={node} e={e} />}
    </div>
  );
}

/**
 * The level in the tree, counted from the top (Styrelse = 1, the groups under
 * it = 2 …), so the club can talk about "nivå 3" (TJ, 2026-12-25). Kept small.
 */
function Level({ depth }: { depth: number }) {
  return (
    <span title={t("staff.org.levelTitle", "Nivå {n}").replace("{n}", String(depth + 1))} className="num mr-1.5 align-middle text-[10px] font-semibold text-muted">
      <span className="sr-only">{t("staff.org.level", "Nivå")} </span>N{depth + 1}
    </span>
  );
}

function Count({ n, depth }: { n: number; depth: number }) {
  return (
    <span
      title={t("staff.org.count", "{n} personer").replace("{n}", String(n))}
      className="num grid size-6 place-items-center rounded-full text-[11px] font-semibold text-on-primary ring-2 ring-[var(--background)]"
      style={{ background: depth === 0 ? "var(--primary)" : "color-mix(in srgb, var(--foreground) 70%, var(--surface))" }}
    >
      {n}
    </span>
  );
}

function MemberList({ people, e }: { people: OrgPerson[] } & E) {
  return (
    <ul className="flex flex-col">
      {people.map((p) => (
        <li key={p.memberId}>
          <MemberRow person={p} e={e} />
        </li>
      ))}
    </ul>
  );
}

function MemberRow({ person, lead, e }: { person: OrgPerson; lead?: boolean } & E) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <Editable e={e} target={personPopover(person.memberId)} label={`${t("staff.org.change", "Ändra")} ${person.name}`} className="min-w-0 flex-1 rounded-lg">
        <MemberRowBody person={person} lead={lead} />
      </Editable>
      {e && <PersonTarget person={person} e={e} />}
    </div>
  );
}

function MemberRowBody({ person, lead }: { person: OrgPerson; lead?: boolean }) {
  return (
    <span className="flex min-h-9 min-w-0 items-center py-0.5">
      <Initials name={person.name} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">
          {person.name}
          {lead && <span className="ml-1.5 rounded-full bg-tile px-1.5 py-px text-[10px] font-bold text-primary-ink uppercase">{t("staff.org.leads", "Leder")}</span>}
        </span>
        <span className="block truncate text-xs text-muted">{person.title ?? person.roleName ?? t("staff.noRole", "Utan roll")}</span>
      </span>
    </span>
  );
}

function MemberChip({ person, e }: { person: OrgPerson } & E) {
  return (
    <div className="flex items-center gap-1.5">
      <Editable e={e} target={personPopover(person.memberId)} label={`${t("staff.org.change", "Ändra")} ${person.name}`} className="rounded-full">
        <span data-org-anchor={`m-${person.memberId}`} className="flex items-center rounded-full border border-border bg-surface py-1 pr-3 pl-1">
          <Initials name={person.name} />
          <span className="text-sm font-medium">{person.name}</span>
          {(person.title ?? person.roleName) && <span className="ml-1.5 text-xs text-muted">{person.title ?? person.roleName}</span>}
        </span>
      </Editable>
      {e && <PersonTarget person={person} e={e} />}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
