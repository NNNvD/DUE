const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { readEvents, hash } = require("./lib/activity");
const { monthlyReport } = require("./lib/activity/report");

function privateDestination(directory, root = process.cwd()) {
  if (!directory || !path.isAbsolute(directory) || !fs.statSync(directory).isDirectory()) throw new Error("An existing absolute private output directory is required");
  const real = fs.realpathSync(directory);
  const checkout = fs.realpathSync(root);
  if (real === checkout || real.startsWith(checkout + path.sep)) throw new Error("Report destination must be outside the repository/build");
  if (/(^|[\\/])(google drive[^\\/]*|onedrive[^\\/]*|dropbox)([\\/]|$)/i.test(real)) throw new Error("Report destination must not be a public or cloud-sync folder");
  return real;
}
function writeReport(report, directory, root) {
  const dest = privateDestination(directory, root);
  const name = `due-${report.month}-${hash(report.body).slice(0, 16)}.md`;
  const file = path.join(dest, name);
  if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) throw new Error("Report edition must not be a symlink");
  if (fs.existsSync(file)) {
    if (fs.readFileSync(file, "utf8") !== report.body) throw new Error("Report edition collision");
  } else fs.writeFileSync(file, report.body, { flag: "wx", mode: 0o600 });
  return file;
}
function defaultDirectory() {
  if (process.env.DUE_REPORTS_DIR) return process.env.DUE_REPORTS_DIR;
  return process.platform === "win32" ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData/Local"), "DUE/reports") : path.join(os.homedir(), ".local/share/DUE/reports");
}
function run(argv = process.argv.slice(2), { root = process.cwd() } = {}) {
  const args = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    if (!["--month", "--output", "--cutoff"].includes(argv[index]) || !argv[index + 1] || argv[index + 1].startsWith("--") || args.has(argv[index])) throw new Error("Usage: --month YYYY-MM [--output <approved-private-directory>] [--cutoff ISO]");
    args.set(argv[index], argv[index + 1]);
  }
  if (!args.has("--month")) throw new Error("Month is required: --month YYYY-MM");
  const checkpointPath = path.join(root, "data/activity/checkpoint.json");
  const checkpoint = fs.existsSync(checkpointPath) ? JSON.parse(fs.readFileSync(checkpointPath, "utf8")) : null;
  const limitations = (checkpoint?.legacy_snapshot_conflicts || []).map((entry) => `Unresolved legacy version conflict: ${entry.essay_path}. Both source texts are preserved; no revision was inferred.`);
  const cutoff = args.get("--cutoff") || new Date().toISOString();
  if (Date.parse(cutoff) > Date.now()) throw new Error("Capture cutoff cannot be in the future");
  let sourceCommit = null;
  if (checkpoint) {
    try {
      const preview = require("./reconcileActivity").reconcile({ root });
      sourceCommit = preview.target;
      if (preview.events || preview.gaps.length) limitations.push("Current committed source has uncaptured changes or unresolved gaps. Reconcile before treating totals as complete.");
    } catch { limitations.push("Current committed source could not be reconciled. Capture completeness is not verified."); }
  }
  const report = monthlyReport(readEvents(root), { month: args.get("--month"), cutoff, completeSince: checkpoint?.coverage_started_at || null, limitations, sourceCommit });
  console.log(JSON.stringify({ file: writeReport(report, args.get("--output") || defaultDirectory(), root), complete: report.complete, source_commit: sourceCommit }));
  return report;
}
if (require.main === module) run();
module.exports = { privateDestination, writeReport, defaultDirectory, run };
