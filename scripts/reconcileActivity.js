const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const matter = require("gray-matter");
const { readEvents, makeEvent, stateOf, hash } = require("./lib/activity");
const { applyTransition } = require("./lib/transition");
const { snapshotChange } = require("./lib/snapshot");

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
}
function tree(root, ref) {
  const files = git(root, ["ls-tree", "-r", "--name-only", ref, "--", "site/essays/drafts", "site/essays/published"])
    .trim().split("\n").filter((file) => file.endsWith(".md") && !path.basename(file).startsWith("_"));
  return new Map(files.map((file) => [file, matter(git(root, ["show", `${ref}:${file}`]))]));
}
function identity(file, doc) {
  return doc.data.essay_id || path.basename(file, ".md");
}
function versionIntent(previous, next) {
  const parse = (raw) => /^\d+\.\d+\.\d+$/.test(String(raw)) ? String(raw).split(".").map(Number) : null;
  const before = parse(previous);
  const after = parse(next);
  if (!before || !after) return null;
  if (after[0] === before[0] + 1 && after[1] === 0 && after[2] === 0) return "new_version";
  if (after[0] === before[0] && after[1] === before[1] + 1 && after[2] === 0) return "major_update";
  if (after[0] === before[0] && after[1] === before[1] && after[2] === before[2] + 1) return "minor_update";
  return null;
}
function reconcile({ root = process.cwd(), apply = false, initialize = false, target = "HEAD", referenceTime = new Date() } = {}) {
  const head = git(root, ["rev-parse", "--verify", `${target}^{commit}`]).trim();
  const checkpointFile = path.join(root, "data/activity/checkpoint.json");
  const priorRaw = fs.existsSync(checkpointFile) ? fs.readFileSync(checkpointFile, "utf8") : null;
  const checkpoint = priorRaw ? JSON.parse(priorRaw) : null;
  const treeDigest = hash(git(root, ["ls-tree", "-r", head, "--", "site/essays/drafts", "site/essays/published"]));
  if (apply && !checkpoint && !initialize) throw new Error("Preview and explicitly initialize prospective coverage before enabling the observer");
  if (checkpoint) git(root, ["merge-base", "--is-ancestor", checkpoint.commit, head]);
  const commits = checkpoint ? git(root, ["rev-list", "--first-parent", "--reverse", `${checkpoint.commit}..${head}`]).trim().split(/\s+/).filter(Boolean) : [head];
  const accepted = new Map();
  if (checkpoint?.accepted) {
    for (const [key, entry] of Object.entries(checkpoint.accepted)) {
      accepted.set(key, { ...entry, doc: matter(git(root, ["show", `${entry.commit}:${entry.file}`])) });
    }
  } else if (checkpoint) {
    for (const [file, doc] of tree(root, checkpoint.commit)) accepted.set(identity(file, doc), { file, doc, commit: checkpoint.commit });
  }
  const existing = readEvents(root);
  const legacyFile = path.join(root, "data/activity/legacy-conflicts.json");
  const legacy = fs.existsSync(legacyFile) ? JSON.parse(fs.readFileSync(legacyFile, "utf8")) : [];
  if (!Array.isArray(legacy)) throw new Error("Invalid legacy conflict register");
  const legacyConflicts = [...(checkpoint?.legacy_snapshot_conflicts || [])];
  const events = [];
  const snapshots = new Map();
  const gaps = [];
  const coverageStarted = checkpoint?.coverage_started_at || referenceTime.toISOString();
  for (const commit of commits) {
    const after = tree(root, commit);
    const commitTime = new Date(git(root, ["show", "-s", "--format=%cI", commit]).trim()).toISOString();
    const seen = new Set();
    for (const [file, doc] of after) {
      const key = identity(file, doc);
      if (seen.has(key)) { gaps.push({ file, commit, reason: "Duplicate essay identity" }); continue; }
      seen.add(key);
      if (!["draft", "proposed", "published"].includes(doc.data.status)) continue;
      if (doc.data.status === "published" && doc.data.update_pending) {
        if (!accepted.has(key)) gaps.push({ file, commit, reason: "Pending revision has no accepted predecessor" });
        continue;
      }
      const previous = accepted.get(key)?.doc || null;
      const slug = path.basename(file, ".md");
      const state = stateOf(doc, slug);
      const previousState = previous && stateOf(previous, path.basename(accepted.get(key).file, ".md"));
      if (previousState && JSON.stringify(previousState) === JSON.stringify(state)) continue;
      let kind = !checkpoint ? "coverage_baseline" : !previous ? (state.status === "published" ? "essay_published" : "draft_started") : "essay_state_changed";
      let type = null;
      let summary = "";
      if (previous && previous.data.status !== "published" && state.status === "published") kind = "essay_published";
      if (previous?.data.status === "published" && state.status === "published" && (previousState.body_hash !== state.body_hash || previousState.version !== state.version)) {
        type = versionIntent(previous.data.version, doc.data.version);
        summary = doc.data.release_notes?.[0] || "";
        if (!type || !summary.trim()) { gaps.push({ file, commit, reason: "Published revision has no valid version increment/summary" }); continue; }
        kind = "essay_updated";
      }
      const known = [...existing, ...events].some((event) => event.state.slug === slug && event.event_kind === kind && JSON.stringify(event.state) === JSON.stringify(state));
      if (!known) events.push(makeEvent({ kind, before: previous, after: doc, slug, now: referenceTime,
        source: commit, requestId: commit, type, summary, historical: !checkpoint,
        // Baselines observe current state, never invent historical start times.
        occurredAt: checkpoint ? commitTime : coverageStarted,
      }));
      if (kind === "essay_published" || kind === "essay_updated" || (kind === "coverage_baseline" && state.status === "published")) {
        const versions = kind === "essay_updated" ? [previous, doc] : [doc];
        for (const version of versions) {
          const change = snapshotChange(file, version.data, version.content);
          const fullPath = path.join(root, change.path);
          if (fs.existsSync(fullPath)) {
            const stored = matter.read(fullPath);
            const canonicalHash = stateOf(version, slug).body_hash, snapshotHash = stateOf(stored, slug).body_hash;
            if (snapshotHash !== canonicalHash) {
              // A reviewed legacy mismatch may be recorded at initialization
              // only. It never authorizes overwriting a version or accepting a
              // future revision with a conflicting predecessor.
              const record = legacy.find((entry) => entry.source_commit === commit && entry.essay_path === file && entry.snapshot_path === change.path && entry.canonical_hash === canonicalHash && entry.snapshot_hash === snapshotHash && entry.status === "unresolved");
              if (kind !== "coverage_baseline" || !record) gaps.push({ file, commit, reason: "Snapshot body conflicts with accepted version" });
              else {
                const observationPath = `data/activity/baselines/${canonicalHash}.md`;
                snapshots.set(observationPath, { path: observationPath, content: git(root, ["show", `${commit}:${file}`]), immutable: true });
                legacyConflicts.push({ ...record, observation_path: observationPath });
              }
            }
          } else if (snapshots.has(change.path) && snapshots.get(change.path).content !== change.content) {
            gaps.push({ file, commit, reason: "Multiple bodies claim the same snapshot version" });
          } else snapshots.set(change.path, change);
        }
      }
      accepted.set(key, { file, doc, commit });
    }
    for (const [key, previous] of accepted) {
      if (!seen.has(key)) gaps.push({ file: previous.file, commit, reason: "Essay removed or renamed without stable identity: review required" });
    }
  }
  const result = { target: head, initialized: Boolean(checkpoint), coverage_started_at: coverageStarted, events: events.length,
    by_kind: Object.fromEntries([...new Set(events.map((event) => event.event_kind))].map((kind) => [kind, events.filter((event) => event.event_kind === kind).length])), gaps, legacy_snapshot_conflicts: legacyConflicts };
  if (apply) {
    if (gaps.length) throw new Error(`Activity gaps require review: ${JSON.stringify(gaps)}`);
    if (checkpoint?.tree_digest === treeDigest && !events.length) return result;
    const changes = [...snapshots.values(), ...events.map((event) => ({ path: `data/activity/events/${event.event_id}.json`, content: JSON.stringify(event, null, 2) + "\n", immutable: true }))];
    const acceptedSources = Object.fromEntries([...accepted].map(([key, entry]) => [key, { file: entry.file, commit: entry.commit }]));
    changes.push({ path: "data/activity/checkpoint.json", expected: priorRaw, content: JSON.stringify({ commit: head, tree_digest: treeDigest, coverage_started_at: coverageStarted, accepted: acceptedSources, legacy_snapshot_conflicts: legacyConflicts, schema_version: 1 }, null, 2) + "\n" });
    applyTransition(root, changes);
  }
  return result;
}
if (require.main === module) console.log(JSON.stringify(reconcile({ apply: process.argv.includes("--apply"), initialize: process.argv.includes("--initialize") }), null, 2));
module.exports = { tree, versionIntent, reconcile };
