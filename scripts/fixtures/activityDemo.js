const { makeEvent } = require("../lib/activity");

function syntheticEvents() {
  const alice = { essay_id: "synthetic-alice-essay", author_id: "synthetic-alice", title: "A synthetic essay", author: "Synthetic Alice", started_at: "2026-10-01", deadline_at: "2026-10-31", initial_status: "unfinished" };
  const draft = { data: { ...alice, status: "draft", version: "0.1.0" }, content: "First draft." };
  const first = { data: { ...alice, status: "published", version: "0.1.0", published_at: "2026-10-10" }, content: "An example argument." };
  const major = { data: { ...first.data, version: "0.2.0" }, content: "An example argument with a new objection." };
  const minor = { data: { ...first.data, version: "0.2.1" }, content: "An example argument with a clearer objection." };
  const create = (kind, after, date, extra = {}) => makeEvent({ kind, after, slug: "synthetic-essay", now: new Date(date), source: "synthetic-fixture", ...extra });
  return [
    create("draft_started", draft, "2026-10-01T09:00:00Z"),
    create("essay_published", first, "2026-10-10T10:00:00Z"),
    create("essay_updated", major, "2026-10-15T10:00:00Z", { before: first, type: "major_update", summary: "Expanded the argument with an objection." }),
    create("essay_updated", minor, "2026-11-02T10:00:00Z", { before: major, type: "minor_update", summary: "Clarified the objection." }),
    create("draft_started", { data: { ...alice, essay_id: "synthetic-bob-draft", author_id: "synthetic-bob", author: "Synthetic Bob", title: "A synthetic November draft", started_at: "2026-10-20", deadline_at: "2026-11-04", status: "draft", version: "0.1.0" }, content: "" }, "2026-10-20T10:00:00Z"),
  ];
}
module.exports = { syntheticEvents };
