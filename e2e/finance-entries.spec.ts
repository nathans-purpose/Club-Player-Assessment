import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Ekonomi during the year (TJ, 2026-12-24): a new sponsor or a purchase is
// added as an entry, with a photo or PDF of the receipt, without opening the
// whole budget. Since 2026-12-25 the outcome comes only from entries (TJ), and
// a row opens the entries behind its sum.
test("an entry with a receipt adds to the row's outcome", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const year = new Date().getFullYear();
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("kvitto", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Kvittoklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await page
    .getByRole("combobox", { name: /^Roll för/ })
    .first()
    .selectOption({ label: "Styrelse / ägare" });
  await page.waitForLoadState("networkidle");

  const tabs = page.getByRole("navigation", { name: "Visa" });

  // A budget: only budget amounts, the outcome is not typed in by hand.
  await page.goto(`/klubb/${clubId}/ekonomi?ar=${year}`);
  await page.getByRole("button", { name: "Lägg upp budgeten" }).click();
  // With a budget, Ekonomi opens on its overview; the budget is a tab of its own.
  await tabs.getByRole("link", { name: "Budget", exact: true }).click();
  await page.getByRole("link", { name: "Ändra budget" }).click();
  const sponsors = page.getByRole("textbox", { name: "Sponsorer, budget" });
  await sponsors.fill("100000");
  await expect(page.getByRole("textbox", { name: "Sponsorer, utfall" })).toHaveCount(0);
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByRole("button", { name: "Ny post" })).toBeVisible();

  // A new sponsor pays: a row of its own, made in the same step, with the agreement as a picture.
  await page.getByRole("button", { name: "Ny post" }).click();
  const dialog = page.getByRole("dialog", { name: `Ny post ${year}` });
  await dialog.getByText("Intäkt (in)").click();
  await dialog.getByLabel("Rad i budgeten").selectOption({ label: "Sponsorer" });
  await dialog.getByLabel("Belopp, kr").fill("15 000");
  await dialog.getByLabel("Vad gäller det?").fill("Byggfirman, första delen");
  await dialog.locator('input[type="file"]:not([capture])').setInputFiles("e2e/fixtures/brand.png");
  await dialog.getByRole("button", { name: "Spara posten" }).click();
  await expect(dialog).toBeHidden();

  // The row's outcome is its entry, and pressing the row shows the entry behind the sum.
  const row = page.getByRole("button", { name: "Sponsorer: visa vad summan består av", exact: true });
  await expect(row).toContainText("15");
  await expect(row).toContainText("1 post");
  await row.click();
  const parts = page.getByRole("dialog", { name: "Sponsorer" });
  await expect(parts.getByText("Byggfirman, första delen")).toBeVisible();
  await parts.getByRole("button", { name: "Stäng" }).click();
  // The latest entries also show under the budget.
  await expect(page.getByRole("region", { name: "Senaste poster" }).getByText("Byggfirman, första delen")).toBeVisible();

  // Costs can get a row of their own too.
  await page.getByRole("button", { name: "Ny post" }).click();
  await dialog.getByText("Kostnad (ut)").click();
  await dialog.getByLabel("Rad i budgeten").selectOption({ label: "+ Ny rad …" });
  await dialog.getByLabel("Namn på den nya raden").fill("Matchställ");
  await dialog.getByLabel("Belopp, kr").fill("8400");
  await dialog.getByLabel("Vad gäller det?").fill("Matchställ 20 st");
  await dialog.getByRole("button", { name: "Spara posten" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Matchställ: visa vad summan består av", exact: true })).toContainText("8");

  // The entries, with the receipt behind its link.
  await page.getByRole("link", { name: "Poster (2)", exact: true }).click();
  await expect(page.getByText("Byggfirman, första delen", { exact: true }).filter({ visible: true })).toBeVisible();
  const receipt = page.getByRole("link", { name: "Öppna kvittot: Byggfirman, första delen" });
  const response = await page.request.get((await receipt.getAttribute("href"))!);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/jpeg");

  // Removing it takes the outcome back.
  await page.getByRole("button", { name: "Ta bort Byggfirman, första delen" }).click();
  await page.getByRole("dialog", { name: "Ta bort posten?" }).getByRole("button", { name: "Ta bort" }).click();
  await expect(page.getByRole("link", { name: "Poster (1)", exact: true })).toBeVisible();

  // Sponsorer: an agreement, and a payment that names it counts against it.
  await page.goto(`/klubb/${clubId}/ekonomi/sponsorer?ar=${year}`);
  await page.getByRole("button", { name: "Ny sponsor" }).click();
  const sponsorDialog = page.getByRole("dialog", { name: "Ny sponsor" });
  await sponsorDialog.getByLabel("Namn").fill("Byggfirman Nord");
  await sponsorDialog.getByLabel("Avtalat per år, kr").fill("30000");
  await sponsorDialog.getByRole("button", { name: "Spara" }).click();
  await expect(sponsorDialog).toBeHidden();
  await expect(page.getByText("Inte betalt").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Betalning" }).click();
  const payment = page.getByRole("dialog", { name: `Ny post ${year}` });
  await expect(payment.getByLabel("Från sponsor (valfritt)")).toHaveValue(/.+/);
  await payment.getByLabel("Rad i budgeten").selectOption({ label: "Sponsorer" });
  await payment.getByLabel("Belopp, kr").fill("10000");
  await payment.getByLabel("Vad gäller det?").fill("Byggfirman Nord, del 1");
  await payment.getByRole("button", { name: "Spara posten" }).click();
  await expect(payment).toBeHidden();
  await expect(page.getByText("Delvis betalt").filter({ visible: true })).toBeVisible();

  // Kassan and Prognos are built from the same entries.
  await tabs.getByRole("link", { name: "Kassan", exact: true }).click();
  await expect(page.getByText("In hittills").filter({ visible: true })).toBeVisible();
  await tabs.getByRole("link", { name: "Prognos", exact: true }).click();
  await expect(page.getByText("Prognos för året").filter({ visible: true })).toBeVisible();

  // The overview gathers it all, and each part leads to its tab.
  await page.goto(`/klubb/${clubId}/ekonomi?ar=${year}`);
  const overview = page.locator("a.card");
  await expect(overview.filter({ hasText: "Senaste poster" })).toContainText("Matchställ 20 st");
  await overview.filter({ hasText: "Kassan" }).click();
  await expect(page).toHaveURL(/\/ekonomi\/kassa\?ar=/);

  // Next year: the board picks which rows follow and raises one; the outcome stays behind.
  await page.goto(`/klubb/${clubId}/ekonomi?ar=${year + 1}`);
  await page.getByRole("checkbox", { name: "Matchställ följer med", exact: true }).uncheck();
  await page.getByRole("radio", { name: /Ändra belopp/ }).click();
  await page.getByRole("textbox", { name: "Sponsorer, ny budget", exact: true }).fill("120000");
  await expect(page.getByText("+20 %")).toBeVisible();
  await page.getByRole("button", { name: `Lägg upp budgeten för ${year + 1}` }).click();
  await tabs.getByRole("link", { name: "Budget", exact: true }).click();
  const next = page.getByRole("button", { name: "Sponsorer: visa vad summan består av", exact: true });
  await expect(next).toContainText("120");
  await expect(next).not.toContainText("1 post");
  await expect(page.getByRole("button", { name: /^Matchställ:/ })).toHaveCount(0);

  // A payment that comes back: four weekly payments from 1 January, the first saved now.
  await page.goto(`/klubb/${clubId}/ekonomi?ar=${year}&vy=poster`);
  await page.getByRole("button", { name: "Ny post" }).first().click();
  await dialog.getByText("Kostnad (ut)").click();
  await dialog.getByLabel("Rad i budgeten").selectOption({ label: "+ Ny rad …" });
  await dialog.getByLabel("Namn på den nya raden").fill("Planhyra");
  await dialog.getByLabel("Datum").fill(`${year}-01-01`);
  await dialog.getByLabel("Vad gäller det?").fill("Konstgräset");
  await dialog.getByLabel("Återkommande betalning").check();
  await dialog.getByLabel("Hur ofta?").selectOption({ label: "Varje vecka" });
  await dialog.getByLabel("Belopp per gång, kr").fill("500");
  await dialog.getByLabel(/^Hur många gånger/).fill("4");
  await expect(dialog.getByText("4. 22 jan")).toBeVisible();
  await expect(dialog.getByText("Totalt 2 000 kr")).toBeVisible();
  await dialog.getByRole("button", { name: "Spara posten" }).click();
  await expect(dialog).toBeHidden();

  // The rest are due, and one press books the next one.
  const recurring = page.getByRole("region", { name: "Återkommande" });
  await expect(recurring).toContainText("Konstgräset");
  await expect(recurring).toContainText("3 att bokföra");
  await recurring.getByRole("button", { name: `Bokför Konstgräset ${year}-01-08` }).click();
  await expect(recurring).toContainText("2 att bokföra");
  await page.goto(`/klubb/${clubId}/ekonomi/prognos?ar=${year}`);
  await expect(page.getByText("Om bara det planerade kommer").filter({ visible: true })).toBeVisible();
});
