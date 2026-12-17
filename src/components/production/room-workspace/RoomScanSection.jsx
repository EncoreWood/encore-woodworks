import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2, ChevronRight, Box } from "lucide-react";
import { base44 } from "@/api/base44Client";
import RoomScanDetailDialog from "./RoomScanDetailDialog";
import RoomScanActions from "./RoomScanActions";

/**
 * Room Scans (LiDAR) — the room's saved RoomPlan scans, the Scan Room action when
 * running in the Encore iOS app on a LiDAR device, and a sample / imported scan
 * so the floor plan and measurements can be used from a browser too.
 */
export default function RoomScanSection({ project, roomName }) {
  const queryClient = useQueryClient();
  const [openScan, setOpenScan] = useState(null);

  const jobId = project?.id || "";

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

  return (
    <div className="space-y-2">
      <RoomScanActions
        project={project}
        roomName={roomName}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["roomScans", jobId, roomName] })}
      />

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