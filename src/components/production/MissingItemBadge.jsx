import { useState, useRef, useLayoutEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { base44 } from "@/api/base44Client";
import { format } from "date-fns";
import { toast } from "sonner";
import { STATUS_CONFIG, STATUS_FLOW, DONE_STATUSES } from "./missingItemStatusConfig";
import { getSizeBreakdown, legacySizeSummary, sizeSummary } from "./missingItemSizes";
import StillMissingDialog from "./StillMissingDialog";
import { Flag } from "lucide-react";

export default function MissingItemBadge({ itemId, currentUser }) {
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState(null); // id of item being updated
  const [flaggedReport, setFlaggedReport] = useState(null);
  const queryClient = useQueryClient();
  const dotRef = useRef(null);
  const popupRef = useRef(null);
  const [anchorRect, setAnchorRect] = useState(null);
  const [popupPos, setPopupPos] = useState(null);

  const POPUP_W = 320; // w-80

  const openPopup = () => {
    // Remember where the badge dot is; the popup is positioned in the viewport
    // (fixed) so scrollable containers can't clip it
    const rect = dotRef.current?.getBoundingClientRect();
    if (rect) setAnchorRect({ left: rect.left, top: rect.top, bottom: rect.bottom });
    setOpen(true);
  };

  const { data: allMissing = [] } = useQuery({
    queryKey: ["missingItems"],
    queryFn: () => base44.entities.MissingItem.list("-reported_at"),
    staleTime: 30_000,
  });

  const cardReports = allMissing.filter(m => m.production_item_id === itemId && !m.archived);
  const activeReports = cardReports.filter(m => !DONE_STATUSES.includes(m.status));

  // Prefer showing the popup below the badge; if it would run off the bottom of
  // the screen, flip it to show above the card instead
  useLayoutEffect(() => {
    if (!open || !anchorRect || !popupRef.current) return;
    const h = popupRef.current.offsetHeight;
    const left = Math.max(8, Math.min(anchorRect.left, window.innerWidth - POPUP_W - 8));
    let top = anchorRect.bottom + 6;
    if (top + h > window.innerHeight - 8) {
      top = Math.max(8, anchorRect.top - h - 6);
    }
    setPopupPos({ left, top });
  }, [open, anchorRect, activeReports.length]);

  if (activeReports.length === 0) return null;

  const hasOpen = activeReports.some(m => m.status === "Open");
  const dotColor = hasOpen ? "bg-red-500 border-red-600" : "bg-yellow-400 border-yellow-500";
  const isAdmin = currentUser?.role === "admin";

  const callUpdateStatus = async (reportId, status) => {
    setUpdating(reportId);
    try {
      const { data } = await base44.functions.invoke("updateMissingItemStatus", {
        missing_item_id: reportId,
        status,
      });
      if (data?.result === "updated") {
        toast.success(`Marked as ${status} ✓`);
        queryClient.invalidateQueries({ queryKey: ["missingItems"] });
      } else {
        toast.error(data?.error || "Update failed");
      }
    } catch (err) {
      console.error("Failed to update missing item status:", err);
      toast.error("Failed to update status");
    } finally {
      setUpdating(null);
    }
  };

  return (
    <div className="relative inline-block" onClick={e => e.stopPropagation()}>
      <button
        ref={dotRef}
        onClick={(e) => { e.stopPropagation(); open ? setOpen(false) : openPopup(); }}
        className={`w-4 h-4 rounded-full border-2 ${dotColor} shadow-sm flex-shrink-0`}
        title={`${activeReports.length} missing item report${activeReports.length !== 1 ? "s" : ""}`}
      />
      {open && (
        <>
          <div
            ref={popupRef}
            className="fixed z-50 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
            style={popupPos ? { left: popupPos.left, top: popupPos.top } : { left: 8, top: 60 }}
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-800">⚠️ Missing Items ({activeReports.length})</span>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600 text-xs">✕</button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
              {activeReports.map(report => {
                const confirmed = JSON.parse(report.confirmed_by || "[]");
                return (
                  <div key={report.id} className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${(STATUS_CONFIG[report.status] || STATUS_CONFIG.Open).color}`}>
                        {(STATUS_CONFIG[report.status] || STATUS_CONFIG.Open).label}
                      </span>
                      {report.room_name && <span className="text-xs text-slate-500">{report.room_name}</span>}
                      {report.cabinet_name && <span className="text-xs text-slate-400">· {report.cabinet_name}</span>}
                      <button
                        onClick={() => setFlaggedReport(report)}
                        className="ml-auto w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                        title="Some are still missing"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-sm font-medium text-slate-800">
                      {report.item_description}
                      {getSizeBreakdown(report) ? (
                        <span className="text-slate-500">{" - "}{sizeSummary(report)}</span>
                      ) : legacySizeSummary(report) ? (
                        <span className="text-slate-500">{" - "}{report.quantity != null ? `Qty ${report.quantity}: ` : ""}{legacySizeSummary(report)}</span>
                      ) : report.quantity != null ? (
                        <span className="font-semibold text-slate-600"> ×{report.quantity}</span>
                      ) : null}
                    </p>
                    {report.description && (
                      <p className="text-xs text-slate-500 mt-0.5">{report.description}</p>
                    )}
                    {(report.material || report.finish) && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        {report.material && <span>🪵 <span className="font-medium">{report.material}</span></span>}
                        {report.material && report.finish && <span className="text-slate-400"> · </span>}
                        {report.finish && <span>🎨 <span className="font-medium">{report.finish}</span></span>}
                      </p>
                    )}
                    <p className="text-xs text-slate-400 mt-1">
                      Reported by <span className="font-medium text-slate-600">{report.reported_by}</span>
                      {report.reported_at && ` on ${format(new Date(report.reported_at), "MMM d")}`}
                    </p>
                    {confirmed.length > 0 && (
                      <p className="text-xs text-blue-600 mt-0.5">✓ Also noticed: {confirmed.join(", ")}</p>
                    )}
                    {report.ordered_by && (
                      <p className="text-xs text-yellow-700 mt-0.5">Ordered by {report.ordered_by} on {report.ordered_date}</p>
                    )}
                    {isAdmin && (
                      <div className="flex gap-1 mt-2 flex-wrap items-center">
                        <Select value={report.status} onValueChange={(v) => callUpdateStatus(report.id, v)}>
                          <SelectTrigger className="h-7 text-xs w-32" disabled={updating === report.id}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_FLOW.map(s => (
                              <SelectItem key={s} value={s} className="text-xs">{(STATUS_CONFIG[s] || STATUS_CONFIG.Open).label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {flaggedReport && (
            <StillMissingDialog
              report={flaggedReport}
              open
              onOpenChange={(o) => { if (!o) setFlaggedReport(null); }}
              onUpdated={() => {
                queryClient.invalidateQueries({ queryKey: ["missingItems"] });
                setFlaggedReport(null);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}