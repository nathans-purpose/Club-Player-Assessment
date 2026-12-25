// Organisation chart in Personal (TJ, 2026-12-25): the club's structure as a
// tree of groups, each with a leader and members taken from the staff list.
// Pure functions; the database (20270120000000_club_org_chart.sql) decides who
// may read and write. Nothing here gives rights yet: that is TJ's next step.

import { groupOf, hasLeft, type StaffGroup, type StaffPerson } from "./model";

export type OrgUnitRow = {
  id: string;
  parentId: string | null;
  /** A person in the group above who is responsible for this group and everything under it. */
  parentMemberId?: string | null;
  name: string;
  sortOrder: number;
};
export type OrgMemberRow = {
  id: string;
  unitId: string;
  /** "u-<user id>" for members, "s-<row id>" for hand-added people, as in Personal. */
  personKey: string;
  isLead: boolean;
  title: string | null;
  sortOrder: number;
};

export type OrgPerson = {
  memberId: string;
  /** The group the person sits in. */
  unitId: string;
  lead: boolean;
  key: string;
  name: string;
  roleName: string | null;
  title: string | null;
};

export type OrgNode = {
  id: string;
  parentId: string | null;
  name: string;
  depth: number;
  /** The person in the group above that this group hangs under, if chosen. */
  responsible: OrgPerson | null;
  lead: OrgPerson | null;
  members: OrgPerson[];
  children: OrgNode[];
  /** Different people in the group and every group under it, the leader included. */
  total: number;
};

/** A person's key in the address and in club_org_members. */
export const personKey = (p: Pick<StaffPerson, "userId" | "id">) => (p.userId ? `u-${p.userId}` : `s-${p.id}`);

/** Builds the tree. Members who have left the club or the list are left out. */
export function buildOrgTree(units: readonly OrgUnitRow[], members: readonly OrgMemberRow[], people: readonly StaffPerson[], today: string): OrgNode[] {
  const byKey = new Map(people.filter((p) => !hasLeft(p, today)).map((p) => [personKey(p), p]));
  const sorted = [...units].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "sv"));
  const ids = new Set(units.map((u) => u.id));
  const make = (u: OrgUnitRow, depth: number, seen: Set<string>, above: OrgPerson[]): OrgNode => {
    const placed = members
      .filter((m) => m.unitId === u.id && byKey.has(m.personKey))
      .sort((a, b) => a.sortOrder - b.sortOrder || byKey.get(a.personKey)!.name.localeCompare(byKey.get(b.personKey)!.name, "sv"))
      .map((m) => {
        const p = byKey.get(m.personKey)!;
        return { row: m, person: { memberId: m.id, unitId: m.unitId, lead: m.isLead, key: m.personKey, name: p.name, roleName: p.roleName, title: m.title ?? p.title } };
      });
    const next = new Set(seen).add(u.id);
    const here = placed.map((x) => x.person);
    const children = sorted.filter((c) => c.parentId === u.id && !next.has(c.id)).map((c) => make(c, depth + 1, next, here));
    const node: OrgNode = {
      id: u.id,
      parentId: u.parentId,
      name: u.name,
      depth,
      responsible: (u.parentMemberId && above.find((p) => p.memberId === u.parentMemberId)) || null,
      lead: placed.find((x) => x.row.isLead)?.person ?? null,
      members: placed.filter((x) => !x.row.isLead).map((x) => x.person),
      children,
      total: 0,
    };
    node.total = peopleIn(node).size;
    return node;
  };
  // Groups whose parent is gone are shown at the top rather than lost.
  return sorted.filter((u) => !u.parentId || !ids.has(u.parentId)).map((u) => make(u, 0, new Set(), []));
}

/** Every different person in a group and the groups under it. */
export function peopleIn(node: OrgNode): Set<string> {
  const keys = new Set<string>();
  const walk = (n: OrgNode) => {
    if (n.lead) keys.add(n.lead.key);
    n.members.forEach((m) => keys.add(m.key));
    n.children.forEach(walk);
  };
  walk(node);
  return keys;
}

/** The groups in tree order, for the editor's lists ("Under"). */
export function flatten(nodes: readonly OrgNode[]): OrgNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

/** People on the staff list who are in no group yet. */
export function unplaced(nodes: readonly OrgNode[], people: readonly StaffPerson[], today: string): StaffPerson[] {
  const placed = new Set(nodes.flatMap((n) => [...peopleIn(n)]));
  return people.filter((p) => !hasLeft(p, today) && !placed.has(personKey(p)));
}

/**
 * A first structure from the staff list, so the board does not start from an
 * empty page: Styrelse at the top, the club's parts under it, and each person
 * in the part their role belongs to. The board then moves and renames freely.
 */
export type OrgDraft = { name: string; parent: string | null; leadRole: string | null; group: StaffGroup | "coaching" | null };

export const STARTER: readonly OrgDraft[] = [
  { name: "Styrelse", parent: null, leadRole: null, group: "board" },
  { name: "Sportsligt", parent: "Styrelse", leadRole: "sporting_director", group: null },
  { name: "A-laget", parent: "Sportsligt", leadRole: "head_coach", group: "coaching" },
  { name: "Rekrytering", parent: "Sportsligt", leadRole: null, group: "recruitment" },
  { name: "Medicinskt", parent: "Sportsligt", leadRole: null, group: "medical" },
  { name: "Ekonomi och marknad", parent: "Styrelse", leadRole: null, group: "office" },
];

/** Which starter group a person goes in. */
export function starterGroupOf(p: Pick<StaffPerson, "area">): OrgDraft["group"] {
  if (p.area === "coaching") return "coaching";
  if (p.area === "sporting") return null; // the sporting director leads Sportsligt
  const g = groupOf(p.area);
  return g === "other" ? null : g;
}

/** Members of a group who are shown above one of its groups instead of in the group's own list. */
export function responsibleIds(node: OrgNode): Set<string> {
  return new Set(node.children.flatMap((c) => (c.responsible ? [c.responsible.memberId] : [])));
}
