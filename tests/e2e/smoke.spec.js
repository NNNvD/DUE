const { test, expect } = require("@playwright/test");

const homePath = "/DUE/";
const essaysPath = "/DUE/essays/";
const publishedEssayPath = "/DUE/essays/published/why-we-academics-should-stop-writing-papers/";
const publishedEssayUrl = `https://nnnvd.github.io${publishedEssayPath}`;

test.describe("frontend smoke", () => {
  test("home page renders primary content and navigation", async ({ page }) => {
    await page.goto(homePath);

    await expect(page).toHaveTitle(/DUE/);
    await expect(page.getByRole("heading", { name: "Propose. Panic. Publish." })).toBeVisible();
    await expect(page.locator('link[rel="stylesheet"][href^="/DUE/assets/style.css?v="]')).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Essays", exact: true })).toHaveAttribute("href", "/DUE/essays/");
  });

  test("essay library search narrows results client-side", async ({ page }) => {
    await page.goto(essaysPath);

    await expect(page.getByRole("heading", { name: "Filter and search essays and drafts" })).toBeVisible();

    const results = page.locator("[data-search-results] article");
    await expect(results.first()).toBeVisible();

    await page.locator("[data-filter-search]").fill("Moratorium on Box");

    await expect(results).toHaveCount(1);
    await expect(results.first().getByRole("link", { name: "Moratorium on Box", exact: true })).toBeVisible();
  });

  test("essay library cards show the correct published timing labels", async ({ page }) => {
    await page.goto(essaysPath);

    const searchInput = page.locator("[data-filter-search]");
    const results = page.locator("[data-search-results] article");

    await searchInput.fill("Why I do what I do");
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText("Finished on time");

    await searchInput.fill("Moratorium on Box");
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText("Unfinished on time");
  });

  test("essay library author filters deduplicate equivalent identities", async ({ page }) => {
    await page.goto(essaysPath);

    const noahOption = page
      .locator("[data-filter-author-group] .filter-option")
      .filter({ hasText: "Noah van Dongen" });

    await expect(noahOption).toHaveCount(1);
  });

  test("published essay share button copies the generated link", async ({ page }) => {
    await page.addInitScript(() => {
      window.__copiedText = null;
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (value) => {
            window.__copiedText = value;
          },
        },
      });
    });

    await page.goto(publishedEssayPath);
    await page.getByRole("button", { name: "Copy essay link" }).click();

    await expect(page.locator("[data-share-status]")).toHaveText("Link copied.");
    await expect.poll(() => page.evaluate(() => window.__copiedText)).toBe(publishedEssayUrl);
  });

  test("published essay renders as a card with a responsive details sidebar", async ({ page }, testInfo) => {
    await page.goto(publishedEssayPath);

    const layout = page.locator(".essay-layout");
    const article = page.locator(".essay-main-card");
    const sidebar = page.locator(".essay-sidebar");

    await expect(layout).toHaveCSS("display", "grid");
    await expect(article).toHaveCSS("border-left-width", "6px");
    await expect(page.locator(".share-icon-button")).toHaveCount(4);

    const articleBox = await article.boundingBox();
    const sidebarBox = await sidebar.boundingBox();
    expect(articleBox).not.toBeNull();
    expect(sidebarBox).not.toBeNull();
    if (testInfo.project.name === "desktop-chromium") {
      await expect(sidebar).toHaveCSS("position", "sticky");
      expect(sidebarBox.x).toBeGreaterThan(articleBox.x + articleBox.width);
      expect(sidebarBox.width).toBeLessThan(articleBox.width);
    } else {
      await expect(sidebar).toHaveCSS("position", "static");
      expect(sidebarBox.y).toBeGreaterThan(articleBox.y + articleBox.height);
      expect(Math.abs(sidebarBox.width - articleBox.width)).toBeLessThan(2);
    }
  });

  test("published essay comment form validates required fields", async ({ page }) => {
    await page.goto(publishedEssayPath);
    await page.getByRole("button", { name: "Open prefilled GitHub issue" }).click();

    await expect(page.locator("[data-comment-status]")).toHaveText("Please fix the highlighted fields.");
    await expect(page.locator('[data-error-for="intent"]')).toHaveText("Choose Minor or Major so we can route your note.");
    await expect(page.locator('[data-error-for="name"]')).toHaveText("Add your name or handle so we can attribute credit.");
    await expect(page.locator('[data-error-for="comment"]')).toHaveText("Share a short note so we know what to change.");
  });

  test("published essay feedback prepares a GitHub issue without sending it", async ({ page }) => {
    await page.addInitScript(() => {
      window.__issueUrl = null;
      window.open = (url) => { window.__issueUrl = url; return {}; };
    });

    await page.goto(publishedEssayPath);
    await page.locator("#intent-minor").check();
    await page.locator("#comment-name").fill("Frontend smoke test");
    await page.locator("#comment-body").fill("This is a longer smoke-test comment to verify the frontend submission flow.");
    await page.getByRole("button", { name: "Open prefilled GitHub issue" }).click();

    await expect(page.locator("[data-comment-status]")).toContainText("A prefilled GitHub issue opened");
    const target = new URL(await page.evaluate(() => window.__issueUrl));
    expect(target.origin).toBe("https://github.com");
    expect(target.pathname.toLowerCase()).toBe("/nnnvd/due/issues/new");
    expect(target.searchParams.get("body")).toContain(publishedEssayUrl);
    expect(target.searchParams.get("body")).toContain("Frontend smoke test");
  });
});
