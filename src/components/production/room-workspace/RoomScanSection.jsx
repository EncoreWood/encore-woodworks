import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ScanLine, Upload, FlaskConical, Loader2, ChevronRight, Box } from "lucide-react";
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

/**
 * Room Scans (LiDAR) — the room's saved RoomPlan scans, a Scan Room action when
 * running in the Encore iOS app on a LiDAR device, and a sample / imported scan
 * so the floor plan and measurements can be used from a browser too.
 */
export default function RoomScanSection({ project, roomName }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [support] = useState(() => roomScanSupport());
  const [busy, setBusy] = useState(false);
  const [openScan, setOpenScan] = useState(null);
  // A finished scan can arrive twice (the scanRoom promise and the window event),
  // so a completion already being saved is not saved again.
  const handled = useRef({ signature: "", at: 0 });

  const jobId = project?.id || "";
  const roomId = (project?.rooms || []).find(
    (r) => (r.room_name || "").toLowerCase().trim() === (roomName || "").toLowerCase().trim()
  )?.id || roomName;

  const { data: scans = [], isLoading } = useQuery({
    queryKey: ["roomScans", jobId, roomName],
    queryFn: async () => {
      const page = await base44.entities.RoomScan.filter(
        { job_id: jobId, room_name: roomName },
        { sort: "-scanned_at", limit: 50 }
      );
      return page.items || [];
    },
    enabled: !!jobId && !!roomName,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["roomScans", jobId, roomName] });

  const saveScan = async (payload, { name, dedupe = false } = {}) => {
    if (dedupe) {
      const signature = scanSignature(payload);
      const now = Date.now();
      const previous = handled.current;
      if (now - previous.at < 4000 && (!signature || previous.signature === signature)) return null;
      handled.current = { signature, at: now };
    }
    const normalized = normalizeRoomScan(payload, {
      jobId,
      roomId,
      jobName: project?.project_name || "",
      roomName,
      name: name || `${roomName} Scan · ${format(new Date(), "MMM d")}`,
    });

    const usdz = await uploadScanUsdz(payload);
    if (usdz) normalized.usdz_url = usdz;

    const created = await base44.entities.RoomScan.create(normalized);
    invalidate();
    setOpenScan(created);
    return created;
  };

  const runScan = async () => {
    setBusy(true);
    try {
      const payload = await scanRoom({
        jobId,
        roomId,
        jobName: project?.project_name || "",
        roomName,
      });
      await saveScan(payload, { dedupe: true });
    } catch (error) {
      const code = error?.code;
      if (code === "cancelled") return; // the user backed out of the scanner
      if (code === "unsupported") {
        toast({
          title: "Room scanning isn't available on this device",
          description: "LiDAR room scanning needs a LiDAR-equipped iPhone or iPad running the Encore Woodworks app.",
          variant: "destructive",
        });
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
        await saveScan(detail, { dedupe: true });
      } catch (error) {
        console.error("Failed to save the room scan:", error);
        toast({
          title: "Could not save the room scan",
          description: error.message,
          variant: "destructive",
        });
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

  return (
    <div className="space-y-2">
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

      {isLoading ? (
        <div className="py-3 flex items-center justify-center text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
        </div>
      ) : scans.length === 0 ? (
        <p className="text-xs text-slate-400">No room scans saved for this room yet.</p>
      ) : (
        <div className="space-y-1">
          {scans.map((scan) => {
            const summary = scan.summary || {};
            return (
              <button
                key={scan.id}
                type="button"
                onClick={() => setOpenScan(scan)}
                className="w-full flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left hover:border-amber-300 hover:bg-amber-50"
              >
                <Box className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-slate-800 truncate">
                    {scan.name || "Room scan"}
                  </span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {summary.wallCount ?? 0} walls · {summary.doorCount ?? 0} doors ·{" "}
                    {summary.estimatedFloorAreaSqFt ?? 0} sq ft
                    {scan.scanned_at ? ` · ${format(new Date(scan.scanned_at), "MMM d")}` : ""}
                  </span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      <RoomScanDetailDialog
        scan={openScan}
        open={!!openScan}
        onOpenChange={(next) => { if (!next) setOpenScan(null); }}
        onDeleted={() => setOpenScan(null)}
      />
    </div>
  );
}