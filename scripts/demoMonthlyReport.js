const { syntheticEvents } = require("./fixtures/activityDemo");
const { monthlyReport } = require("./lib/activity/report");
const { defaultDirectory, writeReport } = require("./generateMonthlyReport");
const report = monthlyReport(syntheticEvents(), { month: "2026-10", cutoff: "2026-11-03T00:00:00Z", completeSince: "2026-09-01T00:00:00Z" });
report.body = report.body.replace("# DUE internal activity report:", "# DUE SYNTHETIC EXAMPLE activity report:");
console.log(JSON.stringify({ file: writeReport(report, process.argv[2] || defaultDirectory()), synthetic: true, stats: report.stats }));
