// Which job (project) a calendar record points at, and what to call it.
//
// A record's link is its exact project id, joined against the projects already
// read for this viewer (the same RLS-scoped list the Calendar reads, never a
// second query). When the id is there, the joined project's own display name is
// authoritative. A record with no id may carry its own project name, which is
// already part of what the viewer can see.
//
// An id alone never becomes text: a record whose id resolves to nothing keeps no
// job label rather than showing a raw id or guessing from a title.
export function jobNameForRecord(record, projects = []) {
  if (!record) return null;

  const id = String(record.project_id || "").trim();
  if (id) {
    const match = (projects || []).find((project) => project && project.id === id);
    const joined = String(match?.project_name || "").trim();
    if (joined) return joined;
  }

  return String(record.project_name || "").trim() || null;
}