import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PackageX, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import MissingItemEditDialog from "@/components/production/MissingItemEditDialog";
import PickupItemForm from "./PickupItemForm";
import PickupItemEditDialog from "./PickupItemEditDialog";
import RoomPickupMissingCard from "./RoomPickupMissingCard";
import RoomPhotosNotes from "./RoomPhotosNotes";
import useRoomPickupItems from "./useRoomPickupItems";
import { partitionUnified } from "@/lib/pickupMissingModel";
import { computeTotalPoints } from "@/lib/cardPoints";
import { sendPickupToProduction, takePickupOutOfProduction } from "@/lib/sendPickupToProduction";
import useRoomOnsiteImages from "@/components/production/room-workspace/useRoomOnsiteImages";
import OnsiteImageViewer from "@/components/production/room-workspace/OnsiteImageViewer";
import MissingItemCardViewerDialog from "@/components/production/MissingItemCardViewerDialog";
import usePickupMissingStatus from "@/components/missing/usePickupMissingStatus";

/**
 * One room's Pickup / Missing items — the body shared by the room's dialog and
 * the inline tab in the Room Workspace.
 *
 * It shows the same work as Shop Production → Missing (missing records plus the
 * room's pickup records), rendered with the same card, the same status control
 * and the same linked-card chip. Status changes go through the one shared write
 * path, so a change here is the change seen there. Reads and writes the existing
 * PickupItem / MissingItem records either way; nothing is copied or migrated.
 *
 * Open items sit on top and resolved ones are grouped at the bottom.
 */
export default function RoomPickupMissingPanel({ project, roomName, showPhotosTab = true }) {
  const { unified, openCount, cardsById, invalidate } = useRoomPickupItems(project, roomName);
  const { updateStatus, busyKey, canEdit } = usePickupMissingStatus();
  const { data: onsiteData } = useRoomOnsiteImages(project?.id, roomName);
  const onsiteImages = onsiteData?.photos || [];
  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState("items");
  // Embedded in the Room Workspace the room's photos and notes already live in
  // Room Info → Onsite Images, so the panel shows only the item list there.
  // The standalone room dialog keeps its Photos & Notes tab.
  const activeTab = showPhotosTab ? tab : "items";
  const [viewer, setViewer] = useState(null);
  // Position of the open photo in this room's list, so the viewer can step to the
  // one before and after it.
  const viewerIndex = viewer ? onsiteImages.findIndex((img) => img.id === viewer.id) : -1;
  const [viewCardId, setViewCardId] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const { open, resolved } = partitionUnified(unified);

  // Pickup records only: a missing item's card already exists and is managed from
  // the Missing list, so sending one from here would create a second card.
  const sendToProduction = async (item, stage = "cut") => {
    if (item._source !== "pickup") return;
    // One shared sender, so the card a room creates starts in the stage chosen on
    // its own dropdown and is built exactly like the Pickup list's card.
    await sendPickupToProduction(item.source_record || item, stage);
    invalidate();
  };

  // The way back out: the card this item created is removed and the item is left
  // staged, ready to be sent again to a different stage.
  const takeOutOfProduction = async (item) => {
    if (item._source !== "pickup") return;
    if (
      !window.confirm(
        "Take this item out of production? The card created for it is removed and the item goes back to not sent."
      )
    )
      return;
    await takePickupOutOfProduction(item.source_record || item);
    invalidate();
  };

  const remove = (item) => {
    if (!window.confirm("Delete this item?")) return;
    const entity = item._source === "missing" ? base44.entities.MissingItem : base44.entities.PickupItem;
    entity.delete(item.id).then(invalidate);
  };

  // Edit writes only this record's own fields (name, quantity/sizes, material,
  // finish, notes). Its card link, its status and the card's stage are untouched.
  // The write goes through the server capability, which re-checks the caller and
  // the item's own project/room before saving anything.
  const saveEdit = async (source, record, payload) => {
    setSavingEdit(true);
    try {
      const { data } = await base44.functions.invoke("editPickupMissingItem", {
        action: "save_details",
        source,
        item_id: record.id,
        patch: payload,
      });
      if (data?.result !== "updated") throw new Error(data?.error || "Save failed");
      toast.success(source === "missing" ? "Missing item updated ✓" : "Pickup item updated ✓");
      setEditingItem(null);
      invalidate();
    } catch (err) {
      console.error("Failed to update item:", err);
      toast.error(err?.response?.data?.error || "Save failed — nothing was changed. Try again.");
    } finally {
      setSavingEdit(false);
    }
  };

  const linkedPhotos = (itemId) =>
    onsiteImages.filter(img => (img.linked_items || []).some(l => l.item_id === itemId));

  const renderCard = (item) => (
    <RoomPickupMissingCard
      key={item.key}
      item={item}
      linkedCard={cardsById.get(item.linked_card_id)}
      photos={linkedPhotos(item.id)}
      canEdit={canEdit}
      busy={busyKey === item.key}
      onStatus={updateStatus}
      onSendToProduction={sendToProduction}
      onTakeOutOfProduction={takeOutOfProduction}
      onDelete={remove}
      onOpenPhoto={setViewer}
      onViewCard={setViewCardId}
      onEdit={setEditingItem}
    />
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Embedded in the room workspace the room name is already in the header above,
          so the repeated heading goes away and only the count and Add stay */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1 pr-9 flex-shrink-0">
        {showPhotosTab ? (
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">Pickup / Missing</p>
            <p className="text-[11px] text-slate-500 truncate">
              <span className="text-slate-400">{project.project_name} /</span> {roomName} · {openCount} open · {unified.length} total
            </p>
          </div>
        ) : (
          <p className="truncate text-[11px] font-medium text-slate-500">
            {openCount} open · {unified.length} total
          </p>
        )}
        {activeTab === "items" && (
          <Button
            className="bg-amber-600 hover:bg-amber-700 gap-1 h-8 flex-shrink-0 px-2.5 text-[11px] sm:h-11 sm:px-3 sm:text-xs"
            onClick={() => setShowForm(true)}
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        )}
      </div>

      {showPhotosTab && (
        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit flex-shrink-0 mx-3 mt-2">
          <button
            type="button"
            onClick={() => setTab("items")}
            className={cn(
              "px-3 py-1 text-xs font-medium rounded-md transition-colors",
              activeTab === "items" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            )}
          >
            Items ({unified.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("photos")}
            className={cn(
              "px-3 py-1 text-xs font-medium rounded-md transition-colors",
              activeTab === "photos" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            )}
          >
            Photos &amp; Notes
          </button>
        </div>
      )}

      {activeTab === "photos" ? (
        <div className="flex-1 overflow-y-auto p-3">
          <RoomPhotosNotes project={project} roomName={roomName} />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3">
          {unified.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
              <PackageX className="w-10 h-10 mb-3 opacity-40" />
              <p className="text-sm">No pickup/missing items for this room yet.</p>
              <Button size="sm" variant="outline" className="mt-4" onClick={() => setShowForm(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add first item
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {open.map(renderCard)}
              {resolved.length > 0 && (
                <div className="flex items-center gap-2 pt-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Resolved</span>
                  <span className="h-px flex-1 bg-slate-200" />
                  <span className="text-[10px] text-slate-400">{resolved.length}</span>
                </div>
              )}
              {resolved.map(renderCard)}
            </div>
          )}
        </div>
      )}

      <PickupItemForm
        open={showForm}
        onOpenChange={setShowForm}
        onSubmit={(data) => {
          const { linkToProduction, productionStage, ...itemData } = data;
          const payload = {
            ...itemData,
            project_id: project.id,
            project_name: project.project_name,
            room_name: data.room_name || roomName,
            source: "project",
          };
          base44.entities.PickupItem.create(payload).then(async (created) => {
            if (linkToProduction) {
              const prod = await base44.entities.ProductionItem.create({
                name: payload.title, type: "pickup", stage: productionStage || "cut",
                project_id: project.id, project_name: project.project_name,
                room_name: roomName, notes: payload.notes || "", priority: payload.priority || "medium",
                files: payload.files || [], sketch_url: payload.sketch_url || null,
                pts: payload.pts || undefined, pickup_item_id: created.id,
                total_points: computeTotalPoints({ files: payload.files, pts: payload.pts }),
              });
              await base44.entities.PickupItem.update(created.id, { production_item_id: prod.id, production_stage: productionStage || "cut" });
            }
            invalidate();
            setShowForm(false);
          });
        }}
        projectId={project.id}
        projectName={project.project_name}
        rooms={[{ room_name: roomName }]}
        isLoading={false}
      />

      {viewer && (
        <OnsiteImageViewer
          image={viewer}
          project={project}
          roomName={roomName}
          onClose={() => setViewer(null)}
          onPrev={viewerIndex > 0 ? () => setViewer(onsiteImages[viewerIndex - 1]) : null}
          onNext={viewerIndex >= 0 && viewerIndex < onsiteImages.length - 1 ? () => setViewer(onsiteImages[viewerIndex + 1]) : null}
        />
      )}
      <MissingItemCardViewerDialog cardId={viewCardId} onClose={() => setViewCardId(null)} />
      <MissingItemEditDialog
        item={editingItem?._source === "missing" ? editingItem.source_record : null}
        open={editingItem?._source === "missing"}
        onClose={() => setEditingItem(null)}
        onSave={(record, payload) => saveEdit("missing", record, payload)}
        saving={savingEdit}
      />
      <PickupItemEditDialog
        item={editingItem?._source === "pickup" ? editingItem.source_record : null}
        open={editingItem?._source === "pickup"}
        onClose={() => setEditingItem(null)}
        onSave={(record, payload) => saveEdit("pickup", record, payload)}
        saving={savingEdit}
      />
    </div>
  );
}