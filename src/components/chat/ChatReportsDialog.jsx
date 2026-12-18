import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Flag, Trash2, Check, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STATUS_STYLES = {
  open: "bg-amber-100 text-amber-800",
  reviewed: "bg-green-100 text-green-800",
  dismissed: "bg-slate-100 text-slate-600",
};

/** Admin view of every reported message, newest first. */
export default function ChatReportsDialog({ open, onOpenChange }) {
  const queryClient = useQueryClient();

  const { data: reports = [] } = useQuery({
    queryKey: ["chatReports"],
    queryFn: () => base44.entities.ChatReport.list("-created_date"),
    enabled: open,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["chatReports"] });
    queryClient.invalidateQueries({ queryKey: ["chatReportsOpenCount"] });
  };

  const setStatus = useMutation({
    mutationFn: ({ id, status }) => base44.entities.ChatReport.update(id, { status }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id) => base44.entities.ChatReport.delete(id),
    onSuccess: refresh,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Reported messages</DialogTitle>
          <DialogDescription>
            What your team flagged in chat. Only admins see these.
          </DialogDescription>
        </DialogHeader>

        {reports.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">No reports yet.</p>
        ) : (
          <div className="space-y-2">
            {reports.map((report) => (
              <div key={report.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <Flag className="w-3.5 h-3.5 text-red-500 mt-0.5 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {report.message_author || "Unknown"} · {report.reason}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {report.room_name || "Chat"} · reported by {report.reporter_name || report.reporter_email} ·{" "}
                      {report.created_date ? new Date(report.created_date).toLocaleDateString() : ""}
                    </p>
                  </div>
                  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize", STATUS_STYLES[report.status] || STATUS_STYLES.open)}>
                    {report.status || "open"}
                  </span>
                </div>

                {report.message_text && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
                    {report.message_text}
                  </div>
                )}
                {report.details && (
                  <p className="text-xs text-slate-600"><span className="font-semibold">Note:</span> {report.details}</p>
                )}

                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStatus.mutate({ id: report.id, status: "reviewed" })}
                    className="h-7 px-2 text-xs text-green-700 hover:bg-green-50"
                  >
                    <Check className="w-3 h-3 mr-1" />Reviewed
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStatus.mutate({ id: report.id, status: "dismissed" })}
                    className="h-7 px-2 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    <X className="w-3 h-3 mr-1" />Dismiss
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => remove.mutate(report.id)}
                    className="h-7 px-2 text-xs text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}