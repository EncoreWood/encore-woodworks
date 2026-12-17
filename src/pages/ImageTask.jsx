import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isPast, parseISO } from "date-fns";
import { ArrowLeft, CheckCircle2, ImageIcon, Loader2, Lock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import useOnsitePhotoBlob from "@/components/production/room-workspace/useOnsitePhotoBlob";
import { syncImageTaskCompletion } from "@/lib/imageTaskSync";

const TASKS_PAGE = "/MyAssignments";

// A marked spot key ("b:x1,y1,x2,y2", 0-1 of the picture) read back as its box,
// so a task saved without a rect still zooms to the mark it was written on.
function rectFromSpotId(spotId) {
  const match = /^b:([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+)$/.exec(String(spotId || ""));
  if (!match) return null;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1) };
}

/**
 * A task that was written on a jobsite picture, opened on that picture. The photo
 * is zoomed onto the marked spot and the note sits under it, with the way back to
 * the person's task list kept on screen.
 */
export default function ImageTask() {
  const [params] = useSearchParams();
  const taskId = params.get("id") || "";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [natural, setNatural] = useState({ w: 4, h: 3 });

  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => base44.auth.me(),
  });

  const { data: task, isLoading, isError } = useQuery({
    queryKey: ["imageTask", taskId],
    enabled: !!taskId,
    queryFn: () => base44.entities.Task.get(taskId),
    retry: false,
  });

  const photoId = task?.room_file_id || "";
  const { data: photoUrl, isLoading: photoLoading, isError: photoFailed } = useOnsitePhotoBlob(
    photoId,
    ""
  );
  const loadingPicture = !!photoId && photoLoading;

  // Opening the task clears its notice from the bell, so the count drops with it.
  useEffect(() => {
    if (!task?.id || !user?.email) return;
    base44.entities.Notification.updateMany(
      { user_email: user.email, action: `task:${task.id}`, read: false },
      { $set: { read: true } }
    ).catch(() => {});
  }, [task?.id, user?.email]);

  const rect = task?.annotation?.rect || rectFromSpotId(task?.annotation?.spot_id);
  const rx = rect?.x || 0;
  const ry = rect?.y || 0;
  const rw = rect?.w || 0;
  const rh = rect?.h || 0;
  const hasSpot = !!rect;
  const cx = rx + rw / 2;
  const cy = ry + rh / 2;

  // Zoom onto the marked spot and slide it to the middle. A mark saved as a bare
  // point (zero width and height) is zoomed to like any other, and a task with no
  // spot at all just opens the picture at its normal size.
  const zoom = useMemo(() => {
    if (!hasSpot) return { z: 1, tx: 0, ty: 0 };
    const span = Math.max(rw, rh, 0.08);
    const z = Math.min(4, Math.max(1, 0.5 / span));
    return { z, tx: (0.5 - cx) * 100 * z, ty: (0.5 - cy) * 100 * z };
  }, [hasSpot, cx, cy, rw, rh]);

  // A point mark still needs a visible box to show where it is.
  const markW = Math.max(rw, 0.03);
  const markH = Math.max(rh, 0.03);
  const markLeft = cx - markW / 2;
  const markTop = cy - markH / 2;

  const toggle = async () => {
    const completing = task.status !== "completed";
    await base44.entities.Task.update(task.id, {
      status: completing ? "completed" : "todo",
      completed_at: completing ? new Date().toISOString() : "",
      completed_by: completing ? user?.full_name || user?.email || "" : "",
    });
    // The picture's own task is checked off too, so the two never disagree.
    await syncImageTaskCompletion(task, completing).catch(() => {});
    queryClient.invalidateQueries({ queryKey: ["imageTask", taskId] });
    queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
  };

  const back = (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => navigate(TASKS_PAGE)}
      className="gap-1.5 text-slate-700"
    >
      <ArrowLeft className="w-4 h-4" />
      Back to Tasks
    </Button>
  );

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (isError || !task) {
    return (
      <div className="min-h-screen bg-slate-50 p-4">
        <div className="max-w-2xl mx-auto">
          {back}
          <div className="mt-6 text-center text-slate-500">
            <ImageIcon className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="font-medium">This task is no longer on your list.</p>
          </div>
        </div>
      </div>
    );
  }

  const context = [task.project_name, task.room_name].filter(Boolean).join(" · ");
  const done = task.status === "completed";
  const overdue = task.due_date && isPast(parseISO(task.due_date)) && !done;

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-200 px-3 py-2 flex items-center gap-2">
        {back}
        {context && <span className="text-xs text-slate-500 truncate ml-auto">{context}</span>}
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-3">
        <div
          className={
            photoId
              ? "relative overflow-hidden rounded-xl bg-slate-900"
              : "hidden"
          }
          style={{ height: "54vh" }}
        >
          {loadingPicture && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            </div>
          )}

          {photoFailed && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
              <Lock className="w-7 h-7 text-slate-400" />
              <p className="text-sm font-semibold text-slate-200">You need access to this room</p>
              <p className="text-xs text-slate-400">
                Ask your shop admin to give you access to this job's pictures.
              </p>
            </div>
          )}

          {photoUrl && (
            <div
              className="absolute left-0 right-0 top-1/2 -translate-y-1/2"
              style={{ aspectRatio: `${natural.w} / ${natural.h}` }}
            >
              <div
                className="relative w-full h-full transition-transform duration-300"
                style={{ transform: `translate(${zoom.tx}%, ${zoom.ty}%) scale(${zoom.z})` }}
              >
                <img
                  src={photoUrl}
                  alt=""
                  onLoad={(e) =>
                    setNatural({
                      w: e.currentTarget.naturalWidth || 4,
                      h: e.currentTarget.naturalHeight || 3,
                    })
                  }
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {hasSpot && (
                  <span
                    className="pointer-events-none absolute rounded-sm border-2 border-amber-400 bg-amber-300/20 shadow-[0_0_0_3px_rgba(251,191,36,0.3)]"
                    style={{
                      left: `${markLeft * 100}%`,
                      top: `${markTop * 100}%`,
                      width: `${markW * 100}%`,
                      height: `${markH * 100}%`,
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <p className={done ? "text-base font-semibold text-slate-500 line-through" : "text-base font-semibold text-slate-900"}>
            {task.title}
          </p>
          {task.description && (
            <p className="text-sm text-slate-600 whitespace-pre-wrap">{task.description}</p>
          )}
          {context && <p className="text-xs text-slate-500">{context}</p>}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {task.assigned_by_name && (
              <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                Assigned by {task.assigned_by_name}
              </span>
            )}
            {task.due_date && (
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  overdue ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
                }`}
              >
                {overdue && "⚠ "}Due {format(parseISO(task.due_date), "MMM d")}
              </span>
            )}
          </div>

          <Button
            onClick={toggle}
            className={
              done
                ? "w-full mt-2 bg-slate-200 hover:bg-slate-300 text-slate-800 gap-1.5"
                : "w-full mt-2 bg-green-600 hover:bg-green-700 gap-1.5"
            }
          >
            <CheckCircle2 className="w-4 h-4" />
            {done ? "Reopen task" : "Mark as done"}
          </Button>
        </div>
      </div>
    </div>
  );
}