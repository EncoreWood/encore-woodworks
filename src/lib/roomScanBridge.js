/**
 * Thin wrapper around the Encore Woodworks iOS RoomPlan bridge
 * (`window.EncoreNative`). Nothing here runs on the web build: in a browser the
 * support check reports false and the UI offers a sample scan instead.
 */
import { base44 } from "@/api/base44Client";

const COMPLETE_EVENT = "encore:roomScanComplete";

function bridge() {
  if (typeof window === "undefined") return null;
  const native = window.EncoreNative;
  if (!native || !native.isNativeApp) return null;
  return native;
}

/** Whether this build and device can scan: native app, RoomPlan support. */
export function roomScanSupport() {
  const native = bridge();
  if (!native) return { available: false, reason: "browser" };
  const supports =
    typeof native.supportsRoomScan === "function"
      ? !!native.supportsRoomScan()
      : !!native.supportsRoomScan;
  return supports ? { available: true, reason: "ready" } : { available: false, reason: "unsupported" };
}

function errorCode(error) {
  if (!error) return "failed";
  if (typeof error === "string") return error;
  return error.code || error.reason || error.message || "failed";
}

/**
 * Runs a room scan. Resolves with the scan payload from the native promise, or
 * from the `encore:roomScanComplete` window event if the bridge reports that way
 * instead. Rejects with `{ code: "cancelled" | "unsupported" | "failed" }`.
 */
export function scanRoom({ jobId, roomId, jobName, roomName }) {
  return new Promise((resolve, reject) => {
    const native = bridge();
    if (!native || typeof native.scanRoom !== "function") {
      reject({ code: "unsupported" });
      return;
    }

    let settled = false;
    const settle = (ok, payload) => {
      if (settled) return;
      settled = true;
      window.removeEventListener(COMPLETE_EVENT, onEvent);
      if (ok) resolve(payload);
      else reject({ code: errorCode(payload) });
    };
    const onEvent = (event) => settle(true, event?.detail || {});

    window.addEventListener(COMPLETE_EVENT, onEvent);

    Promise.resolve(native.scanRoom({ jobId, roomId, jobName, roomName }))
      .then((result) => settle(true, result))
      .catch((error) => settle(false, error));
  });
}

/**
 * Subscribes to the completion event on its own, for a scan the bridge started
 * outside this screen (e.g. a scan resumed from the native side).
 */
export function onRoomScanComplete(handler) {
  if (typeof window === "undefined") return () => {};
  const listener = (event) => handler(event?.detail || {});
  window.addEventListener(COMPLETE_EVENT, listener);
  return () => window.removeEventListener(COMPLETE_EVENT, listener);
}

/**
 * Uploads the scan's 3D file when the bridge includes one, returning the private
 * storage reference stored on the record. Stored privately; signed when opened.
 */
export async function uploadScanUsdz(scan) {
  const base64 = scan?.usdzBase64 || scan?.scan?.usdzBase64;
  if (!base64 || typeof base64 !== "string") return "";

  const clean = base64.replace(/^data:[^;]+;base64,/, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);

  const file = new File([bytes], "room-scan.usdz", { type: "model/vnd.usdz+zip" });
  const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
  return file_uri || "";
}

/** Opens the scan's 3D file through a freshly signed URL. */
export async function openScanUsdz(fileUri) {
  if (!fileUri) return;
  const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({
    file_uri: fileUri,
    expires_in: 600,
  });
  if (signed_url) window.open(signed_url, "_blank", "noopener,noreferrer");
}