const fs = require("fs-extra");
const path = require("path");
const matter = require("gray-matter");
const { normalizeVersion } = require("./version");

function slugOf(fp) {
  return path.basename(fp, path.extname(fp));
}

function snapshotChange(fromFilePath, frontMatter, content) {
  const slug = slugOf(fromFilePath);
  const version = normalizeVersion(frontMatter.version, frontMatter.initial_status);
  const dir = path.join("site/essays/snapshots", slug);
  const dest = path.join(dir, `v${version}.md`);

  const data = {
    ...frontMatter,
    layout: "snapshot.njk",
    origin_slug: slug,
    permalink: `/essays/published/${slug}/v${version}/`,
  };
  const out = matter.stringify(content, data);
  return { path: dest.replace(/\\/g, "/"), content: out, immutable: true };
}

function writeSnapshot(fromFilePath, frontMatter, content) {
  const change = snapshotChange(fromFilePath, frontMatter, content);
  fs.ensureDirSync(path.dirname(change.path));
  if (fs.existsSync(change.path)) {
    if (fs.readFileSync(change.path, "utf8") !== change.content) throw new Error(`Snapshot collision: ${change.path}`);
  } else {
    fs.writeFileSync(change.path, change.content, { encoding: "utf8", flag: "wx" });
  }
  return path.normalize(change.path);
}

module.exports = { writeSnapshot, snapshotChange };
