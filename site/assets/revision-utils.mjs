export const UPDATE_LABELS = { minor_update: "Minor update", major_update: "Major update", new_version: "New version" };
export function localDate(instant) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}
export function matchingRevisions(entry, { type = "", from = "", to = "", period = "", now = Date.now() } = {}) {
  const minimum = period === "7" || period === "30" ? now - Number(period) * 86400000 : null;
  return (entry.revisions || []).filter((revision) => {
    if (type && revision.type !== type) return false;
    if (!revision.occurred_at || revision.precision !== "instant") return !from && !to && !minimum;
    const time = Date.parse(revision.occurred_at);
    if (!Number.isFinite(time) || time > now) return false;
    const day = localDate(time);
    return (!from || day >= from) && (!to || day <= to) && (!minimum || time >= minimum);
  }).sort((a, b) => (b.occurred_at || "").localeCompare(a.occurred_at || ""));
}
