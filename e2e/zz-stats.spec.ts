import { execSync } from "node:child_process";
import { expect, test } from "./test";
import { signInHere, skipPlayingIdea } from "./helpers";
const M = "/tmp/shots/media/";
test("stats shot", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/kom-igang");
  await signInHere(page, `stat-${Date.now()}@example.com`);
  await page.getByLabel("Klubbens namn").fill("Exempelklubben IF");
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  const base = `/klubb/${clubId}/marknadsforing`;
  await page.goto(base);
  await page.getByRole("textbox", { name: "Klubbens Instagram" }).fill("exempelklubbenif");
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Testläge: inget publiceras på riktigt")).toBeVisible();
  const posts: [string[], string, string?][] = [
    [["1.jpg", "2.jpg", "3.jpg"], "Matchdag! Vi tar emot Norrby BK kl. 15:00 #vimotnorrby"],
    [["2.jpg"], "Startelvan mot Norrby är klar"],
    [["story.jpg"], "", "Story"],
    [["3.jpg"], "Kiosken har nya bullar i år"],
    [["1.jpg", "3.jpg"], "Bilder från träningslägret"],
  ];
  for (const [files, caption, kind] of posts) {
    await page.goto(base);
    await page.locator('input[type="file"]').setInputFiles(files.map((f) => M + f));
    await expect(page.getByRole("img", { name: `Bild ${files.length}` })).toBeVisible();
    if (kind) await page.getByRole("radio", { name: new RegExp(kind) }).check({ force: true });
    if (caption) await page.getByRole("textbox", { name: /Bildtext|Text/ }).fill(caption);
    await page.getByRole("button", { name: "Publicera (test)" }).click();
    await expect(page).toHaveURL(/kommentarer/);
  }
  execSync(
    `sudo docker exec -i supabase_db_club-player-assessment psql -U postgres -q -c "update marketing_posts p set published_at = now() - (x.n || ' hours')::interval, stats_at = null from (select id, (row_number() over (order by created_at)) as rn from marketing_posts where club_id = '${clubId}') r, (values (1, 170), (2, 120), (3, 20), (4, 70), (5, 30)) x(rn2, n) where r.id = p.id and x.rn2 = r.rn"`,
  );
  await page.goto(`${base}/statistik`);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "/mnt/project-files/marknadsforing/byggt/5-statistik.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/mnt/project-files/marknadsforing/byggt/6-mobil-statistik.png", fullPage: true });
});
