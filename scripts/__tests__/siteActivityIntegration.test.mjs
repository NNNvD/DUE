import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import matter from "gray-matter";
const require = createRequire(import.meta.url);
const { makeEvent } = require("../lib/activity");
const { snapshotChange } = require("../lib/snapshot");
const { applyTransition } = require("../lib/transition");

describe("built public activity surface", () => {
  it("renders escaped static revision summaries and suppresses private history everywhere", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "due-site-activity-"));
    const source = process.cwd();
    const sentinel = "SYNTHETIC_PRIVATE_ACTIVITY_SENTINEL";
    try {
      for (const name of ["site", "scripts", "admin", "data"]) if (fs.existsSync(path.join(source, name))) fs.cpSync(path.join(source, name), path.join(root, name), { recursive: true });
      fs.copyFileSync(path.join(source, "eleventy.config.js"), path.join(root, "eleventy.config.js"));
      fs.copyFileSync(path.join(source, "package.json"), path.join(root, "package.json"));
      fs.symlinkSync(path.join(source, "node_modules"), path.join(root, "node_modules"), process.platform === "win32" ? "junction" : "dir");
      const data = { title: "Synthetic visible essay", author: "Synthetic Alice", status: "published", version: "1.0.0", started_at: "2026-10-01", deadline_at: "2026-10-31", published_at: "2026-10-10", initial_status: "complete", keywords: [], release_notes: [] };
      const before = { data, content: "Original argument." };
      const after = { data: { ...data, version: "1.1.0", release_notes: ["Revision <img src=x onerror=alert(1)>"] }, content: "Expanded argument with an objection." };
      const event = makeEvent({ kind: "essay_updated", before, after, slug: "synthetic-visible", type: "major_update", summary: "Example summary <img src=x onerror=alert(1)>", now: new Date("2026-10-15T12:00:00Z") });
      applyTransition(root, [{ path: "site/essays/published/synthetic-visible.md", content: matter.stringify(after.content, after.data) }, snapshotChange("synthetic-visible.md", before.data, before.content), snapshotChange("synthetic-visible.md", after.data, after.content)], event);
      // The old snapshot itself is public-looking; canonical visibility must
      // still suppress it, rather than relying on snapshot metadata alone.
      const hidden = { data: { ...data, title: sentinel, visibility: "private" }, content: sentinel };
      const hiddenEvent = makeEvent({ kind: "essay_updated", before, after: hidden, slug: "synthetic-hidden", type: "minor_update", summary: sentinel, now: new Date("2026-10-16T12:00:00Z") });
      applyTransition(root, [{ path: "site/essays/published/synthetic-hidden.md", content: matter.stringify(hidden.content, hidden.data) }, snapshotChange("synthetic-hidden.md", data, sentinel)], hiddenEvent);
      execFileSync(process.execPath, [path.join(root, "scripts/buildSite.js")], { cwd: root, env: { ...process.env, RUN_AUTOPUBLISH: "0" }, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 4 * 1024 * 1024 });
      const html = fs.readFileSync(path.join(root, "_site/essays/index.html"), "utf8");
      expect(html).toContain("Example summary &lt;img");
      expect(html).not.toContain("<img src=x");
      for (const page of ["_site/essays/published/synthetic-visible/index.html", "_site/essays/published/synthetic-visible/v1.1.0/index.html"]) {
        const essayHtml = fs.readFileSync(path.join(root, page), "utf8");
        if (!page.includes("/v1.1.0/")) expect(essayHtml).toContain("Revision &lt;img");
        expect(essayHtml).not.toContain("<img src=x");
      }
      expect(fs.existsSync(path.join(root, "_site/essays/published/synthetic-visible/v1.0.0/index.html"))).toBe(true);
      expect(fs.existsSync(path.join(root, "_site/essays/published/synthetic-hidden"))).toBe(false);
      const scan = (directory) => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
          const file = path.join(directory, entry.name);
          if (entry.isDirectory()) scan(file);
          else if (/\.(html|json|xml|js)$/.test(entry.name)) expect(fs.readFileSync(file, "utf8"), file).not.toContain(sentinel);
        }
      };
      scan(path.join(root, "_site"));
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }, 60000);
});
