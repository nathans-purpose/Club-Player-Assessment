import { describe, expect, it } from "vitest";
import { blanks, fillTemplate, refillPeople, MEETING_KINDS, MEETING_TYPES, nextMeetingSentence, templateAgenda, withBlanks } from "./templates";

const facts = { heldOn: "2027-02-10", chair: "Anna Berg", secretary: null, adjusters: "Omar Ali", previousOn: "2027-01-13", team: "Herr" };

describe("meeting templates", () => {
  it("fills what the app knows and leaves the rest to fill in", () => {
    expect(fillTemplate("Ordförande [Ordförande] hälsar alla välkomna.", facts)).toBe("Ordförande Anna Berg hälsar alla välkomna.");
    expect(fillTemplate("Protokoll från [Datum].", facts)).toBe("Protokoll från 13 januari 2027.");
    expect(fillTemplate("[Belopp] kr till [Sekreterare]", facts)).toBe("[Belopp] kr till [Sekreterare]");
    expect(fillTemplate("Avgift för [Året], ansvarsfrihet för [Förra året]", facts)).toBe("Avgift för 2027, ansvarsfrihet för 2026");
  });

  it("gives the board meeting TJ's red thread, with the closing points last", () => {
    const agenda = templateAgenda("board", facts);
    expect(agenda.map((i) => i.title)).toEqual([
      "Mötets öppnande",
      "Val av justerare",
      "Godkännande av dagordning",
      "Föregående mötesprotokoll",
      "Ekonomi och budget",
      "Sportsligt – Herr",
      "Ungdomsverksamhet och övriga lag",
      "Arrangemang och anläggning",
      "Övriga frågor",
      "Nästa möte",
      "Mötets avslutande",
    ]);
    expect(agenda.map((i) => i.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 90, 91, 92]);
    expect(agenda[1].notes).toContain("utse Omar Ali");
  });

  it("follows RF's stadgemall for the annual meeting", () => {
    const titles = templateAgenda("annual", facts).map((i) => i.title);
    expect(titles[1]).toBe("Fastställande av röstlängd för mötet");
    expect(titles).toContain("Fråga om ansvarsfrihet för styrelsen");
    expect(titles.at(-1)).toBe("Mötets avslutande");
  });

  it("never asks why a player is unavailable", () => {
    for (const kind of MEETING_KINDS)
      for (const item of MEETING_TYPES[kind].items) expect(`${item.notes ?? ""}`.toLowerCase()).not.toMatch(/skad|sjukdom/);
  });

  it("finds and marks the blanks", () => {
    expect(blanks("Likviditet: [Belopp] kr, [Datum]")).toEqual(["[Belopp]", "[Datum]"]);
    expect(withBlanks("a [b] c")).toEqual([
      { text: "a ", blank: false },
      { text: "[b]", blank: true },
      { text: " c", blank: false },
    ]);
  });

  it("writes the next meeting's sentence", () => {
    expect(nextMeetingSentence("board", "2027-03-10", "19:00", "Klubbstugan")).toBe("Nästa styrelsemöte hålls 10 mars 2027 kl. 19.00 i Klubbstugan.");
  });
});

describe("changing who chairs after the meeting is made", () => {
  const before = { chair: "Anna Berg", secretary: null, adjusters: "Omar Ali" };
  it("updates the template's sentences, also blanks, and leaves the rest", () => {
    const notes = "Ordförande Anna Berg hälsar alla välkomna och förklarar mötet öppnat. Anna Berg bjöd på kaffe.";
    expect(refillPeople(notes, "board", before, { ...before, chair: "Per Ek" })).toBe(
      "Ordförande Per Ek hälsar alla välkomna och förklarar mötet öppnat. Anna Berg bjöd på kaffe.",
    );
    const blank = "Ordförande [Ordförande] hälsar alla välkomna och förklarar mötet öppnat.";
    expect(refillPeople(blank, "board", { ...before, chair: null }, before)).toBe(
      "Ordförande Anna Berg hälsar alla välkomna och förklarar mötet öppnat.",
    );
    const annual = "Årsmötet väljer Anna Berg till mötesordförande och [Sekreterare] till mötessekreterare.";
    expect(refillPeople(annual, "annual", before, { ...before, secretary: "Lisa Holm" })).toBe(
      "Årsmötet väljer Anna Berg till mötesordförande och Lisa Holm till mötessekreterare.",
    );
  });
});
