/**
 * Pure helpers that hand a finished Sheet Optimizer layout to the app's normal
 * Add Production Item flow. Nothing here uploads, creates or reads a record —
 * the PDF stays in memory and only the explicit Add Item press acts on it.
 */

// A card may only be started from a current, complete layout whose kerf the
// employee has confirmed. Stale (no plan) and partial layouts are blocked.
export function canCreateCutCard({ plan, kerfConfirmed } = {}) {
  if (!plan) return false;
  if ((plan.unplaced || []).length > 0) return false;
  return !!kerfConfirmed;
}

// The reviewable draft the form opens with: a Cut card in the Cut column, with
// the stock material carried over (editable) and a clear editable title.
export function cutlistCardDraft({ plan, fileName } = {}) {
  const material = (plan?.settings?.material || "").trim();
  const title = (fileName || "").replace(/\.pdf$/i, "").trim();
  return {
    name: title || "Cutlist",
    type: "cut",
    stage: "cut",
    wood_type: material,
    files: [],
  };
}

// Attaches the uploaded cutlist exactly once: a retry after a failed save
// reuses the same file url instead of adding a second copy.
export function withCutlistFile(files, attachment) {
  const list = Array.isArray(files) ? files : [];
  if (!attachment?.url) return list;
  if (list.some((file) => file.url === attachment.url)) return list;
  return [...list, { name: attachment.name, url: attachment.url, pts: undefined }];
}

/**
 * The explicit save: upload the staged PDF (once) and create the card (once).
 * `state.attachment` keeps the uploaded file, so a retry after a failed save
 * never uploads twice. `upload` and `create` are injected — the component owns
 * the SDK calls, this owns the order and the no-duplicate rule.
 */
export async function saveCutlistCard({ staged, data, state, upload, create }) {
  if (!state.attachment) state.attachment = await upload(staged);
  return create({ ...data, files: withCutlistFile(data.files, state.attachment) });
}