const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const matter = require("gray-matter");
const { makeEvent } = require("./activity");
const { applyTransition } = require("./transition");
const { snapshotChange } = require("./snapshot");

function contentRoot(fp) {
  const absolute = path.resolve(fp).replace(/\\/g, "/");
  const index = absolute.indexOf("/site/essays/");
  return index < 0 ? null : absolute.slice(0, index);
}

function previousPublished(root, fp, version) {
  const relative = path.relative(root, path.resolve(fp)).replace(/\\/g, "/");
  const slug = path.basename(fp, ".md");
  const snapshot = path.join(root, `site/essays/snapshots/${slug}/v${version}.md`);
  if (fs.existsSync(snapshot)) return matter.read(snapshot);
  try {
    const current = fs.readFileSync(fp, "utf8").replace(/\r\n/g, "\n");
    const commits = execFileSync("git", ["log", "--format=%H", "-30", "--", relative], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split(/\s+/);
    for (const commit of commits) {
      const raw = execFileSync("git", ["show", `${commit}:${relative}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      // A merged PR can contain the replacement body under the old version.
      // The current blob is not evidence of its own predecessor.
      if (raw.replace(/\r\n/g, "\n") === current) continue;
      const doc = matter(raw);
      if (String(doc.data.version) === String(version) && !doc.data.update_pending) return doc;
    }
  } catch { /* A new synthetic workspace or legacy gap has no Git predecessor. */ }
  return null;
}

function acceptRevision(fp, raw, updated, content, { now = new Date(), type, summary, before, root = contentRoot(fp) } = {}) {
  if (!root) throw new Error("Activity transition needs a site/essays root");
  const checkpointPath = path.join(root, "data/activity/checkpoint.json");
  const checkpoint = fs.existsSync(checkpointPath) ? JSON.parse(fs.readFileSync(checkpointPath, "utf8")) : null;
  const relative = path.relative(root, path.resolve(fp)).replace(/\\/g, "/");
  if (checkpoint?.legacy_snapshot_conflicts?.some((entry) => entry.essay_path === relative && entry.status === "unresolved")) throw new Error("Legacy version conflict requires review before revising this essay");
  const original = matter(raw);
  before = before === undefined ? previousPublished(root, fp, original.data.version) : before;
  const slug = path.basename(fp, ".md");
  const after = { data: { ...updated, last_modified_at: now.toISOString().slice(0, 10), updated_at: now.toISOString(), last_update_type: type }, content };
  const event = makeEvent({ kind: "essay_updated", before, after, slug, now, type, summary, source: process.env.GITHUB_SHA || "local" });
  event.revision.previous_version = String(original.data.version || "") || null;
  const changes = [];
  if (before) {
    const previousPath = `site/essays/snapshots/${slug}/v${before.data.version}.md`;
    if (!fs.existsSync(path.join(root, previousPath))) changes.push(snapshotChange(fp, before.data, before.content));
  }
  changes.push(snapshotChange(fp, after.data, content));
  changes.push({ path: path.relative(root, path.resolve(fp)), expected: raw, content: matter.stringify(content, after.data) });
  applyTransition(root, changes, event);
  return { data: after.data, event, snapshotPath: path.normalize(snapshotChange(fp, after.data, content).path) };
}
module.exports = { contentRoot, previousPublished, acceptRevision };
