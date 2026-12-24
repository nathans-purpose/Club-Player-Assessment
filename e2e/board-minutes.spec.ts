import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// A new meeting starts by choosing its type (TJ, 2026-12-24). A board meeting
// gets TJ's red thread with what the app knows filled in; the minutes carry
// the date, attendance, numbered paragraphs and the signature lines.
test("a board meeting starts from a template and its minutes hold up", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const club = `Protokollklubben ${testInfo.project.name} ${Date.now()}`;
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("protokoll", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(club);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await page.getByRole("combobox", { name: /^Roll för/ }).first().selectOption({ label: "Styrelse / ägare" });
  await page.waitForLoadState("networkidle");

  await page.goto(`/klubb/${clubId}/styrelse`);
  await page.getByRole("link", { name: "+ Nytt möte" }).click();
  await expect(page.getByRole("heading", { name: "Vad är det för möte?" })).toBeVisible();
  for (const kind of ["Styrelsemöte", "Konstituerande styrelsemöte", "Årsmöte", "Extra årsmöte", "Eget möte"]) {
    await expect(page.getByRole("link", { name: new RegExp(`^${kind}`) })).toBeVisible();
  }
  await page.getByRole("link", { name: /^Styrelsemöte/ }).click();
  await page.getByLabel("Datum").fill("2027-02-10");
  await page.getByLabel("Tid").fill("19:00");
  await page.getByLabel("Plats").fill("Klubbstugan");
  await page.getByLabel(/^Närvarande/).fill("Anna Berg, Omar Ali, Lisa Holm");
  await page.getByLabel("Ordförande").fill("Anna Berg");
  await page.getByLabel("Sekreterare").fill("Lisa Holm");
  await page.getByLabel("Justeras av").fill("Omar Ali");
  await page.getByRole("button", { name: "Skapa mötet" }).click();

  // TJ's points, with the names filled in and the team's name in the sporting point.
  await expect(page.getByRole("heading", { name: "Sportsligt – Herr A", level: 4 })).toBeVisible();
  await expect(page.getByText("Ordförande Anna Berg hälsar alla välkomna och förklarar mötet öppnat.")).toBeVisible();
  await expect(page.getByText("Styrelsen beslutar att utse Omar Ali att tillsammans med ordföranden justera dagens protokoll.")).toBeVisible();
  await expect(page.getByText(/luckor kvar att fylla i/)).toBeVisible();
  await expect(page.getByText(/aldrig varför/)).toBeVisible();

  // Changing the chair afterwards changes the opening sentence too.
  await page.getByRole("link", { name: "Redigera" }).click();
  await page.getByLabel("Ordförande").fill("Per Ek");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByText("Ordförande Per Ek hälsar alla välkomna och förklarar mötet öppnat.")).toBeVisible();

  await page.getByRole("link", { name: "Protokoll som PDF" }).click();
  const minutes = page.locator("article.minutes");
  await expect(minutes.getByRole("heading", { name: `Styrelseprotokoll – ${club}`, level: 1 })).toBeVisible();
  await expect(minutes.getByText("§ 11")).toBeVisible();
  await expect(minutes.getByText("Vid protokollet")).toBeVisible();
  await expect(minutes.getByText("Lisa Holm", { exact: true })).toBeVisible();
  await expect(minutes.getByText("Justerare", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("luckor");

  // An annual meeting follows RF's stadgemall.
  await page.goto(`/klubb/${clubId}/styrelse?nytt=1&typ=annual`);
  await page.getByLabel("Datum").fill("2027-03-11");
  await page.getByRole("button", { name: "Skapa mötet" }).click();
  await expect(page.getByRole("heading", { name: "Fastställande av röstlängd för mötet", level: 4 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fråga om ansvarsfrihet för styrelsen", level: 4 })).toBeVisible();
});
