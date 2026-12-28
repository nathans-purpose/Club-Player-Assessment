import { expect, test } from "./test";

// The 3D arena page beside the start page (TJ, 2026-12-26). Headless browsers
// may have no WebGL; the places and their cards work either way.
test("the arena page shows what each role sees, and the start page is unchanged", async ({ page }) => {
  // Reduced motion: no flights and the 3D is drawn only after a change, so
  // a CI browser without a graphics card stays responsive.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/arena");
  await expect(page.getByRole("heading", { level: 1, name: "Samma lag. Olika platser." })).toBeVisible();
  // The buttons work once the page is live (the first dev build can take a while).
  await expect(page.getByTestId("arena-stage")).toHaveAttribute("data-ready", "true", { timeout: 20_000 });

  const places = page.getByRole("navigation", { name: "Platser på arenan" });
  const card = page.getByTestId("arena-card");
  await expect(places.getByRole("button", { name: "Översikt" })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("heading")).toHaveCount(0);

  await places.getByRole("button", { name: "Tränaren" }).click();
  await expect(card.getByRole("heading", { name: "Huvudtränare" })).toBeVisible();
  await expect(page).toHaveURL(/#tranare$/);

  await places.getByRole("button", { name: "Styrelsen" }).click();
  await expect(card.getByRole("heading", { name: "Styrelse och ägare" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(card.getByRole("heading")).toHaveCount(0);
  await expect(places.getByRole("button", { name: "Översikt" })).toHaveAttribute("aria-pressed", "true");

  // A link straight to a place opens its card (a fresh visit, from the start page).
  await page.goto("/");
  await page.goto("/arena#analytiker");
  await expect(page.getByTestId("arena-stage")).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await expect(card.getByRole("heading", { name: "Analytiker" })).toBeVisible();

  // The start page still has its own heading.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Klubbens sportsliga arbete, samlat." })).toBeVisible();
});
