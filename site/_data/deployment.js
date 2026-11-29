const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const fg = require("fast-glob");
const matter = require("gray-matter");
const { hash } = require("../../scripts/lib/activity");
const { isEssayHidden } = require("../../scripts/lib/essayVisibility");

module.exports = () => {
  let sourceCommit = null;
  let dirty = true;
  try {
    sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    dirty = Boolean(execFileSync("git", ["status", "--porcelain", "--untracked-files=normal"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim());
  } catch { /* A disposable export has no Git metadata; do not invent a commit. */ }
  const essays = fg.sync("site/essays/published/*.md").flatMap((file) => {
    const doc = matter(fs.readFileSync(file, "utf8"));
    if (isEssayHidden(doc.data) || doc.data.status !== "published") return [];
    const slug = file.split("/").pop().replace(/\.md$/, "");
    return [{ slug, version: String(doc.data.version), body_hash: hash(doc.content.replace(/\r\n/g, "\n")), url: `/DUE/essays/published/${slug}/` }];
  });
  return { schema_version: 1, source_commit: sourceCommit, dirty, built_at: new Date().toISOString(), essays };
};
