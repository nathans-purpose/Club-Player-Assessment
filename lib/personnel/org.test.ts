import { describe, expect, it } from "vitest";
import type { StaffPerson } from "./model";
import { buildOrgTree, flatten, starterGroupOf, unplaced } from "./org";

const person = (over: Partial<StaffPerson>): StaffPerson => ({
  id: null,
  userId: null,
  name: "Anna Berg",
  roleName: null,
  roleKey: null,
  area: null,
  roleId: null,
  title: null,
  startedOn: null,
  endedOn: null,
  engagement: null,
  extent: null,
  contractUntil: null,
  note: null,
  pay: null,
  ...over,
});

const today = "2026-12-25";
const anna = person({ userId: "a", name: "Anna", area: "board", title: "Ordförande" });
const bo = person({ userId: "b", name: "Bo", area: "sporting", roleKey: "sporting_director" });
const cia = person({ id: "c", name: "Cia", area: "coaching" });
const gone = person({ userId: "g", name: "Gone", endedOn: "2026-01-01" });

describe("buildOrgTree", () => {
  const units = [
    { id: "top", parentId: null, name: "Styrelse", sortOrder: 0 },
    { id: "sport", parentId: "top", parentMemberId: "1", name: "Sportsligt", sortOrder: 1 },
    { id: "team", parentId: "sport", name: "A-laget", sortOrder: 2 },
  ];
  const members = [
    { id: "1", unitId: "top", personKey: "u-a", isLead: true, title: null, sortOrder: 0 },
    { id: "2", unitId: "sport", personKey: "u-b", isLead: true, title: null, sortOrder: 0 },
    { id: "3", unitId: "team", personKey: "s-c", isLead: false, title: "Tränare", sortOrder: 0 },
    { id: "4", unitId: "team", personKey: "u-g", isLead: false, title: null, sortOrder: 0 },
    { id: "5", unitId: "sport", personKey: "s-c", isLead: false, title: null, sortOrder: 0 },
  ];
  const roots = buildOrgTree(units, members, [anna, bo, cia, gone], today);

  it("nests groups, picks the leader and counts each person once", () => {
    expect(roots).toHaveLength(1);
    expect(roots[0].lead?.name).toBe("Anna");
    expect(roots[0].lead?.title).toBe("Ordförande");
    const sport = roots[0].children[0];
    expect(sport.lead?.name).toBe("Bo");
    expect(sport.total).toBe(2);
    expect(roots[0].total).toBe(3);
    expect(sport.children[0].members.map((m) => m.title)).toEqual(["Tränare"]);
  });

  it("shows the person a group hangs under", () => {
    expect(roots[0].children[0].responsible?.name).toBe("Anna");
    expect(roots[0].children[0].children[0].responsible).toBeNull();
  });

  it("leaves out people who have left", () => {
    expect(flatten(roots).flatMap((n) => n.members.map((m) => m.name))).not.toContain("Gone");
  });

  it("shows a group whose parent is gone at the top", () => {
    expect(buildOrgTree([{ id: "x", parentId: "missing", name: "X", sortOrder: 0 }], [], [], today)).toHaveLength(1);
  });

  it("lists who has no place yet", () => {
    const more = person({ userId: "d", name: "Dan" });
    expect(unplaced(roots, [anna, more, gone], today).map((p) => p.name)).toEqual(["Dan"]);
  });
});

describe("starterGroupOf", () => {
  it("puts people in the part their role belongs to", () => {
    expect(starterGroupOf(anna)).toBe("board");
    expect(starterGroupOf(cia)).toBe("coaching");
    expect(starterGroupOf(bo)).toBeNull();
    expect(starterGroupOf(person({ area: "medical" }))).toBe("medical");
  });
});
