const { test, expect } = require("@playwright/test");

test("build manifest identifies the content in the public page", async ({ page, request }) => {
  const response = await request.get("/DUE/deployment.json");
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.source_commit).toMatch(/^[a-f0-9]{40}$/);
  const essay = manifest.essays.find((entry) => entry.slug === "wachtkamer");
  await page.goto(essay.url);
  await expect(page.locator('meta[name="due-essay-hash"]')).toHaveAttribute("content", essay.body_hash);
});

test.describe("static fallback", () => {
  test.use({ javaScriptEnabled: false });
  test("retains the essay library without JavaScript", async ({ page }) => {
    await page.goto("/DUE/essays/");
    await expect(page.locator("[data-search-fallback]")).toBeVisible();
    await expect(page.locator("[data-search-interactive]")).toBeHidden();
    await expect(page.locator('[data-search-fallback] a[href="/DUE/essays/published/wachtkamer/"]').last()).toBeVisible();
  });
});
