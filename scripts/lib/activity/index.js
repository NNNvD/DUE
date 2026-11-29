const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Ajv = require("ajv");
const { wordCount, WORD_COUNT_ALGORITHM } = require("../../checkWordRange");
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
const kinds = ["draft_started", "essay_published", "essay_updated", "essay_state_changed", "coverage_baseline", "event_corrected"];
const updateTypes = ["minor_update", "major_update", "new_version"];
const nullableString = { type: ["string", "null"] };
const stateKeys = ["slug", "title", "author", "status", "started_at", "deadline_at", "published_at", "initial_status", "visibility", "version", "body_hash"];
const schema = {
  type: "object", additionalProperties: false,
  required: ["schema_version", "event_id", "essay_id", "author_id", "event_kind", "occurred_at", "recorded_at", "precision", "historical", "source", "state", "revision"],
  properties: {
    schema_version: { const: 1 }, event_id: { type: "string", pattern: "^[a-f0-9]{64}$" },
    essay_id: { type: "string", pattern: "^[a-zA-Z0-9_-]{1,100}$" }, author_id: { type: "string", pattern: "^[a-zA-Z0-9_-]{1,100}$" },
    event_kind: { enum: kinds }, occurred_at: nullableString, recorded_at: { type: "string" },
    precision: { enum: ["instant", "date", "unknown"] }, historical: { type: "boolean" }, source: { type: "string", maxLength: 300 },
    state: { type: "object", additionalProperties: false, required: stateKeys, properties: Object.fromEntries(stateKeys.map((key) => [key, nullableString])) },
    revision: {
      type: "object", additionalProperties: false,
      required: ["type", "summary", "previous_version", "version", "before", "after", "delta", "algorithm", "before_hash", "after_hash"],
      properties: {
        type: { enum: [...updateTypes, null] }, summary: { type: "string", maxLength: 2000 },
        previous_version: nullableString, version: nullableString,
        before: { type: ["integer", "null"], minimum: 0 }, after: { type: ["integer", "null"], minimum: 0 }, delta: { type: ["integer", "null"] },
        algorithm: { type: "string" }, before_hash: nullableString, after_hash: nullableString,
      },
    }, corrects: { type: "string", pattern: "^[a-f0-9]{64}$" },
    request_id: { type: "string", pattern: "^[a-f0-9]{64}$" },
    request_hash: { type: "string", pattern: "^[a-f0-9]{64}$" },
  },
};
const validate = new Ajv({ allErrors: true }).compile(schema);
const dateString = (value) => value instanceof Date ? value.toISOString().slice(0, 10) : value ? String(value) : null;
function stateOf(doc, slug) {
  const d = doc.data;
  return {
    slug, title: String(d.title || slug), author: String(d.author || ""), status: String(d.status || "draft"),
    started_at: dateString(d.started_at), deadline_at: dateString(d.deadline_at), published_at: dateString(d.published_at),
    initial_status: d.initial_status || null, visibility: d.visibility || (d.listed === false ? "hidden" : "public"),
    version: d.version ? String(d.version) : null, body_hash: hash(doc.content.replace(/\r\n/g, "\n")),
  };
}
function assertEvent(event) {
  if (!validate(event)) throw new Error(`Invalid activity event: ${JSON.stringify(validate.errors)}`);
  if (!Number.isFinite(Date.parse(event.recorded_at))) throw new Error("Invalid recorded_at");
  if (event.precision === "instant" && (!/^\d{4}-\d\d-\d\dT.*Z$/.test(event.occurred_at || "") || !Number.isFinite(Date.parse(event.occurred_at)))) throw new Error("Invalid occurred_at instant");
  if (event.precision === "date" && !/^\d{4}-\d\d-\d\d$/.test(event.occurred_at || "")) throw new Error("Invalid occurred_at date");
  if (event.precision === "unknown" && event.occurred_at !== null) throw new Error("Unknown occurrence must be null");
  if (event.event_kind === "essay_updated" && (!updateTypes.includes(event.revision.type) || !event.revision.summary.trim())) throw new Error("Revision needs type and summary");
  if (event.event_kind === "event_corrected" && !event.corrects) throw new Error("Correction needs target");
  if (event.revision.before !== null && event.revision.after !== null && event.revision.delta !== event.revision.after - event.revision.before) throw new Error("Incorrect word delta");
  return event;
}
function makeEvent({ kind, before = null, after, slug, now = new Date(), source = "local", requestId = "", type = null, summary = "", historical = false, precision = "instant", occurredAt, corrects }) {
  const state = stateOf(after, slug);
  const previous = before ? stateOf(before, slug) : null;
  const beforeCount = before ? wordCount(before.content) : null;
  const afterCount = wordCount(after.content);
  return assertEvent({
    schema_version: 1,
    event_id: hash(JSON.stringify([after.data.essay_id || before?.data.essay_id || slug, kind, previous, state, requestId, type, summary, corrects || null])),
    essay_id: after.data.essay_id || before?.data.essay_id || `essay_${hash(slug).slice(0, 24)}`,
    author_id: after.data.author_id || `author_${hash(state.author.trim().toLowerCase()).slice(0, 24)}`,
    event_kind: kind, occurred_at: occurredAt === undefined ? (precision === "instant" ? now.toISOString() : null) : occurredAt,
    recorded_at: now.toISOString(), precision, historical, source, state,
    revision: {
      type, summary, previous_version: previous?.version || null, version: state.version,
      before: beforeCount, after: afterCount, delta: beforeCount === null ? null : afterCount - beforeCount,
      algorithm: WORD_COUNT_ALGORITHM, before_hash: previous?.body_hash || null, after_hash: state.body_hash,
    },
    ...(corrects ? { corrects } : {}),
  });
}
function readEvents(root = process.cwd()) {
  const dir = path.join(root, "data/activity/events");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((file) => file.endsWith(".json")).map((file) => {
    const event = assertEvent(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));
    if (file !== `${event.event_id}.json`) throw new Error("Activity filename/ID mismatch");
    return event;
  });
}
function effectiveEvents(events) {
  const map = new Map();
  for (const event of events) {
    assertEvent(event);
    if (map.has(event.event_id) && JSON.stringify(map.get(event.event_id)) !== JSON.stringify(event)) throw new Error("Conflicting activity ID");
    map.set(event.event_id, event);
  }
  const corrections = [...map.values()].filter((e) => e.event_kind === "event_corrected").sort((a, b) => a.recorded_at.localeCompare(b.recorded_at) || a.event_id.localeCompare(b.event_id));
  for (const e of corrections) {
    const target = map.get(e.corrects);
    if (!target || target.essay_id !== e.essay_id || target.event_kind === "event_corrected") throw new Error("Invalid correction target");
    map.set(e.corrects, { ...target, occurred_at: e.occurred_at, precision: e.precision, state: e.state, revision: e.revision });
  }
  const kindOrder = { coverage_baseline: 0, draft_started: 1, essay_published: 2, essay_updated: 3, essay_state_changed: 4 };
  return [...map.values()].filter((e) => e.event_kind !== "event_corrected").sort((a, b) =>
    (Date.parse(a.occurred_at) || 0) - (Date.parse(b.occurred_at) || 0) ||
    (Date.parse(a.recorded_at) || 0) - (Date.parse(b.recorded_at) || 0) ||
    (kindOrder[a.event_kind] - kindOrder[b.event_kind]) || a.event_id.localeCompare(b.event_id));
}
module.exports = { hash, schema, updateTypes, stateOf, makeEvent, assertEvent, readEvents, effectiveEvents };
