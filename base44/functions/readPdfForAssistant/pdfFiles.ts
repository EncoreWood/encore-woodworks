// Finding the PDF on a Craft Pro record. Records keep files in many shapes — a
// single file_url, a files[] list, rooms[].files[], bid_files[], plan_file_url,
// attachments[] — so the record is walked once and every file reference is kept.
// Only PDFs are returned; images, models and drawings are ignored.

const FILE_URL_KEYS = [
  "file_url",
  "original_file_url",
  "pdf_url",
  "plan_file_url",
  "invoice_file",
  "attachment_url",
  "file_uri",
  "url",
];
const NAME_KEYS = ["file_name", "plan_file_name", "name", "label", "title"];
const TYPE_KEYS = ["file_type", "mime_type", "type"];

// A file reference is either an http(s) link or one of this app's own storage
// references (mp/public/… or mp/private/…). Anything else is not a file.
const isFileRef = (value) => {
  const text = value.trim();
  if (!text || text.length > 600) return false;
  if (/^https?:\/\//i.test(text)) return true;
  return /^mp\/(public|private)\//i.test(text);
};

const pathOf = (url) => url.split(/[?#]/)[0];

export const nameFromUrl = (url) => {
  const leaf = pathOf(String(url || "")).split("/").filter(Boolean).pop() || "file.pdf";
  let name = leaf;
  try {
    name = decodeURIComponent(leaf);
  } catch {
    // keep the raw leaf
  }
  // Stored names are prefixed with a hash, e.g. 20c9e636c_EvesRooms.pdf
  return name.replace(/^[0-9a-f]{6,}_/i, "");
};

const leafOf = (url) => pathOf(String(url || "")).split("/").filter(Boolean).pop() || "";

const looksLikePdf = (url, name, type) => {
  if (type === "pdf") return true;
  if (/\.pdf$/i.test(name)) return true;
  return /\.pdf$/i.test(pathOf(url));
};

const firstString = (node, keys) => {
  for (const key of keys) {
    const value = node[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
};

function walk(node, add, depth) {
  if (!node || typeof node !== "object" || depth > 6) return;
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, add, depth + 1));
    return;
  }
  const url = firstString(node, FILE_URL_KEYS);
  if (url) add(url, firstString(node, NAME_KEYS), firstString(node, TYPE_KEYS).toLowerCase());
  Object.values(node).forEach((child) => {
    if (child && typeof child === "object") walk(child, add, depth + 1);
  });
}

/** Every PDF attached to one record, as { name, url }. */
export function collectPdfFiles(record) {
  const files = [];
  const seen = new Set();
  const add = (url, name, type) => {
    if (!isFileRef(url) || seen.has(url)) return;
    const fileName = name || nameFromUrl(url);
    if (!looksLikePdf(url, fileName, type)) return;
    seen.add(url);
    files.push({ name: fileName, url });
  };
  walk(record, add, 0);
  return files;
}

/**
 * Which PDF the caller meant: the named one, the linked one, or the only one.
 * Returns { file }, { error } when a specific file was asked for but isn't on the
 * record, or {} when several PDFs exist and none was chosen.
 */
export function pickPdf(files, { fileName = "", fileUrl = "" } = {}) {
  const wantedUrl = typeof fileUrl === "string" ? fileUrl.trim() : "";
  if (wantedUrl) {
    const exact = files.find((file) => file.url === wantedUrl);
    if (exact) return { file: exact };
    const leaf = leafOf(wantedUrl);
    const sameLeaf = leaf ? files.find((file) => leafOf(file.url) === leaf) : null;
    if (sameLeaf) return { file: sameLeaf };
    return { error: "That PDF is not attached to this record." };
  }

  const wantedName = typeof fileName === "string" ? fileName.trim().toLowerCase() : "";
  if (wantedName) {
    const match =
      files.find((file) => file.name.toLowerCase() === wantedName) ||
      files.find((file) => file.name.toLowerCase().includes(wantedName)) ||
      files.find((file) => nameFromUrl(file.url).toLowerCase() === wantedName);
    if (match) return { file: match };
  }

  return files.length === 1 ? { file: files[0] } : {};
}

/**
 * A file the user attached in chat must live in this app's own storage — a link
 * from anywhere else is refused, so the function can never be used to pull an
 * arbitrary URL into the model.
 */
export function storageRefProblem(value, appId) {
  const url = typeof value === "string" ? value.trim() : "";
  if (!url) return "A file link is required.";
  if (url.length > 600) return "That file link is too long.";

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return "That is not a valid file link.";
  }
  if (parsed.protocol !== "https:") return "That is not a valid file link.";

  const host = parsed.hostname.toLowerCase();
  const ourHost =
    host === "base44.app" ||
    host === "media.base44.com" ||
    host.endsWith(".base44.app") ||
    host.endsWith(".base44.com");
  if (!ourHost) return "Only files uploaded to Craft Pro can be read.";

  const id = typeof appId === "string" ? appId.trim() : "";
  if (!id) return "File storage is not configured.";
  const path = decodeURIComponent(parsed.pathname);
  if (!path.includes(`/mp/public/${id}/`) && !path.includes(`/mp/private/${id}/`)) {
    return "Only files uploaded to Craft Pro can be read.";
  }
  return null;
}