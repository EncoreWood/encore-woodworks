// HEIC / HEIF handling for onsite photos.
//
// Photos stay private: the bytes come from the short-lived signed link that the
// roomOnsiteImages function mints for one photo id, and any conversion happens
// locally in this browser. Nothing is uploaded to a converter service, no public
// URL is created, and the stored record is never touched.
//
// Browsers that ship a HEIF codec (Safari, Chrome/Edge on a machine with the
// Windows HEIF extension) decode the original directly. Everything else falls
// back to libheif compiled to wasm, loaded on demand, which is decoded on this
// device and re-encoded as a JPEG for the <img> tag.

const HEIC_MIME = /^image\/(heic|heif|heic-sequence|heif-sequence|heics|heifs)$/i;
const HEIC_EXT = /\.(heic|heif)$/i;
// A MIME type that tells us nothing — the extension then decides.
const UNKNOWN_MIME = /^(|application\/octet-stream|binary\/octet-stream|application\/unknown|application\/heic|application\/heif)$/i;

/** Why a HEIC photo could not be shown. Each one gets its own message. */
export const HEIC_FAILURE = {
  IMPORT: "heic_import_failed", // the decoder itself could not be loaded
  FORMAT: "heic_format_unsupported", // the file is not a readable HEIF/HEVC image
  DECODE: "heic_decode_failed", // the decoder ran but produced no picture
  ENCODE: "heic_encode_failed", // decoded fine, canvas could not make a JPEG
};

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

function heicError(code, message, cause) {
  const error = new Error(message);
  error.code = code;
  if (cause) error.cause = cause;
  return error;
}

/**
 * A short line for the console: error name and message only, with any link
 * blanked. Never image bytes, storage paths, tokens or signed URLs.
 */
export function safeErrorDetail(error) {
  // Keep the actual import/initialisation rejection, not our generic wrapper.
  // Never log the Error object itself: its cause/stack can contain private URLs.
  let cause = error;
  for (let depth = 0; depth < 3 && cause?.cause; depth++) cause = cause.cause;
  const name = String(cause?.name || "Error").replace(/[^a-z0-9_]/gi, "").slice(0, 32) || "Error";
  const raw = String(cause?.message || (typeof cause === "string" ? cause : ""))
    .replace(/\b(?:https?|file|blob|data):[^\s"'<>]+/gi, "[link]")
    .replace(/(?:[a-z]:[\\/]|\/)[^\s"'<>)]*/gi, "[path]")
    .replace(/\s+/g, " ")
    .trim();
  return `${name}: ${raw || "no message"}`.slice(0, 160);
}

function logFailure(code, error) {
  if (typeof console === "undefined") return;
  console.warn(`[onsite-photo] ${code} ${safeErrorDetail(error)}`);
}

let decoderPromise = null;

/**
 * The bundled libheif wasm decoder, loaded once and only when a HEIC photo
 * actually needs it. A failed load clears the cache so Retry can try again.
 */
export function loadDecoder() {
  if (!decoderPromise) {
    decoderPromise = import("@/lib/onsiteHeicDecoder")
      .then(({ default: initialise }) => initialise())
      .catch((error) => {
        decoderPromise = null;
        throw heicError(HEIC_FAILURE.IMPORT, "The photo decoder could not be loaded.", error);
      });
  }
  return decoderPromise;
}

/** Decode HEIC bytes into RGBA pixels on this device. */
async function decodeHeicFrame(buffer) {
  const libheif = await loadDecoder();

  let images;
  try {
    images = new libheif.HeifDecoder().decode(buffer);
  } catch (error) {
    throw heicError(HEIC_FAILURE.FORMAT, "This HEIC file uses a format this device cannot read.", error);
  }
  const image = images && images[0];
  if (!image) {
    throw heicError(HEIC_FAILURE.FORMAT, "No image was found inside this HEIC file.");
  }

  try {
    const width = image.get_width();
    const height = image.get_height();
    if (!(width > 0 && height > 0)) {
      throw heicError(HEIC_FAILURE.FORMAT, "This HEIC file reported no picture size.");
    }
    const frame = { data: new Uint8ClampedArray(width * height * 4), width, height };
    const painted = await new Promise((resolve) => image.display(frame, (result) => resolve(!!result)));
    if (!painted) {
      throw heicError(HEIC_FAILURE.DECODE, "The HEIC decoder returned no picture.");
    }
    return frame;
  } finally {
    // A 12 MP photo is ~48 MB of RGBA inside the wasm heap: release it at once.
    images.forEach((img) => {
      try {
        img.free?.();
      } catch {
        /* already released */
      }
    });
  }
}

function makeCanvas(width, height) {
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(width, height);
  throw heicError(HEIC_FAILURE.ENCODE, "This browser cannot prepare the photo for display.");
}

/** Paint decoded pixels onto a canvas and encode them as a JPEG blob. */
async function frameToJpeg(frame) {
  const canvas = makeCanvas(frame.width, frame.height);
  const context = canvas.getContext("2d");
  if (!context) {
    throw heicError(HEIC_FAILURE.ENCODE, "This browser cannot draw the photo.");
  }
  context.putImageData(new ImageData(frame.data, frame.width, frame.height), 0, 0);

  const blob = canvas.convertToBlob
    ? await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })
    : await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));

  if (!blob || !(blob.size > 0)) {
    throw heicError(HEIC_FAILURE.ENCODE, "The photo could not be encoded for display.");
  }
  return blob;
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
  try {
    const buffer = new Uint8Array(await blob.arrayBuffer());
    const frame = await decodeHeicFrame(buffer);
    return await frameToJpeg(frame);
  } catch (error) {
    const code = error?.code || HEIC_FAILURE.DECODE;
    logFailure(code, error);
    if (error?.code) throw error;
    throw heicError(HEIC_FAILURE.DECODE, "This HEIC photo could not be decoded on this device.", error);
  }
}

/**
 * A blob the <img> tag can actually show. HEIC is passed through untouched when
 * the browser can decode it, otherwise decoded and re-encoded to JPEG.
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
  const status = error?.response?.status;
  if (status === 401 || status === 403) return "Jobsite photos are available to shop staff only.";
  switch (error?.code) {
    case HEIC_FAILURE.IMPORT:
      return "The photo decoder could not be loaded. Check your connection and retry.";
    case HEIC_FAILURE.FORMAT:
    case HEIC_FAILURE.DECODE:
      return "This photo could not be decoded on this device. Retry.";
    case HEIC_FAILURE.ENCODE:
      return "This photo was decoded but could not be prepared for display. Retry.";
    case "photo_fetch_failed":
      return "The photo could not be downloaded. Retry.";
    default:
      return "This photo could not be loaded. Retry.";
  }
}