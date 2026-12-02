const { test, expect } = require("@playwright/test");
const essayPath = "/DUE/essays/published/why-we-academics-should-stop-writing-papers/";

test("navigation identifies the current section", async ({ page }) => {
  await page.goto(essayPath);
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "Essays", exact: true })).toHaveAttribute("aria-current", "page");
});

test("reading text stays aligned and the main action has readable contrast", async ({ page }) => {
  await page.goto(essayPath);
  expect(await page.locator(".essay-content p").first().evaluate((element) => getComputedStyle(element).textAlign)).toBe("start");
  await expect(page.locator(".essay-content em").first()).toHaveCSS("font-style", "italic");
  await page.goto("/DUE/");
  const ratio = await page.getByRole("link", { name: "Browse essays", exact: true }).first().evaluate((element) => {
    const luminance = (text) => {
      const channels = text.match(/[\d.]+/g).slice(0, 3).map(Number).map((value) => value / 255).map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
      return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
    };
    const style = getComputedStyle(element), values = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a);
    return (values[0] + .05) / (values[1] + .05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test("narrow screens keep the header compact, action inside its column and results near the top", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Phone breakpoints are covered in the mobile project");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/DUE/");
    await page.evaluate(() => document.fonts.ready);
    const bounds = await page.evaluate(() => {
      const header = document.querySelector(".site-header").getBoundingClientRect();
      const copy = document.querySelector(".home-hero__copy").getBoundingClientRect();
      const action = document.querySelector(".home-hero .button-link").getBoundingClientRect();
      return { headerHeight: header.height, left: action.left - copy.left, right: copy.right - action.right, height: action.height, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(bounds.headerHeight).toBeLessThan(150);
    expect(bounds.left).toBeGreaterThanOrEqual(-1); expect(bounds.right).toBeGreaterThanOrEqual(-1);
    expect(bounds.height).toBeGreaterThanOrEqual(44); expect(bounds.overflow).toBe(false);
    await page.goto("/DUE/essays/");
    await expect(page.locator("[data-search-results] article").first()).toBeVisible();
    const first = await page.locator("[data-search-results] article").first().boundingBox();
    expect(first.y).toBeLessThan(950);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("static essay browsing works without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage(); await page.goto("/DUE/essays/");
    await expect(page.locator("[data-search-fallback]")).toBeVisible();
    expect(await page.locator("[data-search-fallback] article").count()).toBeGreaterThan(0);
  } finally { await context.close(); }
});

test("reduced motion disables decorative transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.goto("/DUE/");
  await expect(page.locator(".home-hero .button-link")).toHaveCSS("transition-duration", "0s");
});
