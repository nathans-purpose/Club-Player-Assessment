import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Dynamiskt Hem (TJ, 2027-01-01): Hem asks once whether it should follow the
// situation; with Ja, each situation's Hem can be arranged under Anpassa Hem,
// and the switch there turns it off again.
test("a leader turns on the dynamic Hem, looks at a situation and turns it off", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // This test answers the pop-up itself.
  await page.removeLocatorHandler(page.getByTestId("dynamic-prompt"));
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("dynamisk", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Dynamiska klubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];

  await page.goto(`/klubb/${clubId}/hem`);
  const prompt = page.getByRole("dialog", { name: "Vill du att Hem ändras efter läget?" });
  await expect(prompt).toBeVisible();
  await expect(prompt.getByRole("button", { name: "Ja, gör Hem dynamiskt" })).toBeFocused();
  await prompt.getByRole("button", { name: "Ja, gör Hem dynamiskt" }).click();
  await expect(prompt).toHaveCount(0);
  // Asked once: not again on the next visit.
  await page.reload();
  await expect(page.getByTestId("dynamic-prompt")).toHaveCount(0);

  // Anpassa Hem: the switch is on, with one button per situation.
  await page.goto(`/klubb/${clubId}/installningar/hem?lage=daybefore`);
  const controls = page.getByTestId("dynamic-controls");
  await expect(controls.getByRole("switch", { name: "Dynamiskt Hem" })).toHaveAttribute("aria-checked", "true");
  const phone = (page.viewportSize()?.width ?? 0) < 640;
  if (phone) await expect(controls.getByTestId("situation-select")).toHaveValue("daybefore");
  else await expect(controls.getByTestId("situation-daybefore")).toHaveAttribute("aria-current", "page");
  const grid = page.getByTestId("home-editor-grid");
  await expect(grid.getByTestId("editor-tile-tactics")).toBeVisible();
  await expect(grid.getByTestId("editor-tile-matchday")).toBeVisible();

  // Försäsong: training and availability instead of the opponent.
  if (phone) {
    await controls.getByTestId("situation-select").selectOption("preseason");
    await expect(page).toHaveURL(/lage=preseason/);
  } else {
    await controls.getByTestId("situation-preseason").click();
    await expect(controls.getByTestId("situation-preseason")).toHaveAttribute("aria-current", "page");
  }
  await expect(grid.getByTestId("editor-tile-trainingPlan")).toBeVisible();
  await expect(grid.getByTestId("editor-tile-nextOpponent")).toHaveCount(0);

  // Off again: the situations go away, and Hem is the role's own.
  await controls.getByRole("switch", { name: "Dynamiskt Hem" }).click();
  await expect(controls.getByRole("switch", { name: "Dynamiskt Hem" })).toHaveAttribute("aria-checked", "false");
  await expect(controls.getByTestId("situation-preseason")).toHaveCount(0);
  await expect(controls.getByTestId("situation-select")).toHaveCount(0);
  await page.goto(`/klubb/${clubId}/hem`);
  await expect(page.getByTestId("dynamic-prompt")).toHaveCount(0);
  await expect(page.getByTestId("home-situation")).toHaveCount(0);
});
