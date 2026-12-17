import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import MarkedSpotPanel from "@/components/production/room-workspace/MarkedSpotPanel";
import useOnsitePhotoOverlay from "@/components/production/room-workspace/useOnsitePhotoOverlay";
import { spotKeyForMark } from "@/lib/onsitePhotoLinks";
import useTaskCompletion from "./useTaskCompletion";

// The marked spot panel sits beside the photo on desktop and iPad landscape, and
// becomes a bottom sheet on a phone or in iPad portrait.
function useWideLayout() {
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (event) => setWide(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return wide;
}

/**
 * The Marked spot panel for one picture task: the same panel the room view uses,
 * opened on the task's own spot so its note and its card are right there, with the
 * task's own actions kept above it.
 */
export default function TaskSpotPanel({
  task,
  user,
  photoId,
  photoName,
  spotKey = "",
  open = true,
  onClose,
  onBack,
}) {
  const wide = useWideLayout();
  const { done, saving, error, toggle } = useTaskCompletion(task, user);
  const overlayQuery = useOnsitePhotoOverlay(photoId);
  const overlay = overlayQuery.data?.overlay || [];
  const links = overlayQuery.data?.links || [];
  // The card this spot points at, resolved from the photo's own saved markup.
  const markIndex = overlay.findIndex((mark) => spotKeyForMark(mark) === spotKey);
  const link = spotKey && markIndex >= 0 ? links.find((row) => row.index === markIndex) || null : null;

  if (!photoId) return null;

  const toolbar = (
    <div className="sticky top-0 z-10 flex flex-shrink-0 flex-col gap-1 border-b border-slate-200 bg-white px-2 py-1.5">
      <div className="flex items-center gap-1.5">
        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-900">{task?.title || "Task"}</p>
        <Button size="sm" onClick={toggle} disabled={saving} className="h-8 gap-1 px-2 text-[11px]">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          {done ? "Reopen" : "Mark as done"}
        </Button>
        <Button size="sm" variant="outline" onClick={onBack} className="h-8 px-2 text-[11px]">
          Back to Tasks
        </Button>
      </div>
      {error && <p role="alert" className="text-[11px] text-red-600">{error}</p>}
    </div>
  );

  const panel = (className, notesClassName) => (
    <MarkedSpotPanel
      className={className}
      toolbar={toolbar}
      onClose={onClose}
      photoId={photoId}
      photoName={photoName}
      spotKey={spotKey}
      link={link}
      currentUser={user}
      onChanged={() => overlayQuery.refetch()}
      notesClassName={notesClassName}
    />
  );

  if (!open) return null;

  if (wide) {
    return panel("h-full w-full lg:w-[380px] lg:flex-shrink-0", "min-h-[280px] flex-1");
  }

  return createPortal(
    <div className="fixed inset-x-0 bottom-0 z-[145] px-1 pb-1">
      {panel("max-h-[85vh] w-full", "h-[320px] min-h-[240px] flex-shrink-0")}
    </div>,
    document.body
  );
}