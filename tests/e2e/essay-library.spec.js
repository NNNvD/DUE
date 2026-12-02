const { test, expect } = require("@playwright/test");

test.describe("essay library", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/DUE/essays/");
    await expect(page.locator("[data-search-interactive]")).toBeVisible();
  });

  test("uses the revised library language", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Essay library" })).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search essays" })).toBeVisible();
  });

  test("lists published essays before drafts", async ({ page }) => {
    const cards = page.locator("[data-search-results] > .list-card");
    await expect(cards.first()).toBeVisible();

    const statuses = await cards.evaluateAll((nodes) => nodes.map((node) => node.dataset.status));
    const firstDraft = statuses.findIndex((status) => status === "draft" || status === "proposed");
    if (firstDraft !== -1) {
      expect(statuses.slice(firstDraft).every((status) => status === "draft" || status === "proposed")).toBeTruthy();
    }
  });

  test("switches between compact and preview views", async ({ page }) => {
    const results = page.locator("[data-search-results]");
    const previewButton = page.getByRole("button", { name: "Preview" });
    const compactButton = page.getByRole("button", { name: "Compact" });

    await expect(results).toHaveAttribute("data-view", "compact");
    await previewButton.click();
    await expect(results).toHaveAttribute("data-view", "preview");
    await expect(page.locator(".list-card__preview").first()).toBeVisible();

    await compactButton.click();
    await expect(results).toHaveAttribute("data-view", "compact");
    await expect(page.locator(".list-card__preview").first()).toBeHidden();
  });

  test("shows the draft countdown only as a pill", async ({ page }) => {
    // An accepted draft may publish between runs. Test the public draft state
    // with an in-browser fixture instead of depending on a real open deadline.
    await page.route("**/DUE/essays/", async (route) => {
      const response = await route.fetch();
      const html = (await response.text()).replace(/(<script type="application\/json" data-essay-search>)([\s\S]*?)(<\/script>)/, (_, start, json, end) => {
        const entries = JSON.parse(json);
        const draft = { ...entries[0], id: "synthetic-draft", slug: "synthetic-draft", title: "Synthetic deadline fixture", url: "/DUE/essays/drafts/synthetic-draft/", status: "draft", time_status: "draft", published_at: null, version: "0.1.0", deadline_at: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) };
        return start + JSON.stringify([...entries, draft]).replace(/</g, "\\u003c") + end;
      });
      await route.fulfill({ response, body: html });
    });
    await page.goto("/DUE/essays/");
    const draftCard = page.locator("[data-search-results] > .list-card[data-status='draft'], [data-search-results] > .list-card[data-status='proposed']").first();
    await expect(draftCard).toBeVisible();
    await expect(draftCard.locator(".deadline-badge")).toBeVisible();
    await expect(draftCard.locator(".countdown")).toHaveCount(0);
  });

  test("filters by language and labels Dutch essays as Nederlands", async ({ page }) => {
    if (!(await page.locator("#advanced-filters").isVisible())) await page.locator("[data-filter-toggle]").click();
    const languageGroup = page.locator("[data-filter-language-group]");
    await expect(languageGroup.getByText("English", { exact: true })).toBeVisible();
    await expect(languageGroup.getByText("Nederlands", { exact: true })).toBeVisible();

    const wachtkamer = page.locator('[data-search-results] > [data-essay-id$="-wachtkamer"]');
    await expect(wachtkamer).toHaveAttribute("data-language", "nl");
    await expect(wachtkamer.getByText("Nederlands", { exact: true })).toBeVisible();

    await languageGroup.locator('input[value="nl"]').check();
    await expect(wachtkamer).toBeVisible();
    await expect(page.locator('[data-search-results] > .list-card[data-language="en"]:visible')).toHaveCount(0);
  });
});

test.describe("essay language details", () => {
  test("shows language in an essay details sidebar", async ({ page }) => {
    await page.goto("/DUE/essays/published/why-we-academics-should-stop-writing-papers/");
    await expect(page.locator(".essay-sidebar .essay-property-list")).toContainText("Language");
    await expect(page.locator(".essay-sidebar .essay-property-list")).toContainText("English");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
