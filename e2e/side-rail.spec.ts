import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// On a computer the side menu folds to icons a few seconds into a visit,
// opens over the page while the mouse is on it, and can be kept open.
test("the side menu folds to icons, opens on hover and can be kept open", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Phones use the Meny button.");
  test.setTimeout(90_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("ikonmeny", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Ikonklubben ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];

  // A fresh visit: the menu starts open, then folds to icons.
  await page.evaluate(() => sessionStorage.clear());
  await page.mouse.move(900, 500);
  await page.goto(`/klubb/${clubId}/hem`);
  const panel = page.locator(".club-rail-panel");
  await expect(panel).toHaveAttribute("data-open", "");
  await expect(panel).not.toHaveAttribute("data-open", { timeout: 6000 });
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeLessThan(80);

  // Every club page has the same root size, so the menu keeps its width
  // when the person goes from Hem to another page (TJ, 2026-12-27).
  const railWidth = (await page.locator(".club-rail").boundingBox())!.width;
  await page.goto(`/klubb/${clubId}/notiser`);
  await expect.poll(async () => (await page.locator(".club-rail").boundingBox())!.width).toBe(railWidth);
  await page.goto(`/klubb/${clubId}/hem`);

  // The page uses the room beside the icons.
  const main = page.locator("main").first();
  const left = (await main.boundingBox())!.x;
  expect(left).toBeLessThan(100);

  // Hover opens it over the page; the page does not move.
  const nav = page.getByRole("navigation", { name: "Klubbens sidor" });
  await nav.hover();
  await expect(panel).toHaveAttribute("data-open", "");
  // Open is far wider than the icon rail; Hem's smaller text on a low window (13 px root) makes it about 198 px.
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(180);
  await expect(nav.getByRole("link", { name: "Trupp" })).toBeVisible();
  expect((await main.boundingBox())!.x).toBe(left);
  await page.mouse.move(900, 500);
  await expect(panel).not.toHaveAttribute("data-open");

  // Kept open: the page makes room, and the choice lasts after a reload.
  await nav.hover();
  await page.getByRole("button", { name: "Håll menyn öppen" }).click();
  await page.mouse.move(900, 500);
  // The open menu is 16rem wide; a low window makes rem smaller (globals.css).
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await expect.poll(async () => (await main.boundingBox())!.x).toBeGreaterThan(15 * rem);
  await page.reload();
  await expect(page.getByRole("button", { name: "Minimera menyn" })).toBeVisible();
  // Open is far wider than the icon rail; Hem's smaller text on a low window (13 px root) makes it about 198 px.
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(180);
  await page.getByRole("button", { name: "Minimera menyn" }).click();
  await page.mouse.move(900, 500);
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeLessThan(80);
});
