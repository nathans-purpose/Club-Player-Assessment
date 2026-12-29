import { describe, expect, it } from "vitest";
import { appPage, deviceOf, pageLabel, referrerLabel, sitePage } from "./paths";

const club = "00000000-0000-4000-a000-000000000001";

describe("usage paths", () => {
  it("keeps only the kind of page inside a club", () => {
    expect(appPage(`/klubb/${club}/trupp/lagbild`)).toEqual({ clubId: club, section: "trupp", page: "trupp/lagbild" });
    expect(appPage(`/klubb/${club}/spelare/${club}`)).toEqual({ clubId: club, section: "spelare", page: "spelare/:id" });
    expect(appPage(`/klubb/${club}`)).toEqual({ clubId: club, section: "hem", page: "hem" });
    expect(appPage("/admin")).toBeNull();
  });

  it("counts only the public website's pages", () => {
    expect(sitePage("/valkommen")).toBe("/");
    expect(sitePage("/sa-fungerar-det/")).toBe("/sa-fungerar-det");
    expect(sitePage("/klubb/x")).toBeNull();
    expect(sitePage("/inbjudan/abc")).toBeNull();
  });

  it("names pages and sources in Swedish", () => {
    expect(pageLabel("trupp/lagbild")).toBe("Trupp › Lagbild");
    expect(pageLabel("spelare/:id")).toBe("Trupp");
    expect(referrerLabel("www.google.se")).toBe("Google");
    expect(referrerLabel("")).toBe("Direkt");
    expect(referrerLabel("solnafc.se")).toBe("solnafc.se");
  });

  it("tells phones from computers", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", 390)).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 18_0)", 820)).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)", 1440)).toBe("desktop");
  });
});
