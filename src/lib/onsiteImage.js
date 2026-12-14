// HEIC / HEIF handling for onsite photos.
//
// Photos stay private: the bytes come from the short-lived signed link that the
// roomOnsiteImages function mints for one photo id, and any conversion happens
// locally in this browser. Nothing is uploaded to a converter service, and no
// public URL is created.
//
// Browsers that ship a HEIF codec (Safari, Chrome/Edge on a machine with the
// Windows HEIF extension) decode the original directly. Everything else falls
// back to the bundled decoder (heic2any), which is only loaded when needed.

const HEIC_MIME = /^image\/(heic|heif|heic-sequence|heif-sequence|heics|heifs)$/i;
const HEIC_EXT = /\.(heic|heif)$/i;
// A MIME type that tells us nothing — the extension then decides.
const UNKNOWN_MIME = /^(|application\/octet-stream|binary\/octet-stream|application\/unknown|application\/heic|application\/heif)$/i;

/**
 * True when a file (or fetched blob + record name) is a HEIC/HEIF image.
 * A real image MIME (image/jpeg, image/png…) is always trusted over the name.
 */
export function isHeicLike(file) {
  if (!file) return false;
  const type = (file.type || "").trim();
  if (HEIC_MIME.test(type)) return true;
  if (!UNKNOWN_MIME.test(type)) return false;
  return HEIC_EXT.test(file.name || "");
}

/** "Kitchen Island.HEIC" → "Kitchen Island.jpg" */
export function jpegNameFor(name) {
  const base = (name || "").replace(/\.[^./\\]+$/, "").trim();
  return `${base || "photo"}.jpg`;
}

function heicError(message) {
  const error = new Error(message);
  error.code = "heic_decode_failed";
  return error;
}

/** Can this browser paint the blob as-is? */
export async function canDecodeNatively(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      bitmap.close?.();
      return true;
    } catch {
      return false;
    }
  }
  if (typeof Image === "function" && typeof URL?.createObjectURL === "function") {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return true;
    } catch {
      return false;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return false;
}

/** Decode HEIC bytes locally and re-encode them as a JPEG blob. */
export async function convertHeicToJpeg(blob) {
  let heic2any;
  try {
    const mod = await import("heic2any");
    heic2any = mod.default || mod;
  } catch {
    throw heicError("The HEIC converter could not be loaded on this device.");
  }
  try {
    const result = await heic2any({ blob, toType: "image/jpeg", quality: 0.92 });
    const jpeg = Array.isArray(result) ? result[0] : result;
    if (!jpeg || !(jpeg.size > 0)) throw new Error("empty result");
    return jpeg;
  } catch {
    throw heicError("This HEIC photo could not be converted on this device.");
  }
}

/**
 * A blob the <img> tag can actually show. HEIC is passed through untouched when
 * the browser can decode it, otherwise converted to JPEG.
 */
export async function toDisplayableBlob(blob, fileName = "") {
  const looksHeic = isHeicLike({ name: fileName, type: blob?.type || "" });
  if (!looksHeic) return { blob, converted: false };
  if (await canDecodeNatively(blob)) return { blob, converted: false };
  return { blob: await convertHeicToJpeg(blob), converted: true };
}

/**
 * What to upload for a picked file. JPEG/PNG (and anything else) is uploaded
 * exactly as picked; HEIC is converted to a JPEG first so the photo can be shown
 * again later on any machine. The original file on the phone is untouched.
 */
export async function prepareUpload(file) {
  if (!isHeicLike(file)) return { file, converted: false };
  const jpeg = await convertHeicToJpeg(file);
  return {
    file: new File([jpeg], jpegNameFor(file.name), { type: "image/jpeg" }),
    converted: true,
  };
}

/** Readable message for a failed photo, keyed by the error the hook throws. */
export function photoErrorMessage(error) {
  const code = error?.code;
  const status = error?.response?.status;
  if (status === 401 || status === 403) return "Jobsite photos are available to shop staff only.";
  if (code === "heic_decode_failed") {
    return "This HEIC photo can't be converted on this device. Retry, or open it on a phone and re-upload it as a JPEG.";
  }
  return "This photo could not be loaded. Retry.";
}