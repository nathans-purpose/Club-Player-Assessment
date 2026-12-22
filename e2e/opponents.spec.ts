import { expect, test } from "@playwright/test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Opponent scouting: a scout reports live from the stand with the match clock
// and ready-made buttons, loses coverage for a while, and the report reaches
// the coaches anyway.

test("a scout reports an opponent live, also without coverage", async ({ page, context }, testInfo) => {
  test.setTimeout(150_000);

  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("motst", testInfo.project.name));
  await expect(page).toHaveURL(/\/kom-igang\/klubb$/);
  await page.getByLabel("Klubbens namn").fill(`Scoutklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];

  // Match › Motståndare, with an own button.
  await page.goto(`/klubb/${clubId}/matcher/motstandare/knappar`);
  await page.getByRole("textbox", { name: "Knappens text", exact: true }).filter({ visible: true }).first().fill("Kort hörna");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("list", { name: "Era knappar" }).getByText("Kort hörna")).toBeVisible();

  await page.goto(`/klubb/${clubId}/matcher/motstandare`);
  await expect(page.getByRole("heading", { name: "Motståndare", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Starta livrapport" }).click();
  await page.getByLabel("Laget du scoutar").fill("IK Påhittad");
  await page.getByLabel("De spelar mot (valfritt)").fill("Annat FF");
  await page.getByRole("button", { name: "Öppna livrapporten" }).click();
  await expect(page).toHaveURL(/\/motstandare\/[0-9a-f-]+\/live$/);

  // Kick-off: the clock starts and each tap gets a minute.
  await page.getByRole("button", { name: "Starta", exact: true }).click();
  await expect(page.getByText("1:a halvlek")).toBeVisible();
  // How they play for a stretch: held until the next tap in the same row.
  await page.getByRole("tab", { name: "Läge" }).click();
  await page.getByRole("group", { name: "Tempo" }).getByRole("button", { name: "Lågt" }).click();
  await page.getByRole("group", { name: "Formation" }).getByRole("button", { name: "4-4-2" }).click();
  await expect(page.getByRole("group", { name: "Tempo" }).getByRole("button", { name: "Lågt" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Laget" }).click();
  await page.getByRole("button", { name: "Långbollar" }).click();
  await page.getByRole("button", { name: "Kort hörna" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Kort hörna" })).toContainText("1'");

  await page.getByRole("tab", { name: "Spelare" }).click();
  await page.getByRole("button", { name: "Nummer 7", exact: true }).click();
  await page.getByRole("button", { name: "Springer på kanten" }).click();
  await page.getByRole("button", { name: "Nyckelspelare" }).click();
  await expect(page.getByTestId("sync")).toHaveText("✓ Skickat");

  // Coverage gone: taps stay on the phone, and go when it comes back.
  await context.setOffline(true);
  await page.getByRole("tab", { name: "Byte/mål" }).click();
  await page.getByRole("group", { name: "Byte: vem går ut?" }).getByRole("button", { name: "7", exact: true }).click();
  await page.getByRole("button", { name: "Nummer 17", exact: true }).click();
  await page.getByRole("button", { name: "⚽ Mål IK Påhittad" }).click();
  await page.getByRole("button", { name: "Nummer 9", exact: true }).click();
  await expect(page.getByTestId("sync")).toContainText("Ingen täckning");
  await context.setOffline(false);
  await expect(page.getByTestId("sync")).toHaveText("✓ Skickat", { timeout: 20_000 });

  // Undo the last tap, then half-time, second half and full time.
  await page.getByRole("tab", { name: "Laget" }).click();
  await page.getByRole("button", { name: "Hög press" }).click();
  await page.getByRole("button", { name: "Ångra" }).click();
  await page.getByRole("button", { name: "Halvtid" }).click();
  await page.getByRole("button", { name: "Starta 2:a" }).click();
  await expect(page.getByText("2:a halvlek")).toBeVisible();
  await expect(page.getByTestId("clock")).toHaveText(/^4[56]:/);
  await page.getByRole("tab", { name: "Läge" }).click();
  await page.getByLabel("Annan formation").fill("5-4-1");
  await page.getByLabel("Annan formation").press("Enter");
  await expect(page.getByText("Just nu: 5-4-1")).toBeVisible();
  await page.getByRole("tab", { name: "Översikt" }).click();
  await expect(page.getByRole("region", { name: "Mest noterat om laget" }).getByText("Långbollar")).toBeVisible();
  await expect(page.getByRole("region", { name: "Matchens skeden" })).toContainText("5-4-1");
  await page.getByRole("button", { name: "Slutsignal" }).click();
  await page.getByRole("button", { name: "Klar" }).click();

  // The report the coaches read.
  await expect(page.getByRole("heading", { name: /IK Påhittad/, level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Matchens skeden" })).toContainText("4-4-2");
  await expect(page.getByRole("region", { name: "Matchens skeden" })).toContainText("5-4-1");
  const team = page.getByRole("region", { name: "Så spelar de" });
  await expect(team.getByText("Långbollar")).toBeVisible();
  await expect(team.getByText("Hög press")).toHaveCount(0);
  const players = page.getByRole("region", { name: "Spelare att hålla koll på" });
  await expect(players.getByText("★ Nyckelspelare")).toBeVisible();
  await expect(players.getByText(/Springer på kanten/)).toBeVisible();
  await expect(players.getByText(/Utbytt 1'/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Mål, byten och noteringar" }).getByText("Mål IK Påhittad (#9)")).toBeVisible();

  // The phase bars also carry "Formation" in their labels.
  await page.getByRole("textbox", { name: "Formation", exact: true }).fill("4-3-3");
  await page.getByLabel("Sammanfattning för tränarna").fill("Pressa deras mittbackar, de slår långt när de stressas.");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByRole("region", { name: "Scoutens sammanfattning" })).toContainText("Pressa deras mittbackar");

  await page.goto(`/klubb/${clubId}/matcher/motstandare`);
  await expect(page.getByText("Klar", { exact: true })).toBeVisible();
});
