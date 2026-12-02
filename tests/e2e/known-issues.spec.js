const { test, expect } = require("@playwright/test");

const homePath = "/DUE/";
const publishedEssayPath = "/DUE/essays/published/why-we-academics-should-stop-writing-papers/";
const historyPath = `${publishedEssayPath}history/`;
const essayTitle = "Why we, academics, should stop writing papers";
const publishedUrl = `https://nnnvd.github.io${publishedEssayPath}`;

test.describe("metadata and normalization", () => {
  test("home page canonical should include the GitHub Pages path prefix", async ({ page }) => {
    await page.goto(homePath);

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://nnnvd.github.io/DUE/");
  });

  test("published essay document title should use the essay title", async ({ page }) => {
    await page.goto(publishedEssayPath);

    await expect(page).toHaveTitle(essayTitle);
  });

  test("published essay JSON-LD should point at the essay URL", async ({ page }) => {
    await page.goto(publishedEssayPath);

    const payload = await page.locator('script[type="application/ld+json"]').textContent();
    const parsed = JSON.parse(payload || "{}");

    expect(parsed.headline).toBe(essayTitle);
    expect(parsed.url).toBe(publishedUrl);
    expect(parsed.mainEntityOfPage).toBe(publishedUrl);
  });

  test("comment form essayUrl should be normalized", async ({ page }) => {
    await page.goto(publishedEssayPath);

    const essayUrl = await page.locator('input[name="essayUrl"]').inputValue();

    expect(essayUrl).toBe(publishedUrl);
  });

  test("version history page should use plain metadata without broken article schema", async ({ page }) => {
    await page.goto(historyPath);

    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      `Browse every published snapshot and release note for ${essayTitle}.`
    );
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  });
});
