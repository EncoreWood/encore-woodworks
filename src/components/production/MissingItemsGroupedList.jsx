import { useMemo } from "react";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { cn } from "@/lib/utils";
import MissingItemRow from "./MissingItemRow";
import CabinetGroupCard from "./CabinetGroupCard";
import { groupByCabinet } from "./cabinetGrouping";

/**
 * Groups the shared Pickup / Missing entries by job (project) then room, with
 * collapsible sections.
 * expandedJobs: Set of job keys, expandedRooms: Set of "job||room" keys.
 * Each header carries one terse count — the per-room percentage bars were removed
 * so the list stays scannable.
 */
export default function MissingItemsGroupedList({ items, cardById, projects, canEdit, isAdmin, updating, onStatus, onSendToProduction, onBackToOpen, sending, onViewCard, onEdit, onMoveStage, expandedJobs, expandedRooms, onToggleJob, onToggleRoom, countsByJob }) {
  const grouped = useMemo(() => {
    const jobs = new Map();
    for (const item of items) {
      const jobKey = item.project_name || "No Job";
      const roomKey = item.room_name || "No Room";
      if (!jobs.has(jobKey)) jobs.set(jobKey, new Map());
      const rooms = jobs.get(jobKey);
      if (!rooms.has(roomKey)) rooms.set(roomKey, []);
      rooms.get(roomKey).push(item);
    }
    // Cluster items that belong to the same production card next to each other
    for (const rooms of jobs.values()) {
      for (const [roomKey, list] of rooms) {
        const byCard = new Map();
        const unlinked = [];
        for (const item of list) {
          const key = item.production_item_id || item.production_item_name;
          if (key) {
            if (!byCard.has(key)) byCard.set(key, []);
            byCard.get(key).push(item);
          } else {
            unlinked.push(item);
          }
        }
        rooms.set(roomKey, [...byCard.values()].flat().concat(unlinked));
      }
    }
    return jobs;
  }, [items]);

  return (
    <div className="space-y-4">
      {[...grouped.entries()].map(([jobName, rooms]) => {
        const jobCollapsed = !expandedJobs.has(jobName);
        const jobCount = [...rooms.values()].reduce((s, list) => s + list.length, 0);
        return (
          <div key={jobName} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {/* Job header */}
            <div className="w-full px-3 py-2.5 sm:px-4 flex items-center gap-2 bg-slate-50 hover:bg-slate-100 transition-colors">
              <button
                type="button"
                onClick={() => onToggleJob(jobName)}
                className="flex items-center gap-2 flex-1 min-w-0 text-left"
                aria-expanded={!jobCollapsed}
              >
                {jobCollapsed ? <ChevronRight className="w-4 h-4 flex-shrink-0 text-slate-500" /> : <ChevronDown className="w-4 h-4 flex-shrink-0 text-slate-500" />}
                <span className="text-sm font-bold text-slate-800 break-words">{jobName}</span>
                {(() => {
                  const counts = countsByJob?.get(jobName);
                  if (!counts) {
                    return (
                      <span className="flex-shrink-0 text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-full px-2 py-0.5">{jobCount}</span>
                    );
                  }
                  return (
                    <span className="flex-shrink-0 text-xs font-medium bg-white border border-slate-200 rounded-full px-2 py-0.5">
                      {counts.active > 0
                        ? <span className="text-red-600 font-bold">{counts.active} active</span>
                        : <span className="text-green-600 font-semibold">0 active</span>}
                      <span className="text-slate-400"> / {counts.total}</span>
                    </span>
                  );
                })()}
              </button>
              {(() => {
                const project = (projects || []).find(p => p.project_name === jobName);
                if (!project) return null;
                return (
                  <Link
                    to={`${createPageUrl("ProjectDetails")}?id=${project.id}`}
                    className="flex-shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-800 transition-colors"
                    title="Open this project"
                  >
                    Project
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                );
              })()}
            </div>

            {!jobCollapsed && (
              <div>
                {[...rooms.entries()].map(([roomName, roomItems]) => {
                  const roomCollapsed = !expandedRooms.has(`${jobName}||${roomName}`);
                  const openCount = roomItems.filter(i => !i.resolved).length;
                  // One card per confidently identified cabinet; records with no usable
                  // cabinet label are kept apart, never folded into a named cabinet.
                  const cabinetGroups = groupByCabinet(roomItems);
                  const onlyUnrecorded = cabinetGroups.length === 1 && cabinetGroups[0].isUnassigned;
                  const renderRow = (item) => (
                    <MissingItemRow
                      key={item.key || item.id}
                      item={item}
                      card={cardById?.get(item.production_item_id)}
                      missingCard={cardById?.get(item.missing_card_id)}
                      canEdit={canEdit}
                      isAdmin={isAdmin}
                      updating={updating}
                      onStatus={onStatus}
                      onSendToProduction={onSendToProduction}
                      onBackToOpen={onBackToOpen}
                      sending={sending}
                      onViewCard={onViewCard}
                      onEdit={onEdit}
                      onMoveStage={onMoveStage}
                      showCabinet={false}
                    />
                  );
                  return (
                    <div key={roomName} className={cn(roomItems.length > 0 && "border-t border-slate-100")}>
                      {/* Room header — one count, no percentage bars */}
                      <button
                        type="button"
                        onClick={() => onToggleRoom(jobName, roomName)}
                        className="w-full px-3 py-2 sm:px-4 flex items-center gap-2 bg-slate-50/50 hover:bg-slate-100/60 transition-colors text-left"
                        aria-expanded={!roomCollapsed}
                      >
                        {roomCollapsed ? <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />}
                        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide break-words">{roomName}</span>
                        <span className="ml-auto flex-shrink-0 text-[11px] font-medium text-slate-500">
                          {openCount} active<span className="text-slate-400"> / {roomItems.length}</span>
                        </span>
                      </button>

                      {!roomCollapsed && (
                        <div className="space-y-2 bg-slate-50/60 p-2 sm:p-3">
                          {onlyUnrecorded ? (
                            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                              <div className="divide-y divide-slate-100">{roomItems.map(renderRow)}</div>
                            </div>
                          ) : (
                            cabinetGroups.map(group => (
                              <CabinetGroupCard
                                key={group.key}
                                label={group.label}
                                active={group.active}
                                total={group.total}
                                isUnassigned={!!group.isUnassigned}
                              >
                                {group.items.map(renderRow)}
                              </CabinetGroupCard>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}