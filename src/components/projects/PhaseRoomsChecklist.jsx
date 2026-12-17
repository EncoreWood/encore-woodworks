import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { Check, Loader2 } from "lucide-react";

/**
 * Tick-off list of a project's rooms for one timeline phase (Install today,
 * Prep or Production later by passing a different phase).
 *
 * Writes the room's shared `completed` flag straight onto the Project record,
 * preserving every other field on each room object, so the project's room cards
 * and the Room Workspace read exactly the same value. Room completion is kept
 * separate from the room's own task checklist (room_tasks).
 */
export default function PhaseRoomsChecklist({ project, rooms = [], phase, onPhaseComplete, onPhaseReopen }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);

  const total = rooms.length;
  const done = rooms.filter(r => r.completed).length;
  const allDone = total > 0 && done === total;
  const phaseComplete = phase?.is_completed === true;
  const phaseName = phase?.event_name || "Install";

  const saveRooms = async (nextRooms) => {
    if (!project?.id || busyRef.current) return false;
    busyRef.current = true;
    setSaving(true);
    try {
      await base44.entities.Project.update(project.id, { rooms: nextRooms });
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      return true;
    } catch (err) {
      console.error("Failed to save room completion:", err);
      toast({ title: "Could not save room", description: err?.message || "Please try again.", variant: "destructive" });
      return false;
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const setRoom = async (index, value) => {
    const stamp = new Date().toISOString();
    const next = rooms.map((room, i) =>
      i === index ? { ...room, completed: value, completed_at: value ? stamp : "" } : room
    );
    const ok = await saveRooms(next);
    // Unticking a room must not leave the phase sitting at complete.
    if (ok && !value && phaseComplete) await onPhaseReopen?.();
  };

  const setAll = async (value) => {
    const stamp = new Date().toISOString();
    const next = rooms.map(room => ({ ...room, completed: value, completed_at: value ? stamp : "" }));
    const ok = await saveRooms(next);
    if (ok && !value && phaseComplete) await onPhaseReopen?.();
  };

  const markPhaseComplete = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    try {
      await onPhaseComplete?.();
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2">
      <div className="flex items-center justify-between gap-2 px-1 pb-2 flex-wrap">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-700">Rooms</p>
          {total > 0 && (
            <p className="text-[11px] text-slate-500">{done} of {total} rooms installed</p>
          )}
        </div>
        {total > 0 && (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 px-2 text-xs text-teal-700 hover:bg-teal-50"
              disabled={saving || allDone}
              onClick={() => setAll(true)}
            >
              <Check className="w-3.5 h-3.5" /> All rooms
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 px-2 text-xs text-slate-500 hover:bg-slate-100"
              disabled={saving || done === 0}
              onClick={() => setAll(false)}
            >
              Clear all
            </Button>
          </div>
        )}
      </div>

      {total === 0 ? (
        <p className="px-1 pb-2 text-xs text-slate-400">No rooms on this project yet</p>
      ) : (
        <div className="space-y-1">
          {rooms.map((room, idx) => (
            <button
              type="button"
              key={room.id || room.room_name || idx}
              onClick={() => setRoom(idx, !room.completed)}
              disabled={saving}
              aria-pressed={!!room.completed}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2 min-h-[44px] text-left transition-colors disabled:opacity-60",
                room.completed ? "bg-emerald-50 hover:bg-emerald-100" : "bg-slate-50 hover:bg-slate-100"
              )}
            >
              <span
                className={cn(
                  "flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border",
                  room.completed ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-300 bg-white"
                )}
              >
                {room.completed && <Check className="w-3.5 h-3.5" />}
              </span>
              <span className={cn("flex-1 truncate text-sm", room.completed ? "text-emerald-800" : "text-slate-700")}>
                {room.room_name || `Room ${idx + 1}`}
              </span>
              {room.completed && room.completed_at && (
                <span className="text-[10px] text-slate-400 flex-shrink-0">{format(new Date(room.completed_at), "M/d")}</span>
              )}
            </button>
          ))}
        </div>
      )}

      {allDone && !phaseComplete && onPhaseComplete && (
        <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 p-2">
          <p className="text-xs text-emerald-800">All {total} rooms are installed.</p>
          <Button
            type="button"
            size="sm"
            className="mt-2 w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-700"
            disabled={saving}
            onClick={markPhaseComplete}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Mark {phaseName} complete
          </Button>
        </div>
      )}

      {phaseComplete && total > 0 && (
        <p className="mt-2 px-1 text-[11px] text-emerald-700">
          {phaseName} marked complete. Untick a room to reopen it.
        </p>
      )}
    </div>
  );
}