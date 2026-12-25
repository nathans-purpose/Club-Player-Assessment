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
  await page.getByRole("combobox", { name: /^Roll för/ }).first().selectOption({ label: "Styrelse" });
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

  // Changing the chair afterwards changes the opening sentence too.
  // The meeting is an overview; changes start from the pencil (TJ, 2026-12-25).
  await expect(page.getByRole("link", { name: "Ändra" })).toHaveCount(0);
  await page.getByRole("link", { name: "Redigera" }).click();
  await expect(page.getByRole("link", { name: "Ändra" }).first()).toBeVisible();
  await expect(page.getByText(/aldrig varför/)).toBeVisible();
  await page.getByRole("link", { name: "Datum, plats och namn" }).click();
  await page.getByLabel("Ordförande").fill("Per Ek");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByText("Ordförande Per Ek hälsar alla välkomna och förklarar mötet öppnat.")).toBeVisible();

  await page.getByRole("link", { name: "Klar" }).click();
  await page.getByRole("link", { name: "Protokoll som PDF" }).click();
  const minutes = page.locator("article.minutes");
  await expect(minutes.getByRole("heading", { name: `Styrelseprotokoll – ${club}`, level: 1 })).toBeVisible();
  await expect(minutes.getByText("§ 11")).toBeVisible();
  await expect(minutes.getByText("Vid protokollet")).toBeVisible();
  await expect(minutes.getByText("Lisa Holm", { exact: true })).toBeVisible();
  await expect(minutes.getByText("Justerare", { exact: true })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "luckor" })).toBeVisible();

  // An annual meeting follows RF's stadgemall.
  await page.goto(`/klubb/${clubId}/styrelse?nytt=1&typ=annual`);
  await page.getByLabel("Datum").fill("2027-03-11");
  await page.getByRole("button", { name: "Skapa mötet" }).click();
  await expect(page.getByRole("heading", { name: "Fastställande av röstlängd för mötet", level: 4 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fråga om ansvarsfrihet för styrelsen", level: 4 })).toBeVisible();
});

// Starta mötet (TJ, 2026-12-25): the secretary writes point by point or as free
// text, decisions go straight into Beslut tied to the meeting, and at the end
// the notes are saved as they are or read through and finskrivna.
test("the minutes are written during the meeting and decisions land in Beslut", async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const club = `Mötesklubben ${testInfo.project.name} ${Date.now()}`;
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("motet", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(club);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await page.getByRole("combobox", { name: /^Roll för/ }).first().selectOption({ label: "Styrelse" });
  await page.waitForLoadState("networkidle");

  await page.goto(`/klubb/${clubId}/styrelse?nytt=1&typ=board`);
  const today = new Date().toISOString().slice(0, 10);
  await page.getByLabel("Datum").fill(today);
  await page.getByRole("button", { name: "Skapa mötet" }).click();
  await page.getByRole("link", { name: "Starta mötet" }).click();

  // Point by point: jump to Ekonomi, write, and take a decision there.
  await expect(page.getByText("Mötet pågår")).toBeVisible();
  await page.getByRole("navigation", { name: "Dagordningen" }).getByRole("button", { name: /Ekonomi/ }).click();
  await expect(page.getByRole("heading", { name: /Ekonomi/, level: 2 })).toBeVisible();
  await page.getByLabel("Vad sades?").fill("kassören visade läget, 40 000 kr i kassan");
  await page.getByLabel("Vad beslutades?").fill("Köpa nya matchställ till A-laget");
  await page.getByRole("button", { name: "+ Lägg till beslut" }).click();
  await expect(page.getByText("Köpa nya matchställ till A-laget")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Sparat" })).toBeVisible();

  // A point of their own.
  await page.getByRole("button", { name: "+ Egen punkt" }).click();
  await page.getByLabel("Ny punkt").fill("Klubbresa");
  await page.getByRole("button", { name: "Lägg till", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Klubbresa/, level: 2 })).toBeVisible();

  // End, then read through and finskriv.
  await page.getByRole("button", { name: "Avsluta mötet" }).first().click();
  await expect(page.getByRole("heading", { name: "Allt är sparat" })).toBeVisible();
  await page.getByRole("button", { name: "Se över och finskriv" }).click();
  await page.getByRole("button", { name: "Finskriv" }).click();
  await expect(page.getByRole("textbox", { name: /Ekonomi/ })).toHaveValue(/^Finskrivet: kassören visade läget/);
  await expect(page.getByText("Hålla ett extra möte om anläggningen")).toBeVisible();
  await page.getByLabel("Protokollet är klart").check();
  await page.getByRole("button", { name: "Spara protokollet" }).click();

  // The overview shows it read-only, with both decisions.
  await expect(page.getByText("Protokollet är sparat. Besluten från mötet finns under Beslut.")).toBeVisible();
  await expect(page).toHaveURL(/sparat=1/);
  await expect(page.getByRole("region", { name: /^Styrelsemöte/ }).getByText(/Finskrivet: kassören visade läget/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Ändra" })).toHaveCount(0);
  await page.goto(`/klubb/${clubId}/styrelse/beslut`);
  const row = page.getByRole("row", { name: /Köpa nya matchställ till A-laget/ });
  await expect(row.getByRole("link", { name: /Från Styrelsemöte/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Hålla ett extra möte om anläggningen/ })).toBeVisible();
});

// Påminnelse före mötet (TJ, 2026-12-25): chosen when the meeting is made, it
// pops up on every page; the board starts the meeting from it or closes it.
test("a reminder pops up before the meeting, anywhere in the app", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("paminn", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Påminnelseklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await page.getByRole("combobox", { name: /^Roll för/ }).first().selectOption({ label: "Styrelse" });
  await page.waitForLoadState("networkidle");

  // A meeting that starts in 10 minutes, in the browser's own time.
  const start = await page.evaluate(() => {
    const d = new Date(Date.now() + 10 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  });
  await page.goto(`/klubb/${clubId}/styrelse?nytt=1&typ=board`);
  await page.getByLabel("Datum").fill(start.date);
  await page.getByLabel("Tid").fill(start.time);
  await expect(page.getByLabel("Påminnelse")).toHaveValue("15");
  await expect(page.getByRole("group", { name: "Vilka får påminnelsen?" }).getByLabel("Styrelse", { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Skapa mötet" }).click();
  // Leaving before the save has answered would cancel it, so the meeting would never exist.
  await expect(page).toHaveURL(/[?&]mote=/);

  await page.goto(`/klubb/${clubId}/trupp`);
  const reminder = page.getByRole("alertdialog");
  await expect(reminder).toContainText(/Styrelsemöte börjar om \d+ minuter/);
  await reminder.getByRole("button", { name: "Stäng", exact: true }).click();
  await expect(reminder).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  // Closed on this device; started from the box on a fresh one.
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/klubb/${clubId}/hem`);
  await page.getByRole("alertdialog").getByRole("link", { name: "Starta mötet" }).click();
  await expect(page.getByText("Mötet pågår")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
