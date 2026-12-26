import { describe, expect, it } from "vitest";
import { isComing, playerAvailability, sortByAvailability, type Absence } from "./absences";

const today = "2027-01-10";
const abs = (playerId: string, reason: Absence["reason"], fromOn: string, untilOn: string | null): Absence => ({ id: playerId + fromOn, playerId, reason, fromOn, untilOn });

describe("playerAvailability", () => {
  const players = [
    { id: "1", name: "Bo", status: "available" as const, expectedBack: null },
    { id: "2", name: "Ali", status: "unavailable" as const, expectedBack: "2027-01-20" },
    { id: "3", name: "Cia", status: "limited" as const, expectedBack: "2027-01-12" },
    { id: "4", name: "Dan", status: "available" as const, expectedBack: null },
    { id: "5", name: "Eva", status: "available" as const, expectedBack: null },
  ];

  it("turns a player away on holiday red with the reason, and keeps an injury's cause out", () => {
    const list = playerAvailability(
      players,
      [abs("1", "vacation", "2027-01-08", "2027-01-15"), abs("2", "studies", "2027-01-01", null), abs("4", "studies", "2027-01-18", "2027-01-19"), abs("5", "work", "2027-01-01", "2027-01-09")],
      today,
    );
    const by = new Map(list.map((p) => [p.name, p]));
    expect(by.get("Bo")).toMatchObject({ status: "unavailable", reason: "vacation", until: "2027-01-15" });
    // The medical status wins: no reason shown, the medical return date stays.
    expect(by.get("Ali")).toMatchObject({ status: "unavailable", reason: null, until: "2027-01-20" });
    expect(by.get("Cia")).toMatchObject({ status: "limited", until: "2027-01-12" });
    expect(by.get("Dan")).toMatchObject({ status: "available", coming: { reason: "studies", fromOn: "2027-01-18" } });
    // An absence that ended yesterday is gone.
    expect(by.get("Eva")).toMatchObject({ status: "available", reason: null, coming: null });
  });

  it("sorts red, yellow, then green, nearest return first", () => {
    const sorted = sortByAvailability([
      { name: "Eva", status: "available", until: null },
      { name: "Bo", status: "unavailable", until: null },
      { name: "Cia", status: "limited", until: null },
      { name: "Ali", status: "unavailable", until: "2027-01-20" },
      { name: "Dan", status: "unavailable", until: "2027-01-12" },
      { name: "Abe", status: "available", until: null },
    ] as const);
    expect(sorted.map((p) => p.name)).toEqual(["Dan", "Ali", "Bo", "Cia", "Abe", "Eva"]);
  });

  it("counts an absence as coming only within two weeks", () => {
    expect(isComing({ fromOn: "2027-01-24" }, today)).toBe(true);
    expect(isComing({ fromOn: "2027-01-25" }, today)).toBe(false);
    expect(isComing({ fromOn: today }, today)).toBe(false);
  });
});
