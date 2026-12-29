import { expect, test } from "./test";
import { openAccountMenu, signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// "Meny överst" (TJ, 2026-12-28): on a computer the menu can sit as icons in
// the middle of the top bar. Hovering an icon folds its name and pages down
// under it; they stay while the mouse is on the icon or the list, and go away
// once it leaves.
test("the menu can sit as icons at the top, with its pages folding down on hover", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Phones use the Meny button.");
  test.setTimeout(90_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("toppmeny", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Toppklubben ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.goto(`/klubb/${clubId}/hem`);

  const rail = page.locator(".club-rail");
  const top = page.locator(".club-topmenu");
  await expect(rail).toBeVisible();
  await expect(top).toBeHidden();

  // The switch in the gear menu moves the menu to the top bar.
  await openAccountMenu(page);
  await page.getByRole("switch", { name: "Meny överst" }).click();
  await expect(page.getByRole("switch", { name: "Meny överst" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(rail).toBeHidden();
  await expect(top).toBeVisible();

  // Only the icons show, in the middle of the bar; the page uses the whole width.
  const box = (await top.boundingBox())!;
  const width = page.viewportSize()!.width;
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(4);
  expect((await page.locator("main").first().boundingBox())!.x).toBeLessThan(40);
  const trupp = top.locator('[data-top-item="squad"] > a');
  const list = top.locator('[data-top-item="squad"] .top-menu-drop');
  await expect(list).toBeHidden();

  // Hover: the pages fold down, and stay while the mouse moves down to them.
  await trupp.hover();
  await expect(list).toBeVisible();
  const sub = list.getByRole("link").nth(1);
  const subBox = (await sub.boundingBox())!;
  const iconBox = (await trupp.boundingBox())!;
  await page.mouse.move(iconBox.x + iconBox.width / 2, iconBox.y + iconBox.height + 4, { steps: 3 });
  await page.mouse.move(subBox.x + subBox.width / 2, subBox.y + subBox.height / 2, { steps: 5 });
  await expect(list).toBeVisible();

  // Only the pages fold down, not the item's own name (TJ, 2026-12-29).
  await expect(list.getByText("Trupp", { exact: true })).toHaveCount(0);
  await expect(list.getByRole("link").first()).toHaveText("Truppen");

  // Hem has no pages under it, so hovering it opens no list.
  const hem = top.locator('[data-top-item="home"]');
  await hem.locator("> a").hover();
  await expect(list).toBeHidden();
  await expect(hem.locator(".top-menu-drop")).toHaveCount(0);

  // Leaving the menu folds it away: only the icons are left.
  await page.mouse.move(width / 2, 600, { steps: 3 });
  await expect(list).toBeHidden();

  // A page below an icon is reached from its list.
  await trupp.hover();
  const target = await sub.getAttribute("href");
  await sub.click();
  await expect(page).toHaveURL(new RegExp(`${target!.split("?")[0]}`));

  // The choice is kept on this device after a reload.
  await page.reload();
  await expect(top).toBeVisible();
  await expect(rail).toBeHidden();

  // Back to the left side.
  await openAccountMenu(page);
  await page.getByRole("switch", { name: "Meny överst" }).click();
  await page.keyboard.press("Escape");
  await expect(rail).toBeVisible();
  await expect(top).toBeHidden();
});
