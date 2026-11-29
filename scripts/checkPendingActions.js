const fg = require("fast-glob");
const matter = require("gray-matter");
function pendingActions() {
  return fg.sync(["site/essays/drafts/*.md", "site/essays/published/*.md"]).filter((file) => {
    const data = matter.read(file).data;
    return [data.update_pending, data.publish_now].some((value) => value === true || String(value).toLowerCase() === "true");
  });
}
if (require.main === module) {
  const pending = pendingActions();
  if (pending.length) { console.error(`Pending CMS transitions must finish before deployment:\n${pending.join("\n")}`); process.exitCode = 1; }
  else console.log("No pending CMS transitions.");
}
module.exports = { pendingActions };
