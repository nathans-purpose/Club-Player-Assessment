import { describe, expect, it } from "vitest";
import { boardYearLabel, boardYearOf, boardYearRange, dateInYear, monthOfYear, suggestMeetings, yearToReview } from "./year";

describe("board year", () => {
  it("follows the calendar year by default", () => {
    expect(boardYearOf("2027-01-01")).toBe(2027);
    expect(boardYearOf("2026-12-31")).toBe(2026);
    expect(boardYearRange(2027)).toEqual({ from: "2027-01-01", to: "2027-12-31" });
    expect(boardYearLabel(2027)).toBe("2027");
  });

  it("can start in another month and is named by the year it starts in", () => {
    expect(boardYearOf("2027-06-30", 7)).toBe(2026);
    expect(boardYearOf("2027-07-01", 7)).toBe(2027);
    expect(boardYearRange(2026, 7)).toEqual({ from: "2026-07-01", to: "2027-06-30" });
    expect(boardYearLabel(2026, 7)).toBe("2026/27");
    expect(monthOfYear(2026, 7, 6)).toEqual({ year: 2027, month: 1 });
    expect(dateInYear(2026, 7, 2, null)).toBe("2027-02-28");
    expect(dateInYear(2026, 7, 9, 15)).toBe("2026-09-15");
  });

  it("asks for the review from a month before the year begins", () => {
    expect(yearToReview("2026-11-30", 1, { year: 2026, reviewed: true })).toBeNull();
    expect(yearToReview("2026-12-01", 1, { year: 2026, reviewed: true })).toBe(2027);
    expect(yearToReview("2027-06-01", 7, { year: 2026, reviewed: true })).toBe(2027);
    expect(yearToReview("2027-05-31", 7, { year: 2026, reviewed: true })).toBeNull();
  });

  it("keeps asking while a year that started by itself is not gone through", () => {
    expect(yearToReview("2027-02-10", 1, { year: 2027, reviewed: false })).toBe(2027);
    expect(yearToReview("2027-02-10", 1, null)).toBeNull();
  });

  it("suggests meetings on the same weekday of the same week of the month", () => {
    // Second Thursdays in 2026: 8 Jan, 12 Feb; an extra meeting in February is ignored.
    expect(suggestMeetings(["2026-01-08", "2026-02-12", "2026-02-26"], 2027)).toEqual(["2027-01-14", "2027-02-11"]);
  });

  it("uses the last such weekday when the month has no fifth one", () => {
    // 29 Oct 2026 is the fifth Thursday; October 2027 has only four.
    expect(suggestMeetings(["2026-10-29"], 2027)).toEqual(["2027-10-28"]);
  });

  it("puts months before the start month in the year after", () => {
    expect(suggestMeetings(["2026-08-13", "2027-03-11"], 2027, 7)).toEqual(["2027-08-12", "2028-03-09"]);
  });
});
