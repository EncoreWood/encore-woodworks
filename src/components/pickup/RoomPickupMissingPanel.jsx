import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PackageX, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { base44 } from "@/api/base44Client";
import PickupItemForm from "./PickupItemForm";
import PickupItemRow from "./PickupItemRow";
import RoomPhotosNotes from "./RoomPhotosNotes";
import useRoomPickupItems from "./useRoomPickupItems";
import { STAGE_ORDER, partitionItems, stageToMissingStatus } from "./pickupStages";
import { computeTotalPoints } from "@/lib/cardPoints";
import useRoomOnsiteImages from "@/components/production/room-workspace/useRoomOnsiteImages";
import OnsiteImageViewer from "@/components/production/room-workspace/OnsiteImageViewer";

/**
 * One room's Pickup / Missing items — the body shared by the room's dialog and
 * the inline tab in the Room Workspace. Reads and writes the same PickupItem and
 * MissingItem records either way, so counts and edits always agree.
 *
 * Open items sit on top and resolved ones are grouped at the bottom, both in the
 * order they came in. The same predicate drives the counts, so a status change
 * moves an item between the groups as soon as the update is confirmed.
 */
export default function RoomPickupMissingPanel({ project, roomName }) {
  const { unified, openCount, invalidate } = useRoomPickupItems(project, roomName);
  const { data: onsiteData } = useRoomOnsiteImages(project?.id, roomName);
  const onsiteImages = onsiteData?.photos || [];
  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState("items");
  const [viewer, setViewer] = useState(null);

  const { open, resolved } = partitionItems(unified);

  const cycleStage = (item) => {
    const idx = STAGE_ORDER.indexOf(item.stage);
    const next = STAGE_ORDER[(idx + 1) % STAGE_ORDER.length];
    if (item._source === "missing") {
      base44.entities.MissingItem.update(item.id, { status: stageToMissingStatus[next] }).then(invalidate);
    } else {
      const newStatus = next === "resolved" ? "resolved" : next === "open" ? "open" : "in_progress";
      base44.entities.PickupItem.update(item.id, { stage: next, status: newStatus }).then(invalidate);
    }
  };

  const sendToProduction = async (item) => {
    const prod = await base44.entities.ProductionItem.create({
      name: item.title,
      type: "pickup",
      stage: "cut",
      project_id: item.project_id,
      project_name: item.project_name,
      room_name: item.room_name || "",
      notes: item.notes || "",
      priority: item.priority || "medium",
      files: item.files || [],
      sketch_url: item.sketch_url || null,
      pts: item.pts || undefined,
      total_points: computeTotalPoints({ files: item.files, pts: item.pts }),
    });
    if (item._source === "missing") {
      await base44.entities.MissingItem.update(item.id, { production_item_id: prod.id, production_stage: "cut" });
    } else {
      await base44.entities.PickupItem.update(item.id, { production_item_id: prod.id, production_stage: "cut" });
    }
    invalidate();
  };

  const remove = (item) => {
    if (!window.confirm("Delete this item?")) return;
    if (item._source === "missing") base44.entities.MissingItem.delete(item.id).then(invalidate);
    else base44.entities.PickupItem.delete(item.id).then(invalidate);
  };

  const linkedPhotos = (itemId) =>
    onsiteImages.filter(img => (img.linked_items || []).some(l => l.item_id === itemId));

  const renderRow = (item) => (
    <PickupItemRow
      key={item._source + item.id}
      item={item}
      photos={linkedPhotos(item.id)}
      onAdvance={cycleStage}
      onSendToProduction={sendToProduction}
      onDelete={remove}
      onOpenPhoto={setViewer}
    />
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 pl-3 pr-9 py-2 border-b border-slate-200 bg-slate-50 flex-shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 truncate">Pickup / Missing</p>
          <p className="text-[11px] text-slate-500 truncate">
            <span className="text-slate-400">{project.project_name} /</span> {roomName} · {openCount} open · {unified.length} total
          </p>
        </div>
        {tab === "items" && (
          <Button size="sm" className="bg-amber-600 hover:bg-amber-700 gap-1.5 h-7 text-xs" onClick={() => setShowForm(true)}>
            <Plus className="w-3.5 h-3.5" /> Add Item
          </Button>
        )}
      </div>

      <div className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit flex-shrink-0 mx-3 mt-2">
        <button
          type="button"
          onClick={() => setTab("items")}
          className={cn(
            "px-3 py-1 text-xs font-medium rounded-md transition-colors",
            tab === "items" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          Items ({unified.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("photos")}
          className={cn(
            "px-3 py-1 text-xs font-medium rounded-md transition-colors",
            tab === "photos" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          Photos &amp; Notes
        </button>
      </div>

      {tab === "photos" ? (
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
              {open.map(renderRow)}
              {resolved.length > 0 && (
                <div className="flex items-center gap-2 pt-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Resolved</span>
                  <span className="h-px flex-1 bg-slate-200" />
                  <span className="text-[10px] text-slate-400">{resolved.length}</span>
                </div>
              )}
              {resolved.map(renderRow)}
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
        <OnsiteImageViewer image={viewer} onClose={() => setViewer(null)} />
      )}
    </div>
  );
}