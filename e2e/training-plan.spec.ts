import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Träningsplan: a coach plans a session on the pitch, picks a suggested
// exercise, ticks who is there, places the players on the dots and opens the
// session for the pitch and as a PDF. The phone shows the session as a list.
test("a coach plans a session and shows it at the pitch", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const desktop = testInfo.project.name === "desktop";
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("traningsplan", testInfo.project.name));
  await page
    .getByLabel("Klubbens namn")
    .fill(`Träningsklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page
    .getByRole("group", { name: "Är några spelare under 18 år?" })
    .getByText("Nej", { exact: true })
    .click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page
    .getByLabel("Spelarlista")
    .fill(
      [
        "1 Test Målvaktsson MV",
        "2 Test Backsson försvar",
        "4 Test Mittbacksson försvar",
        "8 Test Mittfältsson mittfält",
        "9 Test Anfallsson anfall",
      ].join("\n"),
    );
  await page.getByRole("button", { name: "Lägg till i listan" }).click();
  await page.getByRole("button", { name: "Spara 5 spelare" }).click();
  await expect(page).not.toHaveURL(/\/spelare$/);

  await page.goto(`/klubb/${clubId}/fys/plan`);
  // The tab opens on the plans made; Nytt pass opens the calendar.
  await expect(page.getByTestId("plan-overview")).toBeVisible();
  await page.getByRole("button", { name: "＋ Nytt pass" }).click();
  const calendar = page.getByTestId("plan-calendar");
  await expect(calendar.locator("[aria-current=date]")).toBeVisible();
  await calendar.getByRole("button", { name: "＋ Skapa pass" }).click();
  await expect(page).toHaveURL(/pass=/);

  if (desktop) {
    const plan = page.getByTestId("plan-desktop");
    await plan.getByLabel("Passets tema").fill("Uppspel");
    await plan.getByRole("button", { name: "Förslag", exact: true }).click();
    await plan.getByRole("button", { name: "Skott", exact: true }).click();
    await plan
      .getByTestId("suggestions")
      .getByRole("button", { name: /^Avslut efter väggspel/ })
      .click();
    await expect(plan.getByLabel("Övningens namn")).toHaveValue(
      "Avslut efter väggspel",
    );
    // The players who came are placed on the dots: 4 dots, 5 players.
    await expect(plan.getByTestId("placed-count")).toHaveText(
      "4 av 4 placerade",
    );

    // Two players are away; the dots are filled again without them.
    await plan.getByTestId("attendance-button").click();
    const dialog = page.getByTestId("attendance-dialog");
    await dialog.getByRole("checkbox").nth(3).uncheck();
    await dialog.getByRole("checkbox").nth(4).uncheck();
    // Search and filter in Närvaro.
    await dialog.getByRole("button", { name: /^Borta/ }).click();
    await expect(dialog.getByRole("checkbox")).toHaveCount(2);
    await dialog.getByRole("button", { name: /^Alla \d/ }).click();
    await dialog.getByPlaceholder("Sök namn eller nummer").fill("målvakt");
    await expect(dialog.getByRole("checkbox")).toHaveCount(1);
    await dialog.getByPlaceholder("Sök namn eller nummer").fill("");
    await dialog.getByRole("button", { name: "Klar" }).click();
    await expect(plan.getByTestId("attendance-button")).toContainText("3/5");
    await plan.getByRole("button", { name: "Fördela spelare" }).click();
    await expect(plan.getByTestId("placed-count")).toHaveText(
      "3 av 4 placerade",
    );
    await expect(
      plan.getByRole("status").filter({ hasText: /^Sparat$/ }),
    ).toBeVisible({ timeout: 10_000 });

    // Kept after a reload.
    await page.reload();
    await expect(
      page.getByTestId("plan-desktop").getByLabel("Passets tema"),
    ).toHaveValue("Uppspel");

    // Back to all plans: the plan is listed and opens again.
    await page
      .getByTestId("plan-desktop")
      .getByRole("link", { name: "Alla pass" })
      .click();
    await page
      .getByTestId("plan-overview")
      .getByRole("link", { name: /Uppspel/ })
      .click();

    await page
      .getByTestId("plan-desktop")
      .getByRole("link", { name: "▶ Visa på planen" })
      .click();
  } else {
    await expect(page.getByTestId("plan-phone")).toBeVisible();
    await page
      .getByTestId("plan-phone")
      .getByRole("link", { name: "▶ Starta passet" })
      .click();
  }
  const presenter = page.getByTestId("presenter");
  await expect(presenter).toBeVisible();
  await expect(presenter).toHaveAttribute(
    "data-orientation",
    desktop ? "horizontal" : "vertical",
  );
  await expect(presenter.getByRole("timer")).toHaveText(
    desktop ? "12:00" : "15:00",
  );

  await page.goto(page.url().replace(/\/visa.*$/, "/pdf"));
  await expect(page.getByTestId("plan-pdf")).toContainText("Sida 1 av 2");
});
