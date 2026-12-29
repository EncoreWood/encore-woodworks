import { AlertTriangle, ChevronsRight, FileText, Home, Palette, X } from "lucide-react";
import { cn } from "@/lib/utils";
import useRoomPanelData from "./room-panel/useRoomPanelData";
import RoomSelectionsSection from "./room-panel/RoomSelectionsSection";
import RoomItemsSection from "./room-panel/RoomItemsSection";
import RoomAttachmentsSection from "./room-panel/RoomAttachmentsSection";
import RoomStaffNotes from "./room-panel/RoomStaffNotes";

function Section({ icon: Icon, title, count, children }) {
  return (
    <section>
      <div className="mb-1.5 flex items-center gap-1.5">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
          <Icon className="h-3 w-3" /> {title}
        </p>
        {count > 0 && (
          <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-semibold text-slate-400">{count}</span>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * The room side panel of the 3D viewer: shown in the cabinet panel's place
 * whenever no cabinet is picked. Selections, the room's cabinet tasks and
 * missing / pickup items, its files and images, and its internal notes.
 */
export default function RoomSidePanel({
  projectId,
  projectName,
  roomName,
  links,
  cardsById,
  isPhone,
  onSelectCabinet,
  onClose,
}) {
  const { project, room, roomFiles, missingItems, pickupItems, cabinetNotes } = useRoomPanelData({
    projectId,
    roomName,
    links,
  });

  return (
    <aside
      className={cn(
        "absolute left-0 right-0 bottom-0 top-auto z-40 flex max-h-[72%] flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl",
        "md:left-auto md:right-0 md:top-0 md:max-h-none md:w-[360px] md:rounded-none md:border-l md:border-t-0"
      )}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2.5">
        <Home className="h-4 w-4 flex-shrink-0 text-violet-500" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Room</p>
          <p className="truncate text-sm font-semibold text-slate-900">{roomName}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          title={isPhone ? "Close" : "Collapse the room panel"}
          className="flex min-h-[36px] min-w-[36px] touch-manipulation items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          {isPhone ? <X className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
        </button>
      </div>

      <div
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3"
        style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}
      >
        <Section icon={Palette} title="Room selections">
          <RoomSelectionsSection project={project} room={room} roomName={roomName} />
        </Section>

        <Section icon={AlertTriangle} title="Tasks, missing & pickup">
          <RoomItemsSection
            missingItems={missingItems}
            pickupItems={pickupItems}
            cabinetNotes={cabinetNotes}
            links={links}
            cardsById={cardsById}
            onSelectCabinet={onSelectCabinet}
          />
        </Section>

        <Section icon={FileText} title="Files & images">
          <RoomAttachmentsSection
            projectId={projectId}
            projectName={projectName}
            roomName={roomName}
            roomFiles={roomFiles}
            project={project}
          />
        </Section>

        <Section icon={FileText} title="Staff notes">
          <RoomStaffNotes key={roomName} project={project} room={room} roomName={roomName} />
        </Section>
      </div>
    </aside>
  );
}