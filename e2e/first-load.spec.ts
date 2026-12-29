import { expect, test } from "./test";
import { signIn } from "./helpers";

// A first visit (nothing in the browser's cache) must hydrate without React
// error #418. It used to fail about two loads in three on every club page: the
// scripts in <head> were imported from "use client" files, so the browser had
// to fetch those files before React could hydrate <head> (lib/boot-scripts.ts).

const CLUB = "/klubb/00000000-0000-4000-a000-000000000001";

test("club pages load without a hydration error on a first visit", async ({ page, browser }, testInfo) => {
  await signIn(page, testInfo.project.name === "mobile" ? "demo-ledare2@example.com" : "demo-admin@example.com");
  const storageState = await page.context().storageState();
  const viewport = page.viewportSize();

  for (const path of [`${CLUB}/hem`, `${CLUB}/trupp`, `${CLUB}/hem`]) {
    // A new context each time: an empty cache, as on a first visit.
    const context = await browser.newContext({ storageState, viewport });
    const fresh = await context.newPage();
    const errors: string[] = [];
    fresh.on("pageerror", (error) => errors.push(error.message));
    await fresh.goto(path);
    await fresh.waitForLoadState("networkidle");
    expect(errors.filter((e) => /#418|#423|Hydration/i.test(e)), path).toEqual([]);
    await context.close();
  }
});
