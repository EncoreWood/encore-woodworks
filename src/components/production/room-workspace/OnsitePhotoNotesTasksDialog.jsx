import { createPortal } from "react-dom";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";

/**
 * The notes and tasks panel on its own, as a modal, for callers that show it
 * without the photo. The full-size onsite viewer renders the same panel in its
 * own pane beside the picture instead, so there is one implementation of the
 * content and never two of them on screen at once.
 */
export default function OnsitePhotoNotesTasksDialog({ image, onClose, onChanged, currentUser }) {
  if (!image) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-slate-950/80 flex items-end sm:items-center justify-center sm:p-3"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-xl bg-white overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <OnsitePhotoNotesTasksPanel
          image={image}
          currentUser={currentUser}
          onChanged={onChanged}
          onClose={onClose}
        />
      </div>
    </div>,
    document.body
  );
}