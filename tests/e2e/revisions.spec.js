const { test, expect } = require("@playwright/test");

test.describe("revision discovery", () => {
  test.beforeEach(async ({ page }) => {
    // Inject browser fixture data into the served response, never into real essays.
    await page.route("**/DUE/essays/", async (route) => {
      const response = await route.fetch();
      let html = await response.text();
      html = html.replace(/(<script type="application\/json" data-essay-search>)([\s\S]*?)(<\/script>)/, (_, open, source, close) => {
        const essays = JSON.parse(source);
        for (const essay of essays) essay.revisions = [];
        const essay = essays.find((entry) => entry.slug === "wachtkamer");
        essay.revisions = [
          { id: "synthetic-november", occurred_at: "2026-11-02T10:00:00Z", precision: "instant", type: "minor_update", summary: "Synthetic November correction", version: "1.1.1", before: 960, after: 963, delta: 3 },
          { id: "synthetic-october", occurred_at: "2026-10-15T10:00:00Z", precision: "instant", type: "major_update", summary: "Synthetic October expansion", version: "1.1.0", before: 820, after: 960, delta: 140 },
        ];
        return open + JSON.stringify(essays).replace(/</g, "\\u003c") + close;
      });
      await route.fulfill({ response, body: html });
    });
    await page.goto("/DUE/essays/");
    await expect(page.locator("[data-search-interactive]")).toBeVisible();
    if (!(await page.locator("#advanced-filters").isVisible())) await page.locator("[data-filter-toggle]").click();
  });
  test("finds an October major revision despite a newer November minor revision", async ({ page }, testInfo) => {
    await page.locator("[data-revision-type]").selectOption("major_update");
    await page.locator("[data-revision-from]").fill("2026-10-01");
    await page.locator("[data-revision-to]").fill("2026-10-31");
    const cards = page.locator("[data-search-results] > .list-card:visible");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Synthetic October expansion");
    await expect(cards.first()).toContainText("820 → 960 words (+140)");
    await expect(cards.first()).not.toContainText("Synthetic November correction");
    await expect(cards.first().getByRole("link", { name: /Version history/ })).toHaveAttribute("href", "/DUE/essays/published/wachtkamer/history/");
    await expect(page.locator("[data-clear-filters]")).toBeVisible();
    const group = await page.locator("[data-revision-from]").locator("..").locator("..").boundingBox();
    for (const selector of ["[data-revision-from]", "[data-revision-to]"]) {
      const box = await page.locator(selector).boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(group.x + group.width + 1);
    }
    await page.screenshot({ path: testInfo.outputPath("revision-filter.png"), fullPage: true });
    await page.locator("[data-clear-filters]").click();
    await expect(page.locator("[data-revision-type]")).toHaveValue("");
    await expect(page.locator("[data-revision-from]")).toHaveValue("");
    await expect(page.locator("[data-search-results] > .list-card:visible")).not.toHaveCount(1);
  });
  test("composes revision filters with language filters", async ({ page }) => {
    await page.locator("[data-revision-type]").selectOption("major_update");
    await page.locator('[data-filter-language-group] input[value="en"]').check();
    await expect(page.locator("[data-search-results] > .list-card:visible")).toHaveCount(0);
    await page.locator('[data-filter-language-group] input[value="en"]').uncheck();
    await expect(page.locator("[data-search-results] > .list-card:visible")).toHaveCount(1);
  });
});
