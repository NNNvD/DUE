const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// Legacy lifecycle tests create fixtures in site/essays and run broad scans.
// Run the entire suite on a disposable copy so they cannot publish real drafts.
const root = path.resolve(__dirname, "..");
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "due-test-workspace-"));
try {
  for (const name of ["scripts", "site", "admin", "api", "data", ".github", "services", "tests", "workers"]) {
    if (fs.existsSync(path.join(root, name))) fs.cpSync(path.join(root, name), path.join(sandbox, name), { recursive: true });
  }
  for (const name of ["package.json", "vitest.config.mjs", "eleventy.config.js"]) fs.copyFileSync(path.join(root, name), path.join(sandbox, name));
  fs.symlinkSync(path.join(root, "node_modules"), path.join(sandbox, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  const result = spawnSync(process.execPath, [path.join(root, "node_modules/vitest/vitest.mjs"), ...process.argv.slice(2)], { cwd: sandbox, stdio: "inherit", env: { ...process.env, DUE_TEST_SANDBOX: "1" } });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  // sandbox is an absolute path created by mkdtemp, never a caller-supplied target.
  fs.rmSync(sandbox, { recursive: true, force: true });
}
