import { createContext, useCallback, useContext, useEffect, useState } from "react";
import ProjectFilePreviewDialog from "@/components/projects/ProjectFilePreviewDialog";
import { resolveSignedUrl } from "@/components/production/SignedFileViews";

const FilePreviewContext = createContext(null);

/** Open any attached file in the in-app preview instead of a new browser tab. */
export const useFilePreview = () => useContext(FilePreviewContext) || { openFilePreview: () => {} };

const FILE_EXTENSIONS = [
  "pdf", "jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "heic",
  "doc", "docx", "xls", "xlsx", "csv", "txt", "mp4", "mov", "webm",
  "dwg", "dxf", "glb", "gltf",
];

const fileNameFromUrl = (url) => {
  try {
    const path = new URL(url, window.location.origin).pathname;
    return decodeURIComponent(path.split("/").pop() || "File");
  } catch {
    return "File";
  }
};

const looksLikeFile = (href) => {
  try {
    const ext = new URL(href, window.location.origin).pathname.toLowerCase().split(".").pop();
    return FILE_EXTENSIONS.includes(ext);
  } catch {
    return false;
  }
};

export function FilePreviewProvider({ children }) {
  const [file, setFile] = useState(null);

  const openFilePreview = useCallback(async (input) => {
    if (!input) return;
    const source = typeof input === "string" ? input : input.url || input.file_url || input.uri;
    if (!source) return;
    const name =
      (typeof input === "object" && (input.name || input.file_name || input.label)) ||
      fileNameFromUrl(source);
    if (/^https?:\/\//i.test(source)) {
      setFile({ url: source, name });
      return;
    }
    try {
      const signed = await resolveSignedUrl(source);
      setFile({ url: signed, name });
    } catch (err) {
      console.error("Couldn't open file:", err);
    }
  }, []);

  // Components that can't use the hook ask for a preview through this event
  useEffect(() => {
    const onRequest = (event) => openFilePreview(event.detail);
    window.addEventListener("encore:preview-file", onRequest);
    return () => window.removeEventListener("encore:preview-file", onRequest);
  }, [openFilePreview]);

  // Every file link in the app previews in place rather than opening a new tab
  useEffect(() => {
    const handleClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = event.target?.closest?.("a[href]");
      if (!anchor || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || !looksLikeFile(href)) return;
      event.preventDefault();
      event.stopPropagation();
      openFilePreview({ url: anchor.href, name: fileNameFromUrl(anchor.href) });
    };
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [openFilePreview]);

  return (
    <FilePreviewContext.Provider value={{ openFilePreview }}>
      {children}
      <ProjectFilePreviewDialog file={file} onClose={() => setFile(null)} elevated />
    </FilePreviewContext.Provider>
  );
}

export default FilePreviewProvider;