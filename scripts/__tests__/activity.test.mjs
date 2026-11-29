import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import matter from "gray-matter";
const require = createRequire(import.meta.url);
const { makeEvent, readEvents, assertEvent, effectiveEvents } = require("../lib/activity");
const { applyTransition, recoverTransition } = require("../lib/transition");
const { monthlyReport, monthWindow } = require("../lib/activity/report");
const { writeReport, privateDestination } = require("../generateMonthlyReport");
const { acceptRevision } = require("../lib/editorialTransition");
import { matchingRevisions } from "../../site/assets/revision-utils.mjs";

const roots = [];
const temp = () => { const root = fs.mkdtempSync(path.join(os.tmpdir(), "due-activity-")); roots.push(root); return root; };
afterEach(() => { for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });
const doc = (version = "1.0.0", content = "One two three.", extra = {}) => ({ data: { title: "Test essay", author: "alice", status: "published", version, started_at: "2026-09-01", deadline_at: "2026-10-01", published_at: "2026-10-01", initial_status: "unfinished", ...extra }, content });
const event = (options = {}) => makeEvent({ kind: "essay_updated", before: doc(), after: doc("1.1.0", "One two three four."), slug: "test-essay", now: new Date("2026-10-15T12:00:00Z"), type: "major_update", summary: "Expanded argument.", ...options });

describe("editorial integrity", () => {
  it("rejects private extra fields, invalid deltas and unclassified revisions", () => {
    expect(() => assertEvent({ ...event(), email: "private-sentinel" })).toThrow();
    const wrong = event(); wrong.revision.delta = 100;
    expect(() => assertEvent(wrong)).toThrow(/delta/);
    expect(() => event({ summary: "" })).toThrow(/summary/);
  });
  it("replays one event, preserves immutable files and rejects stale writes before mutation", () => {
    const root = temp(); const e = event();
    applyTransition(root, [{ path: "essay.md", content: "original", expected: null }], e);
    applyTransition(root, [], event({ now: new Date("2026-10-16T00:00:00Z") }));
    expect(readEvents(root)).toHaveLength(1);
    expect(readEvents(root)[0].recorded_at).toBe(e.recorded_at);
    expect(() => applyTransition(root, [{ path: "essay.md", content: "lost", expected: "stale" }])).toThrow(/Stale/);
    expect(fs.readFileSync(path.join(root, "essay.md"), "utf8")).toBe("original");
    expect(() => applyTransition(root, [{ path: "essay.md", content: "overwrite", immutable: true }])).toThrow(/collision/);
    expect(() => applyTransition(root, [{ path: "../escape", content: "bad" }])).toThrow(/escapes/);
  });
  it("recovers a journal after a confirmed stopped producer", () => {
    const root = temp(); fs.mkdirSync(path.join(root, ".activity-transactions"));
    fs.writeFileSync(path.join(root, ".activity-transactions/pending.json"), JSON.stringify([{ path: "essay.md", content: "accepted", previous: null }]));
    expect(recoverTransition(root)).toBe(true);
    expect(recoverTransition(root)).toBe(false);
    expect(fs.readFileSync(path.join(root, "essay.md"), "utf8")).toBe("accepted");
  });
  it("captures both versions before accepting a revision and does not overwrite a collision", () => {
    const root = temp(); const file = path.join(root, "site/essays/published/test-essay.md");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const original = doc(); const next = doc("1.1.0", "New expanded text.");
    const raw = matter.stringify(next.content, original.data); fs.writeFileSync(file, raw);
    acceptRevision(file, raw, next.data, next.content, { root, before: original, type: "major_update", summary: "Expanded." });
    expect(fs.readFileSync(path.join(root, "site/essays/snapshots/test-essay/v1.0.0.md"), "utf8")).toContain(original.content);
    expect(readEvents(root)[0].revision.before).toBe(3);
    const accepted = fs.readFileSync(file, "utf8");
    expect(() => acceptRevision(file, accepted, next.data, "Conflicting content", { root, before: original, type: "major_update", summary: "Changed." })).toThrow(/collision/);
    expect(fs.readFileSync(file, "utf8")).toBe(accepted);
  });
});
describe("monthly report and revision periods", () => {
  it("does not claim complete coverage while a known capture limitation is unresolved", () => {
    const report = monthlyReport([event()], { month: "2026-10", cutoff: "2026-12-01T00:00:00Z", completeSince: "2026-01-01T00:00:00Z", limitations: ["Unresolved legacy version conflict"] });
    expect(report.complete).toBe(false);
    expect(report.body).toContain("Unresolved legacy version conflict");
  });
  it("converts DST month boundaries independently", () => {
    expect(monthWindow("2026-03")).toEqual({ start: "2026-02-28T23:00:00.000Z", end: "2026-03-31T22:00:00.000Z", timezone: "Europe/Amsterdam" });
    expect(monthWindow("2026-10").end).toBe("2026-10-31T23:00:00.000Z");
  });
  it("counts distinct essays separately from updates and uses accepted time at a local month boundary", () => {
    const events = [event(), event({ after: doc("1.2.0", "More words again."), now: new Date("2026-10-31T23:30:00Z") }), event({ after: doc("1.3.0", "A third revision."), now: new Date("2026-10-20T12:00:00Z") })];
    const report = monthlyReport(events, { month: "2026-10", cutoff: "2026-12-01T00:00:00Z", completeSince: "2026-01-01T00:00:00Z" });
    expect(report.stats.essays_updated).toBe(1); expect(report.stats.revisions).toBe(2); expect(report.complete).toBe(true);
    expect(monthlyReport(events, { month: "2026-10", cutoff: "2026-12-01T00:00:00Z" }).body).toContain("Incomplete");
  });
  it("reconstructs drafts at month-end without reading current files and writes private editions only", () => {
    const started = event({ kind: "draft_started", before: null, after: doc("0.1.0", "", { status: "draft", deadline_at: "2026-11-04" }), now: new Date("2026-10-20T00:00:00Z"), type: null, summary: "" });
    const published = event({ kind: "essay_published", before: null, after: doc(), now: new Date("2026-11-04T00:00:00Z"), type: null, summary: "" });
    const report = monthlyReport([started, published], { month: "2026-10", cutoff: "2026-12-01T00:00:00Z" });
    expect(report.stats.active_drafts).toBe(1); expect(report.stats.essays_published).toBe(0);
    expect(report.body).toContain("2026-11-04");
    const root = temp(); const destination = temp();
    expect(() => writeReport(report, root, root)).toThrow(/outside/);
    const file = writeReport(report, destination, root);
    expect(writeReport(report, destination, root)).toBe(file);
    expect(fs.readFileSync(file, "utf8")).toBe(report.body);
  });
  it("applies traceable corrections without counting another revision", () => {
    const original = event(); const correction = event({ kind: "event_corrected", corrects: original.event_id, now: new Date("2026-11-02T00:00:00Z") });
    correction.revision.delta = 1;
    const corrected = effectiveEvents([original, correction]);
    expect(corrected).toHaveLength(1); expect(corrected[0].event_kind).toBe("essay_updated");
    expect(original.occurred_at).toBe("2026-10-15T12:00:00.000Z");
  });
  it("filters historical matching events before selecting an essay's latest revision", () => {
    const entry = { revisions: [ { occurred_at: "2026-11-02T10:00:00Z", precision: "instant", type: "minor_update" }, { occurred_at: "2026-10-15T10:00:00Z", precision: "instant", type: "major_update" } ] };
    expect(matchingRevisions(entry, { type: "major_update", from: "2026-10-01", to: "2026-10-31", now: Date.parse("2026-12-01") })).toHaveLength(1);
  });
  it("does not present an open month's draft count as known month-end state", () => {
    const report = monthlyReport([event()], { month: "2026-10", cutoff: "2026-10-20T00:00:00Z", completeSince: "2026-01-01T00:00:00Z" });
    expect(report.complete).toBe(false); expect(report.stats.active_drafts).toBeNull();
    expect(report.body).toContain("month not closed");
  });
  it("rejects private-report paths through a repository junction or a cloud-sync folder", () => {
    const root = temp(); const external = temp();
    const link = path.join(external, "shortcut");
    fs.symlinkSync(root, link, process.platform === "win32" ? "junction" : "dir");
    expect(() => privateDestination(link, root)).toThrow(/outside/);
    const cloud = path.join(external, "Google Drive", "reports"); fs.mkdirSync(cloud, { recursive: true });
    expect(() => privateDestination(cloud, root)).toThrow(/cloud-sync/);
  });
});
