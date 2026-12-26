import { expect, test } from "./test";
import { openClubMenu, signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Several teams in one club: the admin adds U17 under Inställningar › Lag och
// åtkomst, then switches to it with the switch button beside the club's name.
test("an admin adds a team and switches to it", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("lag", testInfo.project.name));
  const clubName = `Lagklubben ${testInfo.project.name} ${Date.now()}`;
  await page.getByLabel("Klubbens namn").fill(clubName);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];

  await page.goto(`/klubb/${clubId}/installningar/lag`);
  await expect(page.getByRole("heading", { name: "Lag och åtkomst", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "U17", exact: true }).click();
  await page.getByRole("button", { name: "Lägg till U17" }).click();
  await expect(page.getByText("U17 är tillagt.")).toBeVisible();
  const order = page.getByTestId("team-order");
  await expect(order.getByRole("listitem")).toHaveCount(2);
  await expect(order.getByText("11 mot 11 · 0 spelare · spelare under 18")).toBeVisible();

  // U17 last; move it to the top and back.
  await page.getByRole("button", { name: "Flytta upp U17" }).click();
  await expect(order.getByRole("listitem").first()).toContainText("U17");
  await page.getByRole("button", { name: "Flytta ner U17" }).click();
  await expect(order.getByRole("listitem").first()).toContainText("Herr A");

  await page.goto(`/klubb/${clubId}/hem`);
  // On a phone the club and season sit at the top of the menu. The club's name
  // opens the switch panel; the team shows only there (TJ, 2026-12-26).
  await openClubMenu(page);
  const badge = page.getByTestId("club-badge").locator("visible=true");
  await expect(badge.getByTestId("team-switcher")).not.toContainText("Herr A");
  await badge.getByRole("button", { name: "Byt lag eller förening" }).click();
  await expect(badge.getByTestId("team-list").getByRole("button", { name: /^Herr A/ })).toHaveAttribute("aria-current", "true");
  await expect(badge.getByTestId("team-list").getByRole("button")).toHaveText([/^Herr A/, "U17"]);
  await badge.getByRole("tab", { name: "Förening" }).click();
  await expect(badge.getByTestId("club-list")).toContainText(clubName);
  await badge.getByRole("tab", { name: "Lag" }).click();
  await badge.getByTestId("team-list").getByRole("button", { name: "U17" }).click();
  await expect(page).toHaveURL(/\/hem$/);
  // The panel marks the team on screen once the page has refreshed (on a dev
  // server that can take a while). A phone's menu closes when it has.
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15_000 });
  await openClubMenu(page);
  await expect(badge.getByTestId("team-list").getByRole("button", { name: /^U17/, includeHidden: true })).toHaveAttribute("aria-current", "true", {
    timeout: 15_000,
  });
  await expect(page.getByTestId("view-only-banner")).toHaveCount(0);

  // The choice stays for the club.
  await page.reload();
  await openClubMenu(page);
  await badge.getByRole("button", { name: "Byt lag eller förening" }).click();
  await expect(badge.getByTestId("team-list").getByRole("button", { name: /^U17/ })).toHaveAttribute("aria-current", "true");
});
