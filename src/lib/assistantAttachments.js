// The assistant needs an attached file's URL in the message text so it can pass
// it to readPdfForAssistant. The chat shows a chip instead of that raw text, so
// the block is written once here and stripped again when a message renders.

const ATTACHED_FILE = /^Attached file:\s*(.+)$/;
const FILE_URL = /^File URL:\s*(\S+)\s*$/;

export function fileNameFromUrl(url) {
  const leaf = String(url || "").split(/[?#]/)[0].split("/").filter(Boolean).pop() || "File";
  let name = leaf;
  try {
    name = decodeURIComponent(leaf);
  } catch {
    // keep the raw leaf
  }
  // Stored names are prefixed with a hash, e.g. 20c9e636c_EvesRooms.pdf
  return name.replace(/^[0-9a-f]{6,}_/i, "");
}

/** The message text plus the file name/URL lines the assistant reads. */
export function withAttachmentInfo(text, files = []) {
  const lines = files
    .filter((file) => file && file.url)
    .map((file) => `Attached file: ${file.name || fileNameFromUrl(file.url)}\nFile URL: ${file.url}`);
  if (!lines.length) return text;
  return text ? `${text}\n\n${lines.join("\n")}` : lines.join("\n");
}

/** Split a stored message back into what the person typed and what they attached. */
export function splitAttachmentInfo(content) {
  if (typeof content !== "string" || !content) return { text: content || "", files: [] };
  const lines = content.split("\n");
  const files = [];
  const kept = [];
  for (let i = 0; i < lines.length; i += 1) {
    const name = lines[i].trim().match(ATTACHED_FILE);
    const url = name ? (lines[i + 1] || "").trim().match(FILE_URL) : null;
    if (name && url) {
      files.push({ name: name[1].trim(), url: url[1].trim() });
      i += 1;
      continue;
    }
    kept.push(lines[i]);
  }
  return { text: kept.join("\n").trim(), files };
}

/** The text to show and the files to show as chips for one message. */
export function messageFiles(message) {
  const parsed = splitAttachmentInfo(message?.content);
  const files = [...parsed.files];
  const attached = Array.isArray(message?.file_urls) ? message.file_urls : [];
  attached.forEach((entry) => {
    const url = typeof entry === "string" ? entry : entry?.url || entry?.file_url || "";
    if (!url || files.some((file) => file.url === url)) return;
    const name =
      (typeof entry === "object" && (entry.name || entry.file_name)) || fileNameFromUrl(url);
    files.push({ name, url });
  });
  return { text: parsed.text, files };
}