import { describe, expect, it } from "vitest";
import { activeTrigger, encodeBody, matchPages, matchPlayers, mentionPages, parseAttachmentKey, parseBody, plainText, playerToken } from "./tokens";

const adam = { id: "11111111-1111-4111-8111-111111111111", name: "Adam Berg" };
const filip = { id: "22222222-2222-4222-8222-222222222222", name: "Filip Antonsson" };
const anton = { id: "33333333-3333-4333-8333-333333333333", name: "Anton Patriksson" };
const erik = { id: "44444444-4444-4444-8444-444444444444", name: "Erik Åberg" };
const players = [adam, filip, anton, erik];
const pages = mentionPages(["home", "notices", "messages", "squad", "tactics", "scouting"]);

describe("matchPlayers", () => {
  it("finds first and last names from the first letter (TJ's example)", () => {
    expect(matchPlayers(players, "A").map((p) => p.name)).toEqual(["Adam Berg", "Anton Patriksson", "Filip Antonsson"]);
    expect(matchPlayers(players, "an").map((p) => p.name)).toEqual(["Anton Patriksson", "Filip Antonsson"]);
  });
  it("narrows with a second word", () => {
    expect(matchPlayers(players, "å").map((p) => p.name)).toEqual(["Erik Åberg"]);
    expect(matchPlayers(players, "an pa").map((p) => p.name)).toEqual(["Anton Patriksson"]);
  });
  it("gives nothing for an empty query", () => {
    expect(matchPlayers(players, "")).toEqual([]);
  });
});

describe("pages", () => {
  it("lists the member's pages without Hem and Meddelanden", () => {
    expect(pages.some((p) => p.label === "Laguppställning" && p.path === "taktik")).toBe(true);
    expect(pages.some((p) => p.label === "Önskelista" && p.path === "scouting/onskelista")).toBe(true);
    expect(pages.some((p) => p.path === "hem" || p.path === "meddelanden")).toBe(false);
  });
  it("matches without spaces and by the menu item", () => {
    expect(matchPages(pages, "laguppst")[0].label).toBe("Laguppställning");
    expect(matchPages(pages, "onske")[0].label).toBe("Önskelista");
    expect(matchPages(pages, "taktik").map((p) => p.label)).toContain("Taktiktavla");
  });
});

describe("activeTrigger", () => {
  it("sees what is typed after @ or #", () => {
    expect(activeTrigger("Kolla @Ad", 9)).toEqual({ sign: "@", query: "Ad", start: 6 });
    expect(activeTrigger("Se #lag", 7)).toEqual({ sign: "#", query: "lag", start: 3 });
    expect(activeTrigger("Hej @anton pa", 13)?.query).toBe("anton pa");
  });
  it("ignores e-mail-like text and finished page names", () => {
    expect(activeTrigger("tj@club", 7)).toBeNull();
    expect(activeTrigger("Se #lag nu", 10)).toBeNull();
  });
});

describe("encodeBody and parseBody", () => {
  it("turns picked names into links", () => {
    const body = encodeBody("Kolla @Adam Berg i #Laguppställning", [{ shown: "@Adam Berg", token: playerToken(adam) }], players, pages);
    expect(body).toBe(`Kolla @[Adam Berg](p:${adam.id}) i #[Laguppställning](s:taktik)`);
    expect(parseBody(body)).toEqual([
      { kind: "text", text: "Kolla " },
      { kind: "player", id: adam.id, name: "Adam Berg" },
      { kind: "text", text: " i " },
      { kind: "page", path: "taktik", label: "Laguppställning" },
    ]);
    expect(plainText(body)).toBe("Kolla @Adam Berg i #Laguppställning");
  });
  it("links a written-out first name when only one player has it", () => {
    expect(encodeBody("@Adam ser bra ut", [], players, pages)).toBe(`@[Adam Berg](p:${adam.id}) ser bra ut`);
    expect(encodeBody("@Zlatan", [], players, pages)).toBe("@Zlatan");
    expect(encodeBody("#önskelista", [], players, pages)).toBe("#[Önskelista](s:scouting/onskelista)");
  });
  it("never keeps links someone wrote by hand", () => {
    const forged = `@[Adam](p:${adam.id}) [x](s:../../logga-ut)`;
    expect(encodeBody(forged, [], [], [])).toBe("@Adam [x](s:../../logga-ut)");
    expect(parseBody("#[x](s:../evil)")).toEqual([{ kind: "text", text: "#[x](s:../evil)" }]);
  });
});

describe("attachments", () => {
  const plan = "55555555-5555-4555-8555-555555555555";
  it("reads a training plan and a tactic situation, and never a hand-written one", () => {
    expect(parseBody(`Se här\n![Tis 30 dec](plan:${plan})`)).toEqual([
      { kind: "text", text: "Se här\n" },
      { kind: "attachment", type: "plan", id: plan, sub: null, label: "Tis 30 dec" },
    ]);
    expect(parseBody(`![Uppspel](tactic:${plan}/s-1a)`)[0]).toMatchObject({ kind: "attachment", type: "tactic", sub: "s-1a" });
    expect(parseBody(`![x](plan:${plan}/s1)`)).toEqual([{ kind: "text", text: `![x](plan:${plan}/s1)` }]);
    expect(encodeBody(`![x](plan:${plan})`, [], [], [])).toBe("x");
  });
  it("reads keys from the address", () => {
    expect(parseAttachmentKey(`plan:${plan}`)).toEqual({ type: "plan", id: plan, sub: null });
    expect(parseAttachmentKey(`tactic:${plan}/abc`)).toEqual({ type: "tactic", id: plan, sub: "abc" });
    expect(parseAttachmentKey(`plan:${plan}/abc`)).toBeNull();
    expect(parseAttachmentKey("plan:../x")).toBeNull();
  });
});

describe("förfrågan and the new attachments (TJ, 2026-12-29)", () => {
  const id = "55555555-5555-4555-8555-555555555555";
  it("reads a request and a match, an assessment and an opponent report", () => {
    const body = `?[Bedöm Adam före fredag](req:${id})\nKolla\n![Solna FC – AIK](match:${id})\n![Adam Berg](assessment:${id})\n![IFK](opponent:${id})`;
    const segs = parseBody(body);
    expect(segs[0]).toEqual({ kind: "request", id, task: "Bedöm Adam före fredag" });
    expect(segs.filter((s) => s.kind === "attachment").map((s) => (s.kind === "attachment" ? s.type : null))).toEqual(["match", "assessment", "opponent"]);
    expect(plainText(body)).toContain("Förfrågan: Bedöm Adam före fredag");
  });
  it("parses the new kinds from an address, never with a situation", () => {
    expect(parseAttachmentKey(`match:${id}`)).toEqual({ type: "match", id, sub: null });
    expect(parseAttachmentKey(`opponent:${id}/x`)).toBeNull();
    expect(parseAttachmentKey(`secret:${id}`)).toBeNull();
  });
  it("doesn't let a writer type their own request or attachment", () => {
    expect(encodeBody(`?[Fejk](req:${id}) ![X](match:${id})`, [], [], [])).toBe("Fejk X");
  });
});
