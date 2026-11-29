const fs = require("node:fs");
const path = require("node:path");
const { assertEvent } = require("./activity");
function within(root, relative) {
  if (path.isAbsolute(relative)) throw new Error("Expected relative transition path");
  const resolved = path.resolve(root, relative);
  if (!resolved.startsWith(path.resolve(root) + path.sep)) throw new Error("Transition path escapes root");
  if (fs.existsSync(resolved) && fs.lstatSync(resolved).isSymbolicLink()) throw new Error("Transition target is a symlink");
  let parent = path.dirname(resolved);
  while (!fs.existsSync(parent)) parent = path.dirname(parent);
  const real = fs.realpathSync(parent);
  const actualRoot = fs.realpathSync(root);
  if (real !== actualRoot && !real.startsWith(actualRoot + path.sep)) throw new Error("Transition path traverses a symlink");
  return resolved;
}
function put(root, relative, content) {
  const target = within(root, relative);
  if (content === null) { if (fs.existsSync(target)) fs.unlinkSync(target); return; }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temporary = `${target}.transition-tmp`;
  fs.writeFileSync(temporary, content, "utf8");
  fs.renameSync(temporary, target);
}
// Recoverable local change set. Git producers commit all its paths together;
// the authoring adapter stages the set in a Git tree and conditionally updates a ref.
function applyTransition(root, changes, event = null) {
  if (event) {
    assertEvent(event);
    changes = [...changes, { path: `data/activity/events/${event.event_id}.json`, content: JSON.stringify(event, null, 2) + "\n", immutable: true }];
  }
  if (new Set(changes.map((change) => path.resolve(root, change.path))).size !== changes.length) throw new Error("Duplicate transition path");
  const dir = path.dirname(within(root, ".activity-transactions/pending.json"));
  fs.mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, "lock");
  const fd = fs.openSync(lock, "wx");
  const journal = path.join(dir, "pending.json");
  try {
    if (fs.existsSync(journal)) throw new Error("Interrupted transition: run recovery first");
    const staged = changes.map((change) => {
      const target = within(root, change.path);
      const previous = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
      if (change.expected !== undefined && previous !== change.expected) throw new Error("Stale transition");
      if (change.immutable && previous !== null && previous !== change.content) {
        if (event && change.path.endsWith(`${event.event_id}.json`)) {
          const prior = JSON.parse(previous);
          if (JSON.stringify(prior.state) === JSON.stringify(event.state) && JSON.stringify(prior.revision) === JSON.stringify(event.revision)) return { ...change, content: previous, previous };
        }
        throw new Error(`Immutable transition collision: ${change.path}`);
      }
      return { ...change, previous };
    });
    fs.writeFileSync(journal, JSON.stringify(staged), { flag: "wx" });
    try {
      for (const change of staged) put(root, change.path, change.content);
      fs.unlinkSync(journal);
    } catch (error) {
      for (const change of staged) put(root, change.path, change.previous);
      fs.unlinkSync(journal);
      throw error;
    }
  } finally { fs.closeSync(fd); fs.unlinkSync(lock); }
  return event;
}
function recoverTransition(root) {
  const dir = path.join(root, ".activity-transactions");
  if (fs.existsSync(path.join(dir, "lock"))) throw new Error("Confirm the producer stopped before removing its lock");
  const journal = path.join(dir, "pending.json");
  if (!fs.existsSync(journal)) return false;
  const changes = JSON.parse(fs.readFileSync(journal, "utf8"));
  for (const change of changes) {
    const target = within(root, change.path);
    const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
    if (current !== change.content && current !== change.previous) throw new Error(`Recovery conflict: ${change.path}`);
  }
  for (const change of changes) put(root, change.path, change.content);
  fs.unlinkSync(journal);
  return true;
}
module.exports = { within, applyTransition, recoverTransition };
