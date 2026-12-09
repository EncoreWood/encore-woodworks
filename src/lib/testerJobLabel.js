// The job (project) name shown beside a calendar item's title in the tester.
//
// The item already carries the job name it is allowed to show (see
// calendarJobLink / the manager rows), so this module only decides whether to
// print it: never when the title already carries that same job name, which is
// the normal case for a project or an install appointment whose title is the
// project name.

const normalize = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function jobLabel(item) {
  const job = String(item?.job || "").trim();
  if (!job) return "";
  const title = normalize(item?.title);
  if (!title) return job;
  const key = normalize(job);
  if (!key) return "";
  return title.includes(key) ? "" : job;
}

// "Title · Job" — the full, readable label for a title attribute, an accessible
// name or the details dialog, where nothing is truncated.
export function itemLabel(item) {
  const title = String(item?.title || "").trim();
  const job = jobLabel(item);
  if (!title) return job;
  return job ? `${title} · ${job}` : title;
}