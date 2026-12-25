import { describe, expect, it } from "vitest";
import {
  captionProblem,
  cleanHandle,
  fromLocal,
  hashtags,
  isOwnMediaPath,
  localTime,
  mediaProblem,
  parseMedia,
  parseTags,
  suggestedKind,
  weekNumber,
  weekStart,
} from "./model";

const club = "11111111-1111-1111-1111-111111111111";
const img = { type: "image/jpeg" as const };
const vid = { type: "video/mp4" as const };

describe("media for each kind of post", () => {
  it("asks for the right files", () => {
    expect(mediaProblem("image", [])).toMatch(/Lägg till/);
    expect(mediaProblem("image", [img])).toBeNull();
    expect(mediaProblem("image", [img, img])).toMatch(/Karusell/);
    expect(mediaProblem("carousel", [img])).toMatch(/minst två/);
    expect(mediaProblem("carousel", [img, vid])).toBeNull();
    expect(mediaProblem("carousel", Array(11).fill(img))).toMatch(/högst tio/);
    expect(mediaProblem("reel", [img])).toMatch(/film/);
    expect(mediaProblem("reel", [vid])).toBeNull();
    expect(mediaProblem("story", [vid])).toBeNull();
  });

  it("suggests a kind from the files, but keeps a story", () => {
    expect(suggestedKind("image", [img, img])).toBe("carousel");
    expect(suggestedKind("image", [vid])).toBe("reel");
    expect(suggestedKind("story", [img, img])).toBe("story");
  });

  it("keeps only the club's own files", () => {
    const own = `${club}/22222222-2222-2222-2222-222222222222.jpg`;
    expect(isOwnMediaPath(club, own)).toBe(true);
    expect(isOwnMediaPath(club, `33333333-3333-3333-3333-333333333333/22222222-2222-2222-2222-222222222222.jpg`)).toBe(false);
    expect(parseMedia(club, [{ path: own, type: "image/jpeg" }, { path: "../x.jpg", type: "image/jpeg" }, { path: own, type: "text/html" }])).toEqual([
      { path: own, type: "image/jpeg" },
    ]);
  });
});

describe("caption and accounts", () => {
  it("counts hashtags once each and holds Instagram's limits", () => {
    expect(hashtags("Matchdag #VimotNorrby #vimotnorrby #division3")).toEqual(["#vimotnorrby", "#division3"]);
    expect(captionProblem("x".repeat(2201))).toMatch(/2200/);
    expect(captionProblem(Array.from({ length: 31 }, (_, i) => `#t${i}`).join(" "))).toMatch(/30/);
    expect(captionProblem("Hej")).toBeNull();
  });

  it("reads account names", () => {
    expect(parseTags("@norrbybk, solna.fc @norrbybk ogiltig! ")).toEqual(["norrbybk", "solna.fc"]);
    expect(cleanHandle("@solnafc")).toBe("solnafc");
    expect(cleanHandle("https://www.instagram.com/solna.fc/")).toBe("solna.fc");
    expect(cleanHandle("två ord")).toBeNull();
  });
});

describe("Swedish time and weeks", () => {
  it("turns a typed time into the right moment in winter and summer", () => {
    expect(fromLocal("2027-01-02", "09:00")?.toISOString()).toBe("2027-01-02T08:00:00.000Z");
    expect(fromLocal("2027-06-05", "09:00")?.toISOString()).toBe("2027-06-05T07:00:00.000Z");
    expect(localTime(new Date("2027-06-05T07:00:00Z"))).toBe("09:00");
    expect(fromLocal("2027-01-02", "9")).toBeNull();
  });

  it("finds the week's Monday and number", () => {
    expect(weekStart("2027-01-03")).toBe("2026-12-28");
    expect(weekStart("2026-12-28", 1)).toBe("2027-01-04");
    expect(weekNumber("2026-12-28")).toBe(53);
    expect(weekNumber("2027-01-04")).toBe(1);
  });
});
