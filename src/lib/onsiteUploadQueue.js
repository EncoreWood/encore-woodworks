// Pure state helpers for the onsite photo upload queue.
// Kept separate from the dialog so the multi-file behaviour can be tested
// without a browser or a database.

export const PENDING = "pending";
export const UPLOADING = "uploading";
export const DONE = "done";
export const FAILED = "error";

/** Stable identity for a picked file, so the same file is never queued twice. */
export function fileKey(file) {
  return `${file?.name || ""}:${file?.size || 0}:${file?.lastModified || 0}`;
}

/**
 * Append entries whose key is not already in the queue. Successful uploads keep
 * their entry (with a photo id), so re-picking the same file cannot duplicate it.
 */
export function mergeQueue(queue = [], entries = []) {
  const seen = new Set(queue.map((e) => e.key));
  const added = entries.filter((e) => e && !seen.has(e.key) && (seen.add(e.key), true));
  return added.length ? [...queue, ...added] : queue;
}

export function updateEntry(queue = [], key, patch = {}) {
  return queue.map((e) => (e.key === key ? { ...e, ...patch } : e));
}

export function setCaption(queue = [], key, caption) {
  return updateEntry(queue, key, { caption });
}

/** Entries still waiting to be uploaded. */
export function pendingEntries(queue = []) {
  return queue.filter((e) => e.status === PENDING);
}

/** Failed entries only — retrying must never re-upload what already saved. */
export function failedEntries(queue = []) {
  return queue.filter((e) => e.status === FAILED);
}

/** Put failed entries back in line, keeping their captions and previews. */
export function resetFailed(queue = []) {
  return queue.map((e) => (e.status === FAILED ? { ...e, status: PENDING, error: "" } : e));
}

export function queueSummary(queue = []) {
  const total = queue.length;
  const done = queue.filter((e) => e.status === DONE).length;
  const failed = queue.filter((e) => e.status === FAILED).length;
  const uploading = queue.filter((e) => e.status === UPLOADING).length;
  return { total, done, failed, uploading, remaining: total - done - failed };
}

export function canCloseQueue(queue = []) {
  return !queue.some((e) => e.status === UPLOADING);
}