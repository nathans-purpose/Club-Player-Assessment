import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Taktik: the lineup starts from the playing idea and "Snabbval", every change
// is saved by itself, and the tactics board keeps drawings step by step.
test("a coach picks the lineup and draws a situation", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("taktik", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Taktikklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.getByLabel("Spelarlista").fill("1 Test Målvaktsson MV\n9 Test Anfallsson anfall\n5 Test Backsson försvar");
  await page.getByRole("button", { name: "Lägg till i listan" }).click();
  await page.getByRole("button", { name: "Spara 3 spelare" }).click();
  await expect(page).not.toHaveURL(/\/spelare$/);

  await page.goto(`/klubb/${clubId}/taktik`);
  await expect(page.getByRole("heading", { name: "Taktik", level: 1 })).toBeVisible();
  // The first tactic is made from the playing idea (4-4-2 when it has none) and saved.
  // (Exactly "Sparat": "Inte sparat" also contains it, and shows before the page has woken up.)
  await expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("combobox", { name: /^Med boll/ })).toHaveValue("4-4-2");
  // The pitch opens on Sammanlagt, the first of the four views.
  const views = page.getByRole("group", { name: "Formation" }).getByRole("button");
  await expect(views.first()).toHaveText("Sammanlagt");
  await expect(views.first()).toHaveAttribute("aria-pressed", "true");

  // A role is changed in the table and is still there after a reload. On a
  // phone the table starts closed under the pitch.
  const openList = async () => {
    if (testInfo.project.name === "mobile") await page.getByRole("button", { name: /^Spelare och roller/ }).click();
  };
  await openList();
  const role = page.getByLabel("Roll för Målvakt").filter({ visible: true });
  await role.selectOption("sweeper_gk");
  await expect(page.getByRole("status").filter({ hasText: "Inte sparat" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await openList();
  await expect(page.getByLabel("Roll för Målvakt").filter({ visible: true })).toHaveValue("sweeper_gk");

  // Under the bench the list goes on with everyone not picked; a name there is
  // dragged into the eleven (desktop) or tapped and then placed (phone).
  await page.getByRole("button", { name: "Töm" }).click();
  const outList = page.getByTestId("lineup-out");
  await expect(outList.getByRole("button", { name: /Test Målvaktsson/ })).toBeVisible();
  await expect(outList.getByRole("button", { name: /Test Anfallsson/ })).toBeVisible();
  const keeperRow = page.getByLabel("Spelare för Målvakt").filter({ visible: true });
  if (testInfo.project.name === "desktop") {
    // The pitch stays in view while the list scrolls, so the name is dropped on the keeper's place there.
    const name = outList.getByRole("button", { name: /Test Målvaktsson/ });
    await name.scrollIntoViewIfNeeded();
    const from = await name.boundingBox();
    const keeperPlace = page.getByRole("button", { name: /^Målvakt:/ });
    const centre = async () => {
      const box = (await keeperPlace.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    let to = await centre();
    await page.mouse.move(from!.x + 20, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(from!.x + 40, from!.y, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 10 });
    // A drag that starts near the bottom edge scrolls the page by itself
    // (lineup-panel.tsx), so the keeper's place may have moved: aim again.
    to = await centre();
    await page.mouse.move(to.x, to.y, { steps: 2 });
    await page.mouse.up();
  } else {
    await outList.getByRole("button", { name: /Test Målvaktsson/ }).click();
    await page.getByRole("button", { name: /^Målvakt:/ }).click();
  }
  await expect(keeperRow.locator("option:checked")).toHaveText(/Test Målvaktsson/);
  await expect(outList.getByRole("button", { name: /Test Målvaktsson/ })).toHaveCount(0);

  // The tactics board: a new step and its title are kept.
  await page.getByRole("tab", { name: "Taktiktavla" }).click();
  await page.getByRole("button", { name: "+ Nytt steg" }).click();
  await page.getByLabel("Vad händer i steget?").fill("Backen går upp");
  await page.getByLabel("Vad händer i steget?").press("Tab");
  await expect(page.getByRole("status").filter({ hasText: "Inte sparat" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("tab", { name: "Taktiktavla" }).click();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await expect(page.getByLabel("Vad händer i steget?")).toHaveValue("Backen går upp");

  // A player left somewhere in the first step is where the lineup (and Hem) has
  // that place too: the left striker dropped deep becomes a midfielder there.
  await page.getByRole("button", { name: "1", exact: true }).click();
  const board = page.locator("svg:has([data-token])");
  const striker = board.locator('[data-token="h:lst"]');
  const at = (await striker.boundingBox())!;
  const box = (await board.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.5, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("tab", { name: "Laguppställning" }).click();
  await expect(page.getByRole("button", { name: /^Offensiv mittfältare:/ }).first()).toBeVisible();

  // On a desktop the bar between pitch and table makes the pitch bigger; the
  // table then drops its extra columns but keeps position, role, ability and player.
  const divider = page.getByRole("separator", { name: /planen större/ });
  if (testInfo.project.name === "mobile") {
    await expect(divider).toBeHidden();
    return;
  }
  const pitch = page.getByRole("group", { name: /Planen med startelvan/ }).first();
  const width = async () => (await pitch.boundingBox())?.width ?? 0;
  // It starts at the standard size: as big as the height allows with the bench under it.
  await expect.poll(width).toBeGreaterThan(260);
  const before = await width();
  await expect(page.getByRole("columnheader", { name: "Positioner" })).toBeVisible();
  await divider.focus();
  await page.keyboard.press("End");
  await expect.poll(width).toBeGreaterThan(before + 40);
  await expect(page.getByRole("columnheader", { name: "Positioner" })).toBeHidden();
  for (const name of ["Pos", "Roll", "Spelare"]) await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /Rollförmåga/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  // The size is remembered; a double click goes back to the standard size.
  await page.reload();
  await expect.poll(width).toBeGreaterThan(before + 40);
  await divider.dblclick();
  await expect.poll(width).toBeLessThan(before + 5);
});
