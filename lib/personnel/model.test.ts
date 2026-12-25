import { describe, expect, it } from "vitest";
import { formerStaff, groupOf, groupStaff, monthlyCost, type StaffPerson, summarize, tenure } from "./model";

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

const today = "2026-12-24";

describe("personnel", () => {
  it("groups the staff in TJ's order: board, sporting, recruitment, medical", () => {
    expect(groupOf("coaching")).toBe("sporting");
    expect(groupOf("scouting")).toBe("recruitment");
    expect(groupOf("finance")).toBe("office");
    expect(groupOf(null)).toBe("other");
    const groups = groupStaff(
      [person({ name: "B", area: "medical" }), person({ name: "A", area: "board" }), person({ name: "C", area: "coaching" })],
      today,
    );
    expect(groups.map((g) => g.group)).toEqual(["board", "sporting", "medical"]);
  });

  it("moves people who have left to the former staff", () => {
    const people = [person({ name: "Kvar" }), person({ name: "Slutat", endedOn: "2026-06-30" }), person({ name: "Slutar", endedOn: "2027-01-31" })];
    expect(formerStaff(people, today).map((p) => p.name)).toEqual(["Slutat"]);
    expect(groupStaff(people, today)[0].people.map((p) => p.name)).toEqual(["Kvar", "Slutar"]);
  });

  it("says how long someone has been in the club", () => {
    expect(tenure("2019-03-01", today)).toBe("7 år");
    expect(tenure("2026-04-25", today)).toBe("7 mån");
    expect(tenure("2026-12-10", today)).toBe("ny");
    expect(tenure(null, today)).toBeNull();
  });

  it("counts monthly cost from monthly and yearly pay, and keeps hourly pay apart", () => {
    expect(monthlyCost({ amount: 120000, period: "year", note: null })).toBe(10000);
    expect(monthlyCost({ amount: 250, period: "hour", note: null })).toBeNull();
    const s = summarize(
      [
        person({ engagement: "employed", pay: { amount: 32000, period: "month", note: null }, contractUntil: "2027-02-28" }),
        person({ engagement: "fee", pay: { amount: 300, period: "match", note: null } }),
        person({ engagement: "volunteer" }),
        person({ engagement: "employed", endedOn: "2026-01-01", pay: { amount: 99999, period: "month", note: null } }),
      ],
      today,
    );
    expect(s).toEqual({ total: 3, paid: 2, volunteers: 1, monthlyCost: 32000, variablePay: 1, contractsEnding: 1 });
  });
});
