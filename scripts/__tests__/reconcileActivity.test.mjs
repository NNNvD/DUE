import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import matter from "gray-matter";
const require = createRequire(import.meta.url);
const { reconcile } = require("../reconcileActivity");
const { readEvents, hash } = require("../lib/activity");
const { monthlyReport } = require("../lib/activity/report");
const { previousPublished, acceptRevision } = require("../lib/editorialTransition");
const { assertMergeContent } = require("../bumpVersionAndCredit");
const { run: generateReport } = require("../generateMonthlyReport");
const roots = [];
afterEach(() => { for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });
function workspace({ status = "published" } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "due-observer-")); roots.push(root);
  const git = (args, time = "2026-09-01T12:00:00Z") => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_AUTHOR_DATE: time, GIT_COMMITTER_DATE: time } }).trim();
  git(["init", "-b", "main"]); git(["config", "user.name", "Synthetic test"]); git(["config", "user.email", "test@localhost"]);
  const data = { title: "Essay", author: "alice", status, version: "1.0.0", initial_status: "unfinished", started_at: "2026-09-01", deadline_at: "2026-11-04", published_at: status === "published" ? "2026-09-30" : null };
  const file = `site/essays/${status === "published" ? "published" : "drafts"}/essay.md`;
  const write = (extra = {}, content = "Original three words.", target = file) => { const full = path.join(root, target); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, matter.stringify(content, { ...data, ...extra })); };
  const commit = (time) => { git(["add", "site"]); return git(["commit", "-m", "Synthetic transition"], time); };
  write(); commit();
  const capture = (extra = {}) => reconcile({ root, referenceTime: new Date("2026-10-01T00:00:00Z"), ...extra });
  return { root, git, write, commit, capture, file };
}
describe("accepted source reconciliation", () => {
  it("marks a real report incomplete when committed changes are still uncaptured", () => {
    const w = workspace();
    w.capture({ apply: true, initialize: true, referenceTime: new Date("2026-09-01T00:00:00Z") });
    const output = fs.mkdtempSync(path.join(os.tmpdir(), "due-real-report-test-")); roots.push(output);
    const args = ["--month", "2026-10", "--cutoff", "2026-11-01T00:00:00Z", "--output", output];
    expect(generateReport(args, { root: w.root }).complete).toBe(true);
    w.write({}, "A body changed without a declared version."); w.commit("2026-10-05T10:00:00Z");
    const partial = generateReport(args, { root: w.root });
    expect(partial.complete).toBe(false);
    expect(partial.body).toContain("uncaptured changes or unresolved gaps");
    expect(() => generateReport(["--month", "2099-01", "--cutoff", "2099-02-01T00:00:00Z", "--output", output], { root: w.root })).toThrow(/future/);
  });
  it("preserves current published versions at baseline without inventing publication events", () => {
    const w = workspace();
    w.capture({ apply: true, initialize: true });
    const snapshot = path.join(w.root, "site/essays/snapshots/essay/v1.0.0.md");
    expect(fs.readFileSync(snapshot, "utf8")).toContain("Original three words.");
    expect(readEvents(w.root).map((event) => event.event_kind)).toEqual(["coverage_baseline"]);
    const original = fs.readFileSync(snapshot, "utf8");
    w.capture({ apply: true });
    expect(fs.readFileSync(snapshot, "utf8")).toBe(original);
  });
  it("does not overwrite a conflicting legacy version while initializing", () => {
    const w = workspace();
    const snapshot = path.join(w.root, "site/essays/snapshots/essay/v1.0.0.md");
    fs.mkdirSync(path.dirname(snapshot), { recursive: true });
    fs.writeFileSync(snapshot, matter.stringify("A different legacy body.", { version: "1.0.0" }));
    expect(w.capture().gaps[0].reason).toMatch(/Snapshot body conflicts/);
    expect(() => w.capture({ apply: true, initialize: true })).toThrow(/gaps/);
    expect(fs.readFileSync(snapshot, "utf8")).toContain("A different legacy body.");
    expect(readEvents(w.root)).toHaveLength(0);
  });
  it("preserves both reviewed legacy texts and never waives a future version collision", () => {
    const w = workspace();
    const snapshotPath = "site/essays/snapshots/essay/v1.0.0.md", snapshot = path.join(w.root, snapshotPath);
    fs.mkdirSync(path.dirname(snapshot), { recursive: true });
    fs.writeFileSync(snapshot, matter.stringify("A different legacy body.\n", { version: "1.0.0" }));
    const canonical = matter.read(path.join(w.root, w.file));
    const record = { source_commit: w.git(["rev-parse", "HEAD"]), essay_path: w.file, snapshot_path: snapshotPath, canonical_hash: hash(canonical.content), snapshot_hash: hash(matter.read(snapshot).content), status: "unresolved" };
    fs.mkdirSync(path.join(w.root, "data/activity"), { recursive: true });
    fs.writeFileSync(path.join(w.root, "data/activity/legacy-conflicts.json"), JSON.stringify([record]));
    const result = w.capture({ apply: true, initialize: true });
    expect(result.legacy_snapshot_conflicts).toHaveLength(1);
    expect(fs.readFileSync(snapshot, "utf8")).toContain("A different legacy body.");
    expect(fs.readFileSync(path.join(w.root, result.legacy_snapshot_conflicts[0].observation_path), "utf8")).toBe(fs.readFileSync(path.join(w.root, w.file), "utf8"));
    expect(readEvents(w.root).map((event) => event.event_kind)).toEqual(["coverage_baseline"]);
    expect(() => acceptRevision(path.join(w.root, w.file), fs.readFileSync(path.join(w.root, w.file), "utf8"), { ...canonical.data, version: "1.1.0" }, "Attempted replacement", { root: w.root, before: canonical, type: "major_update", summary: "Changed" })).toThrow(/Legacy version conflict requires review/);
    w.write({ version: "1.1.0", release_notes: ["Expanded."] }, "New accepted-looking body."); w.commit("2026-10-10T12:00:00Z");
    expect(() => w.capture({ apply: true })).toThrow(/Snapshot body conflicts/);
  });
  it("requires explicit initialization and records current state without inventing historical starts", () => {
    const w = workspace({ status: "draft" });
    expect(w.capture().by_kind).toEqual({ coverage_baseline: 1 });
    expect(() => w.capture({ apply: true })).toThrow(/initialize/);
    w.capture({ apply: true, initialize: true, referenceTime: new Date("2026-09-30T22:00:00Z") });
    const events = readEvents(w.root);
    expect(events[0].historical).toBe(true); expect(events[0].occurred_at).toBe("2026-09-30T22:00:00.000Z");
    const report = monthlyReport(events, { month: "2026-10", cutoff: "2026-12-01T00:00:00Z", completeSince: events[0].occurred_at });
    expect(report.stats.active_drafts).toBe(1); expect(report.stats.drafts_started).toBe(0); expect(report.complete).toBe(true);
    expect(w.capture({ apply: true }).events).toBe(0);
  });
  it("retains the accepted predecessor across separate pending and processed CMS commits", () => {
    const w = workspace(); w.capture({ apply: true, initialize: true });
    w.write({ update_pending: true, update_intent: "major_update" }, "Changed words with extra detail."); w.commit("2026-10-05T10:00:00Z");
    expect(w.capture({ apply: true }).events).toBe(0);
    w.write({ version: "1.1.0", release_notes: ["Expanded argument."] }, "Changed words with extra detail."); w.commit("2026-10-06T10:00:00Z");
    const result = w.capture({ apply: true, referenceTime: new Date("2026-10-07T12:00:00Z") });
    expect(result.by_kind).toEqual({ essay_updated: 1 });
    const revision = readEvents(w.root).find((event) => event.event_kind === "essay_updated");
    expect(revision.revision.before).toBe(3); expect(revision.revision.after).toBe(5);
    expect(revision.occurred_at).toBe("2026-10-06T10:00:00.000Z"); expect(revision.recorded_at).toBe("2026-10-07T12:00:00.000Z");
    expect(fs.readFileSync(path.join(w.root, "site/essays/snapshots/essay/v1.0.0.md"), "utf8")).toContain("Original three words.");
  });
  it("does not advance the checkpoint past an unclassified direct revision", () => {
    const w = workspace(); w.capture({ apply: true, initialize: true });
    const checkpoint = fs.readFileSync(path.join(w.root, "data/activity/checkpoint.json"), "utf8");
    w.write({}, "Unclassified replacement."); w.commit("2026-10-05T10:00:00Z");
    expect(w.capture().gaps).toHaveLength(1);
    expect(() => w.capture({ apply: true })).toThrow(/gaps/);
    expect(fs.readFileSync(path.join(w.root, "data/activity/checkpoint.json"), "utf8")).toBe(checkpoint);
  });
  it("recognizes draft-to-published movement as a first publication", () => {
    const w = workspace({ status: "draft" }); w.capture({ apply: true, initialize: true });
    w.write({ status: "published", published_at: "2026-10-10" }, "Published prose.", "site/essays/published/essay.md");
    fs.unlinkSync(path.join(w.root, w.file)); w.commit("2026-10-10T12:00:00Z");
    expect(w.capture({ apply: true }).by_kind).toEqual({ essay_published: 1 });
    expect(readEvents(w.root).filter((event) => event.event_kind === "draft_started")).toHaveLength(0);
  });
  it("does not mistake the current PR body for its predecessor or credit later content", () => {
    const w = workspace();
    const merge = w.git(["rev-parse", "HEAD"]);
    expect(() => assertMergeContent(merge, [w.file], w.root)).not.toThrow();
    w.write({}, "A new merged body."); w.commit("2026-10-10T12:00:00Z");
    expect(previousPublished(w.root, path.join(w.root, w.file), "1.0.0").content.trim()).toBe("Original three words.");
    expect(() => assertMergeContent(merge, [w.file], w.root)).toThrow(/changed after/);
  });
});
