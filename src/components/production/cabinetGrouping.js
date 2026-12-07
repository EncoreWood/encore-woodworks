import { DONE_STATUSES } from "./missingItemStatusConfig";

// Cabinet identity for grouping. A record only belongs to a cabinet when it
// carries a real label: nothing is inferred, two different labels are never
// merged, and a cabinet never crosses rooms or projects.
const AMBIGUOUS_LABELS = new Set([
  "-", "--", "—", "?", "n/a", "na", "none", "unknown", "multiple", "various", "misc", "several", "tbd",
]);

/**
 * The cabinet a record is confidently identified as, or null when it isn't.
 * Labels differing only in case or spacing are the same cabinet; anything else
 * stays separate. The key is scoped to the record's own project and room.
 */
export function cabinetIdentity(item) {
  const raw = typeof item?.cabinet_name === "string" ? item.cabinet_name : "";
  const label = raw.trim().replace(/\s+/g, " ");
  if (!label || AMBIGUOUS_LABELS.has(label.toLowerCase())) return null;
  return {
    key: `${item?.project_id || item?.project_name || ""}||${item?.room_name || ""}||${label.toLowerCase()}`,
    label,
  };
}

/**
 * One entry per confidently identified cabinet in a room, in first-seen order,
 * with records that carry no usable cabinet label collected last in a single
 * "not recorded" bucket. Records are never merged or mutated.
 */
export function groupByCabinet(items) {
  const buckets = new Map();
  const unassigned = [];

  for (const item of items || []) {
    const id = cabinetIdentity(item);
    if (!id) { unassigned.push(item); continue; }
    if (!buckets.has(id.key)) buckets.set(id.key, { key: id.key, label: id.label, items: [] });
    buckets.get(id.key).items.push(item);
  }

  const withCounts = (group) => ({
    ...group,
    total: group.items.length,
    active: group.items.filter(i => !DONE_STATUSES.includes(i.status)).length,
  });

  const groups = [...buckets.values()].map(withCounts);
  if (unassigned.length > 0) {
    groups.push(withCounts({ key: "__unassigned__", label: "Cabinet not recorded", items: unassigned, isUnassigned: true }));
  }
  return groups;
}