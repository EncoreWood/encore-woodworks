import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ScanLine, Upload, FlaskConical, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import RoomScanDetailDialog from "./RoomScanDetailDialog";
import { normalizeRoomScan } from "@/lib/roomScanModel";
import { roomScanSupport, scanRoom, onRoomScanComplete, uploadScanUsdz } from "@/lib/roomScanBridge";
import sampleKitchenScan from "@/lib/sampleKitchenScan";

function scanSignature(payload) {
  const scan = payload?.scan || payload || {};
  return [
    scan.id || "",
    scan.scannedAt || scan.scanned_at || "",
    (scan.walls || []).length,
    (scan.objects || []).length,
  ].join("|");
}

// A finished scan can arrive twice (the scanRoom promise and the window event),
// so a completion already being saved is never saved again. Kept at module level
// so two action bars on different screens cannot both save the same scan.
// Only a scan whose record was really created is remembered here, so a save that
// failed leaves the other delivery path free to try again.
const lastHandled = { signature: "", at: 0 };
const inFlight = new Map();

/**
 * The Scan Room action for one room, plus the sample / imported scan used to try
 * the floor plan in a browser. Shared by the room workspace and the Onsite tab.
 * `variant="inline"` is the compact toolbar form.
 */
export default function RoomScanActions({ project, roomName, variant = "panel", onSaved }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [support] = useState(() => roomScanSupport());
  const [busy, setBusy] = useState(false);
  const [openScan, setOpenScan] = useState(null);
  const previewedRef = useRef("");

  const jobId = project?.id || "";
  const roomId =
    (project?.rooms || []).find(
      (r) => (r.room_name || "").toLowerCase().trim() === (roomName || "").toLowerCase().trim()
    )?.id || roomName;

  const invalidateScans = () =>
    queryClient.invalidateQueries({ queryKey: ["roomScans", jobId, roomName] });

  const buildRecord = (payload, name) =>
    normalizeRoomScan(payload, {
      jobId,
      roomId,
      jobName: project?.project_name || "",
      roomName,
      name: name || `${roomName} Scan · ${format(new Date(), "MMM d")}`,
    });

  const createScan = async (payload, name) => {
    const normalized = buildRecord(payload, name);
    // The .usdz is a bonus: a failed upload must not cost the scan itself, and
    // the raw base64 is never stored on the record.
    try {
      const usdz = await uploadScanUsdz(payload);
      if (usdz) normalized.usdz_url = usdz;
    } catch (error) {
      console.error("Could not upload the scan's 3D file:", error);
    }
    return base44.entities.RoomScan.create(normalized);
  };

  const saveScan = async (payload, { name, dedupe = false } = {}) => {
    const signature = dedupe ? scanSignature(payload) : "";

    if (dedupe) {
      const running = inFlight.get(signature);
      if (running) {
        // The other delivery path is already saving this scan: wait for it, and
        // only try again here if it failed.
        const saved = await running.catch(() => null);
        if (saved) return null;
      } else if (lastHandled.signature === signature && Date.now() - lastHandled.at < 4000) {
        return null;
      }
    }

    const saving = createScan(payload, name);
    if (dedupe) {
      inFlight.set(signature, saving);
      const release = () => { if (inFlight.get(signature) === saving) inFlight.delete(signature); };
      saving.then(release, release);
    }

    const created = await saving;

    // Remembered only once the record exists, so a failed save can be retried.
    if (dedupe) {
      lastHandled.signature = signature;
      lastHandled.at = Date.now();
    }

    setOpenScan(created);
    onSaved?.(created);
    invalidateScans();
    return created;
  };

  /** A scan that could not be saved opens as an unsaved preview, with Save scan. */
  const showUnsaved = (payload, error) => {
    setOpenScan(buildRecord(payload));
    const signature = scanSignature(payload);
    if (previewedRef.current === signature) return;
    previewedRef.current = signature;
    toast({
      title: "Could not save the room scan",
      description: error?.message || "The scan is shown below. Use Save scan to keep it.",
      variant: "destructive",
    });
  };

  const runScan = async () => {
    setBusy(true);
    let payload = null;
    try {
      payload = await scanRoom({
        jobId,
        roomId,
        jobName: project?.project_name || "",
        roomName,
      });
      const created = await saveScan(payload, { dedupe: true });
      if (created) toast({ title: `Scan saved to ${created.room_name || roomName}` });
    } catch (error) {
      const code = error?.code;
      if (code === "cancelled") return; // the user backed out of the scanner
      if (code === "unsupported") {
        toast({
          title: "Room scanning isn't available on this device",
          description: "LiDAR room scanning needs a LiDAR-equipped iPhone or iPad running the Encore Woodworks app.",
          variant: "destructive",
        });
      } else if (payload) {
        showUnsaved(payload, error);
      } else {
        toast({
          title: "The room scan didn't finish",
          description: "Please try scanning the room again.",
          variant: "destructive",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  // The native side may report a finished scan through the window event instead
  // of the scanRoom promise — save it either way, once.
  useEffect(() => {
    if (!support.available) return undefined;
    return onRoomScanComplete(async (detail) => {
      try {
        const created = await saveScan(detail, { dedupe: true });
        if (created) toast({ title: `Scan saved to ${created.room_name || roomName}` });
      } catch (error) {
        console.error("Failed to save the room scan:", error);
        showUnsaved(detail, error);
      }
    });
  }, [support.available, jobId, roomName]);

  const loadSample = async () => {
    setBusy(true);
    try {
      await saveScan(sampleKitchenScan, { name: "Sample Kitchen Scan" });
    } catch (error) {
      toast({ title: "Could not save the sample scan", description: error.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const importScan = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const parsed = JSON.parse(await file.text());
      await saveScan(parsed, { name: file.name.replace(/\.json$/i, "") });
    } catch (error) {
      toast({
        title: "Could not import that scan file",
        description: "Choose a RoomPlan scan JSON exported from the Encore app.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <RoomScanDetailDialog
      scan={openScan}
      open={!!openScan}
      onOpenChange={(next) => { if (!next) setOpenScan(null); }}
      onDeleted={() => setOpenScan(null)}
    />
  );

  if (!roomName) return null;

  if (variant === "inline") {
    return (
      <>
        {support.available ? (
          <button
            type="button"
            onClick={runScan}
            disabled={busy}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
            title="Opens the RoomPlan scanner on this device"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5" />}
            Scan Room
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={loadSample}
              disabled={busy}
              className="flex items-center gap-1 h-7 px-2 rounded-md border border-amber-300 bg-amber-50 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
              Load Sample Kitchen Scan
            </button>
            <label className="flex items-center gap-1 h-7 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
              <Upload className="w-3 h-3" />
              Import Scan JSON
              <input type="file" accept=".json,application/json" className="hidden" onChange={importScan} />
            </label>
          </div>
        )}
        {dialog}
      </>
    );
  }

  return (
    <>
      {support.available ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={runScan}
            disabled={busy}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5" />}
            Scan Room
          </button>
          <span className="text-[11px] text-slate-400">Opens the RoomPlan scanner on this device</span>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2">
          <p className="text-[11px] leading-snug text-slate-600">
            Live LiDAR room scanning runs in the Encore Woodworks iOS app on a LiDAR-equipped
            iPhone or iPad. Preview the floor plan and measurements here with a sample scan or an
            exported scan file.
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={loadSample}
              disabled={busy}
              className="flex items-center gap-1 h-7 px-2 rounded-md border border-amber-300 bg-amber-50 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
              Load Sample Kitchen Scan
            </button>
            <label className="flex items-center gap-1 h-7 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
              <Upload className="w-3 h-3" />
              Import Scan JSON
              <input type="file" accept=".json,application/json" className="hidden" onChange={importScan} />
            </label>
          </div>
        </div>
      )}
      {dialog}
    </>
  );
}