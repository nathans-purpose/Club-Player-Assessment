import { openClub, signIn } from "./helpers";
import { expect, test } from "./test";

// Felanmälan: the faintly red button by the logo sends a report, with a
// cropped and marked screenshot, to Regia's administrators only.
test("a leader reports a fault with a marked screenshot", async ({ page }) => {
  await signIn(page, "demo-ledare3@example.com");
  await openClub(page);

  // On a phone there is no logo in the bar: the button is beside the logo in the menu.
  if ((page.viewportSize()?.width ?? 0) < 640) {
    await page.getByRole("button", { name: /^Meny/ }).click();
    await page.getByTestId("menu-report-button").click();
  } else {
    await page.locator("[data-testid=report-button]:visible").click();
  }
  const dialog = page.getByTestId("report-dialog");
  await dialog.getByTestId("report-message").fill("Spara-knappen gör ingenting.");

  await dialog.getByTestId("report-take-shot").click();
  const editor = page.getByTestId("screenshot-editor");
  await editor.getByRole("button", { name: "Hela sidan" }).click();
  const canvas = editor.getByTestId("draw-canvas");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, { steps: 4 });
  await page.mouse.up();
  await editor.getByRole("button", { name: "Klar", exact: true }).click();

  await expect(dialog.getByTestId("report-shot")).toBeVisible();
  await dialog.getByTestId("report-send").click();
  await expect(dialog.getByTestId("report-sent")).toContainText("Tack!");
  // Ordinary leaders have no admin link and no reports page.
  // It sends them on to the admin page, which is not found for them.
  await page.mainFrame().goto("/felanmalningar");
  await expect(page.getByRole("heading", { name: "Sidan hittades inte" })).toBeVisible();
  await expect(page.getByTestId("error-report")).toHaveCount(0);
});
