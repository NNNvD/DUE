const { effectiveEvents } = require("./index");
const { isEssayHidden } = require("../essayVisibility");
function revisionsFor(events, slug) {
  return effectiveEvents(events).filter((e) => e.event_kind === "essay_updated" && e.state.slug === slug && !isEssayHidden(e.state)).map((e) => ({
    id: e.event_id, occurred_at: e.occurred_at, precision: e.precision, type: e.revision.type,
    summary: e.revision.summary, version: e.revision.version, previous_version: e.revision.previous_version,
    before: e.revision.before, after: e.revision.after, delta: e.revision.delta,
  })).sort((a, b) => (b.occurred_at || "").localeCompare(a.occurred_at || ""));
}
module.exports = { revisionsFor };
