const dayjs = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
dayjs.extend(require("dayjs/plugin/timezone"));
const { effectiveEvents, hash } = require("./index");

function monthWindow(month, timezone = "Europe/Amsterdam") {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Month must be YYYY-MM");
  const [year, number] = month.split("-").map(Number);
  const next = `${number === 12 ? year + 1 : year}-${String(number === 12 ? 1 : number + 1).padStart(2, "0")}`;
  return { start: dayjs.tz(`${month}-01 00:00`, timezone).toISOString(), end: dayjs.tz(`${next}-01 00:00`, timezone).toISOString(), timezone };
}

function monthlyReport(events, { month, timezone = "Europe/Amsterdam", cutoff = new Date().toISOString(), completeSince = null, limitations = [], sourceCommit = null } = {}) {
  const window = monthWindow(month, timezone);
  if (!Number.isFinite(Date.parse(cutoff))) throw new Error("Invalid capture cutoff");
  cutoff = new Date(cutoff).toISOString();
  const captured = events.filter((e) => Date.parse(e.recorded_at) <= Date.parse(cutoff));
  const effective = effectiveEvents(captured);
  const uncertain = effective.filter((e) => e.precision !== "instant");
  const exact = effective.filter((e) => e.precision === "instant");
  const inMonth = exact.filter((e) => Date.parse(e.occurred_at) >= Date.parse(window.start) && Date.parse(e.occurred_at) < Date.parse(window.end) && !["coverage_baseline"].includes(e.event_kind));
  const unique = (kind) => new Set(inMonth.filter((e) => e.event_kind === kind).map((e) => e.essay_id)).size;
  const revisions = inMonth.filter((e) => e.event_kind === "essay_updated");
  const closed = Date.parse(cutoff) >= Date.parse(window.end);
  const stateCutoff = Math.min(Date.parse(cutoff), Date.parse(window.end) - 1);
  const states = new Map();
  for (const e of exact.filter((e) => Date.parse(e.occurred_at) <= stateCutoff)) states.set(e.essay_id, e);
  const drafts = [...states.values()].filter((e) => ["draft", "proposed"].includes(e.state.status));
  const upcomingEnd = dayjs(window.end).tz(timezone).add(7, "day").format("YYYY-MM-DD");
  const upcomingStart = dayjs(window.end).tz(timezone).format("YYYY-MM-DD");
  const coverage = Boolean(completeSince && Date.parse(completeSince) <= Date.parse(window.start) && Date.parse(cutoff) >= Date.parse(window.end) && uncertain.length === 0 && limitations.length === 0);
  const publications = inMonth.filter((e) => e.event_kind === "essay_published");
  const stats = {
    drafts_started: unique("draft_started"), essays_published: unique("essay_published"), essays_updated: unique("essay_updated"),
    revisions: revisions.length, complete: publications.filter((e) => e.state.initial_status === "complete").length,
    unfinished: publications.filter((e) => e.state.initial_status === "unfinished").length,
    by_type: Object.fromEntries(["minor_update", "major_update", "new_version"].map((type) => [type, revisions.filter((e) => e.revision.type === type).length])),
    active_drafts: closed ? drafts.length : null,
  };
  const inputDigest = hash(JSON.stringify(captured.slice().sort((a, b) => a.event_id.localeCompare(b.event_id))));
  const escape = (text) => String(text ?? "Unknown").replace(/[|\r\n]/g, " ").replace(/[<>]/g, "").replace(/[\[\]`*_\\]/g, (character) => `\\${character}`);
  const essayLink = (e) => `[${escape(e.state.title)}](https://nnnvd.github.io/DUE/essays/published/${encodeURIComponent(e.state.slug)}/)`;
  const labels = [
    `# DUE internal activity report: ${month}`, "", `Timezone: ${timezone}. Capture cutoff: ${cutoff}.`,
    `Coverage: ${coverage ? "Complete" : "Incomplete: totals are observed counts, not proof of absence"}.`,
    `Source commit checked: ${escape(sourceCommit || "not verified")}.`,
    ...(limitations.length ? ["", "## Capture limitations", "", ...limitations.map((entry) => `- ${escape(entry)}`), ""] : []),
    `Input digest: ${inputDigest}. Generator: due-monthly-v1.`, "",
    "| Metric | Observed count |", "| --- | ---: |",
    ...Object.entries(stats).filter(([key]) => key !== "by_type").map(([key, value]) => `| ${key.replace(/_/g, " ")} | ${value ?? "Month not closed"} |`),
    ...Object.entries(stats.by_type).map(([key, value]) => `| ${key.replace(/_/g, " ")} | ${value} |`), "",
    "## Drafts started", "", ...inMonth.filter((e) => e.event_kind === "draft_started").map((e) => `- ${escape(e.state.title)} — ${e.occurred_at}`), "",
    "## First publications", "", ...publications.map((e) => `- ${essayLink(e)} — ${e.occurred_at} (${escape(e.state.initial_status)})`), "",
    "## Published revisions", "", "| Essay | Accepted at (UTC) | Type | Version | Words before → after | Net | Summary |", "| --- | --- | --- | --- | --- | --- | --- |",
    ...revisions.map((e) => `| ${essayLink(e)} | ${e.occurred_at} | ${e.revision.type} | ${escape(e.revision.version)} | ${e.revision.before ?? "Unknown"} → ${e.revision.after ?? "Unknown"} | ${e.revision.delta ?? "Unknown"} | ${escape(e.revision.summary)} |`), "",
    closed ? "## Drafts at month-end" : "## Drafts as of capture cutoff (month not closed)", "", ...drafts.map((e) => `- ${escape(e.state.title)} — deadline ${escape(e.state.deadline_at)}`), "",
    "## Deadlines in the following seven calendar days", "",
    ...drafts.filter((e) => e.state.deadline_at >= upcomingStart && e.state.deadline_at < upcomingEnd).map((e) => `- ${escape(e.state.title)} — ${escape(e.state.deadline_at)}`), "",
    `Uncertain historical events: ${uncertain.length}. Missing word deltas: ${revisions.filter((e) => e.revision.delta === null).length}.`,
    "", "Counts describe accepted events; autosaves, metadata repairs, imports and corrections are not additional revisions.", "",
  ];
  return { month, window, cutoff, inputDigest, complete: coverage, stats, revisions, body: labels.join("\n") };
}
module.exports = { monthWindow, monthlyReport };
