import { describe, expect, it } from "vitest";
import { validateContact } from "./contact";

const ok = { name: "Anna", email: "anna@example.se", club: "Exempel IF", message: "Vi vill testa." };

describe("validateContact", () => {
  it("accepts a complete request", () => {
    expect(validateContact(ok)).toEqual({});
  });

  it("asks for every field", () => {
    expect(Object.keys(validateContact({ name: "", email: "", club: "", message: "" })).sort()).toEqual([
      "club",
      "email",
      "message",
      "name",
    ]);
  });

  it("rejects a bad address and too long texts", () => {
    expect(validateContact({ ...ok, email: "anna@" }).email).toBeDefined();
    expect(validateContact({ ...ok, message: "x".repeat(2001) }).message).toBeDefined();
  });
});
