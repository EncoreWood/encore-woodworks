import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PackageX, Plus, ArrowRight, Trash2, Factory } from "lucide-react";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import PickupItemForm from "./PickupItemForm";
import RoomPhotosNotes from "./RoomPhotosNotes";
import useRoomPickupItems from "./useRoomPickupItems";
import { STAGE_COLORS, STAGE_LABELS, STAGE_ORDER, stageToMissingStatus } from "./pickupStages";
import { computeTotalPoints } from "@/lib/cardPoints";
import useRoomOnsiteImages from "@/components/production/room-workspace/useRoomOnsiteImages";
import OnsitePhoto from "@/components/production/room-workspace/OnsitePhoto";
import OnsiteImageViewer from "@/components/production/room-workspace/OnsiteImageViewer";

/**
 * One room's Pickup / Missing items — the body shared by the room's dialog and
 * the inline tab in the Room Workspace. Reads and writes the same PickupItem and
 * MissingItem records either way, so counts and edits always agree.
 */
export default function RoomPickupMissingPanel({ project, roomName }) {
  const { unified, openCount, invalidate } = useRoomPickupItems(project, roomName);
  const { data: onsiteData } = useRoomOnsiteImages(project?.id, roomName);
  const onsiteImages = onsiteData?.photos || [];
  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState("items");
  const [viewer, setViewer] = useState(null);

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
              {unified.map(item => {
                const photos = linkedPhotos(item.id);
                return (
                  <div
                    key={item._source + item.id}
                    className={cn(
                      "flex flex-wrap items-center gap-2 p-3 rounded-lg border border-slate-200 bg-white",
                      item.stage === "resolved" && "opacity-50"
                    )}
                  >
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-sm font-medium text-slate-900 truncate", item.stage === "resolved" && "line-through")}>
                        {item.title}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <Badge variant="outline" className="text-xs capitalize">{item.type}</Badge>
                        {item.reported_by && <span className="text-xs text-slate-400">by {item.reported_by}</span>}
                        {item.production_item_id && (
                          <Link to={createPageUrl("ShopProduction")}>
                            <Badge variant="outline" className="text-xs text-blue-700 bg-blue-50 border-blue-200 gap-1 cursor-pointer hover:opacity-80">
                              <Factory className="w-2.5 h-2.5" /> In Production
                            </Badge>
                          </Link>
                        )}
                      </div>
                      {item.notes && <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{item.notes}</p>}
                      {photos.length > 0 && (
                        <div className="flex items-center gap-1 mt-1.5">
                          {photos.slice(0, 3).map(photo => (
                            <button
                              key={photo.id}
                              type="button"
                              onClick={() => setViewer(photo)}
                              className="flex-shrink-0"
                              title="Open onsite photo"
                            >
                              <OnsitePhoto
                                photoId={photo.id}
                                alt={photo.caption || "Onsite photo"}
                                className="w-9 h-9 rounded-md object-cover border border-slate-200 bg-slate-100"
                              />
                            </button>
                          ))}
                          {photos.length > 3 && (
                            <span className="text-[10px] text-slate-400">+{photos.length - 3}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => cycleStage(item)}
                      title="Click to advance stage"
                      className={cn(
                        "text-xs font-semibold border rounded-full px-2 py-0.5 transition-all hover:opacity-80",
                        STAGE_COLORS[item.stage] || STAGE_COLORS.open
                      )}
                    >
                      {STAGE_LABELS[item.stage] || item.stage}
                    </button>

                    {!item.production_item_id && item.stage !== "resolved" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs text-green-700 border-green-200 hover:bg-green-50 gap-1"
                        onClick={() => sendToProduction(item)}
                        title="Send to shop production queue so it can be built/cut"
                      >
                        <ArrowRight className="w-3 h-3" /> Send to Production
                      </Button>
                    )}

                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-red-500 hover:text-red-700"
                      onClick={() => remove(item)}
                      title="Delete"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                );
              })}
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