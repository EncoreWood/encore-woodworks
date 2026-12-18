import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, CheckCircle2, AlertCircle, RefreshCw, Search, Archive, Factory, FileText, ChevronDown, ChevronUp, ChevronRight, PenLine, PackageX, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import PickupItemForm from "../components/pickup/PickupItemForm";
import { cn } from "@/lib/utils";
import { getPickupCardStyle } from "@/lib/pickupCardStyle";
import { computeTotalPoints } from "@/lib/cardPoints";
import { useFilePreview } from "@/components/files/FilePreviewProvider";

// Bridge MissingItem.status <-> the unified stage vocabulary so missing-item
// reports (created from the production board) appear in this single list as
// items that simply happen to be in the "Missing" stage — not a separate dataset.
// Missing statuses: Open → Ordered → Received → In Production → Ready → At Job → Completed.
// (lowercase keys kept for legacy records; "Resolved" is a legacy value = Completed)
const missingStatusToStage = {
  Open: "open", Ordered: "in_progress", Received: "ready_at_shop", "In Production": "ready_at_shop",
  Ready: "installers", "At Job": "at_job", Completed: "resolved", Resolved: "resolved",
  open: "open", ordered: "in_progress", resolved: "resolved",
};
const stageToMissingStatus = { open: "Open", in_progress: "Ordered", ready_at_shop: "Received", installers: "Ready", at_job: "At Job", resolved: "Completed" };
const adaptMissing = (m) => ({
  id: m.id, _source: "missing",
  project_id: m.project_id, project_name: m.project_name, room_name: m.room_name,
  title: m.production_item_name || m.item_description || "Missing item",
  type: "missing",
  stage: missingStatusToStage[m.status] || "open",
  status: m.status,
  priority: "medium",
  notes: [m.item_description, m.description].filter(Boolean).join(" — "),
  reported_by: m.reported_by,
  production_item_id: m.production_item_id, production_stage: m.production_stage,
  archived: m.archived, files: [], sketch_url: null, pts: 0,
});
const adaptPickup = (p) => ({
  ...p, _source: "pickup",
  stage: p.stage || p.status || "open",
});

const typeConfig = {
  missing: { label: "Missing", color: "bg-red-100 text-red-700", icon: AlertCircle },
  reorder: { label: "Reorder", color: "bg-amber-100 text-amber-700", icon: RefreshCw },
  task: { label: "Task", color: "bg-blue-100 text-blue-700", icon: CheckCircle2 }
};

const statusConfig = {
  open: { label: "Open", color: "bg-slate-100 text-slate-700" },
  in_progress: { label: "In Progress", color: "bg-amber-100 text-amber-700" },
  resolved: { label: "Resolved", color: "bg-emerald-100 text-emerald-700" }
};

// Unified flow: Missing → Ordered → In Shop → Installers → Resolved/Picked Up.
// "Send to Production" is a separate action that pushes an item into the shop queue.
const stageConfig = {
  open:         { label: "Missing",   color: "bg-red-100 text-red-700 border-red-300" },
  in_progress:  { label: "Ordered",   color: "bg-amber-100 text-amber-700 border-amber-300" },
  ready_at_shop:{ label: "In Shop",    color: "bg-blue-100 text-blue-700 border-blue-300" },
  installers:   { label: "Installers", color: "bg-purple-100 text-purple-700 border-purple-300" },
  at_job:       { label: "At job",     color: "bg-violet-100 text-violet-700 border-violet-300" },
  resolved:     { label: "Resolved",   color: "bg-emerald-100 text-emerald-700 border-emerald-300" }
};

const STAGE_ORDER = ["open", "in_progress", "ready_at_shop", "installers", "resolved"];
// Missing records carry a status, not a pickup stage, so they advance through their
// own flow. A PickupItem never takes a stage its own record does not accept, so the
// pickup order above stays exactly as it was.
const MISSING_STAGE_ORDER = ["open", "in_progress", "ready_at_shop", "installers", "at_job", "resolved"];

const productionStageColors = {
  face_frame: { label: "Face Frame", color: "bg-blue-100 text-blue-700 border-blue-300" },
  spray: { label: "Spray", color: "bg-purple-100 text-purple-700 border-purple-300" },
  build: { label: "Build", color: "bg-amber-100 text-amber-700 border-amber-300" },
  complete: { label: "Complete", color: "bg-green-100 text-green-700 border-green-300" },
  on_hold: { label: "On Hold", color: "bg-red-100 text-red-700 border-red-300" },
  job_info: { label: "Job Info", color: "bg-slate-100 text-slate-600 border-slate-300" }
};

const roomStageColors = {
  open: { border: "#ef4444", bg: "#fef2f2", text: "text-red-700", label: "Not Started" },
  in_progress: { border: "#f59e0b", bg: "#fffbeb", text: "text-amber-700", label: "In Progress" },
  ready_at_shop: { border: "#3b82f6", bg: "#eff6ff", text: "text-blue-700", label: "Ready" },
  installers: { border: "#6366f1", bg: "#eef2ff", text: "text-indigo-700", label: "In Installs" },
  at_job: { border: "#8b5cf6", bg: "#f5f3ff", text: "text-violet-700", label: "At job" },
  resolved: { border: "#10b981", bg: "#ecfdf5", text: "text-emerald-700", label: "Complete" },
};

function getRoomStage(items) {
  const stages = items.map(i => i.stage || i.status || "open");
  if (stages.includes("open")) return "open";
  if (stages.includes("in_progress")) return "in_progress";
  if (stages.includes("ready_at_shop")) return "ready_at_shop";
  if (stages.includes("installers")) return "installers";
  if (stages.includes("at_job")) return "at_job";
  if (stages.every(s => s === "resolved")) return "resolved";
  return "open";
}

const priorityConfig = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-yellow-100 text-yellow-800",
  high: "bg-red-100 text-red-700"
};

export default function PickupList() {
  const { openFilePreview } = useFilePreview();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [expandedItems, setExpandedItems] = useState(new Set());
  const toggleExpanded = (id) => setExpandedItems(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const [expandedProjects, setExpandedProjects] = useState(new Set());
  const [expandedRooms, setExpandedRooms] = useState(new Set());
  const toggleProject = (id) => setExpandedProjects(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleRoom = (key) => setExpandedRooms(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; });
  const [filterProjectId, setFilterProjectId] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [search, setSearch] = useState("");

  const { data: allPickupItems = [] } = useQuery({
    queryKey: ["pickupItems"],
    queryFn: () => base44.entities.PickupItem.list("-created_date"),
    refetchInterval: showForm ? false : 30_000,  // pause polling while form is open
  });

  // MissingItem records (reported from the production board) are merged into the
  // same single list — "missing" is just a stage, not a separate page/dataset.
  const { data: allMissingItems = [] } = useQuery({
    queryKey: ["missingItems"],
    queryFn: () => base44.entities.MissingItem.list("-reported_at"),
    refetchInterval: showForm ? false : 30_000,
  });

  const [showArchived, setShowArchived] = useState(false);
  const pickupItems = allPickupItems.filter(i => showArchived ? i.archived : !i.archived);
  const missingItems = allMissingItems.filter(i => showArchived ? i.archived : !i.archived);
  // Unified list: PickupItems keep their rich fields; MissingItems are adapted
  // into the same shape so the existing rendering works for both.
  const unifiedItems = [
    ...pickupItems.map(adaptPickup),
    ...missingItems.map(adaptMissing),
  ];

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list("-created_date"),
    refetchInterval: showForm ? false : 30_000,  // pause polling while form is open
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      const { linkToProduction, productionStage, ...itemData } = data;
      const created = await base44.entities.PickupItem.create(itemData);
      if (linkToProduction) {
        const prodItem = await base44.entities.ProductionItem.create({
          name: itemData.title,
          type: "pickup",
          stage: productionStage || "face_frame",
          project_id: itemData.project_id,
          project_name: itemData.project_name,
          room_name: itemData.room_name || "",
          notes: itemData.notes || "",
          pts: itemData.pts || undefined,
          total_points: computeTotalPoints({ files: itemData.files, pts: itemData.pts }),
          priority: itemData.priority || "medium",
          files: itemData.files || [],
          sketch_url: itemData.sketch_url || null,
          pickup_item_id: created.id
        });
        // Link back: store production_item_id and initial stage on pickup item
        await base44.entities.PickupItem.update(created.id, {
          production_item_id: prodItem.id,
          production_stage: productionStage || "face_frame"
        });
        queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      }
      return created;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      setShowForm(false);
    }
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      await base44.entities.PickupItem.update(id, data);
      // Sync priority to linked production item if it changed
      if (data.priority !== undefined) {
        const item = allPickupItems.find(i => i.id === id);
        if (item?.production_item_id) {
          await base44.entities.ProductionItem.update(item.production_item_id, { priority: data.priority });
        }
      }
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: ["pickupItems"] });
      const prev = queryClient.getQueryData(["pickupItems"]);
      queryClient.setQueryData(["pickupItems"], (old = []) =>
        old.map(item => item.id === id ? { ...item, ...data } : item)
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["pickupItems"], ctx.prev);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      setShowForm(false);
      setEditingItem(null);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (item) => item._source === "missing"
      ? base44.entities.MissingItem.delete(item.id)
      : base44.entities.PickupItem.delete(item.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    }
  });

  const handleStageCycle = (item) => {
    const currentStage = item.stage || "open";
    const order = item._source === "missing" ? MISSING_STAGE_ORDER : STAGE_ORDER;
    const currentIdx = order.indexOf(currentStage);
    const nextStage = order[(currentIdx + 1) % order.length];
    // MissingItem records only carry a `status` field — map the unified stage back to it.
    if (item._source === "missing") {
      base44.entities.MissingItem.update(item.id, { status: stageToMissingStatus[nextStage] })
        .then(() => queryClient.invalidateQueries({ queryKey: ["missingItems"] }));
      return;
    }
    // Sync status field: resolved when stage=resolved, otherwise open/in_progress
    const newStatus = nextStage === "resolved" ? "resolved" : nextStage === "open" ? "open" : "in_progress";
    updateMutation.mutate({ id: item.id, data: { stage: nextStage, status: newStatus } });
  };

  // "Send to Production" — push an item into the shop's production queue (a real
  // ProductionItem card the shop builds/cuts), linked back via production_item_id.
  // Available once an item is confirmed as needed and not already sent.
  const sendToProductionMutation = useMutation({
    mutationFn: async (item) => {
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
      return prod;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
    }
  });

  const handleStatusCycle = (item) => {
    const order = ["open", "in_progress", "resolved"];
    const next = order[(order.indexOf(item.status) + 1) % order.length];
    updateMutation.mutate({ id: item.id, data: { status: next } });
  };

  const filtered = unifiedItems.filter(item => {
    if (filterProjectId !== "all" && item.project_id !== filterProjectId) return false;
    if (filterStatus !== "all") {
      const itemStage = item.stage || item.status || "open";
      if (itemStage !== filterStatus) return false;
    }
    if (filterType !== "all" && item.type !== filterType) return false;
    if (search && !item.title.toLowerCase().includes(search.toLowerCase()) &&
        !item.project_name?.toLowerCase().includes(search.toLowerCase()) &&
        !item.room_name?.toLowerCase().includes(search.toLowerCase()) &&
        !item.reported_by?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  // Group by project
  const grouped = filtered.reduce((acc, item) => {
    const key = item.project_id || "unassigned";
    if (!acc[key]) acc[key] = { projectName: item.project_name || "Unassigned", items: [] };
    acc[key].items.push(item);
    return acc;
  }, {});

  const archiveMutation = useMutation({
    mutationFn: async (item) => {
      if (item._source === "missing") {
        await base44.entities.MissingItem.update(item.id, { archived: true, status: "Completed" });
      } else {
        await base44.entities.PickupItem.update(item.id, { archived: true, status: "resolved" });
      }
      if (item.production_item_id) {
        await base44.entities.ProductionItem.delete(item.production_item_id);
        queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    }
  });

  const openCount = unifiedItems.filter(i => (i.stage || i.status) !== "resolved").length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-gray-50 to-slate-200">
      <div className="px-4 py-3 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-3 flex items-center justify-between flex-wrap gap-2 sm:mb-6 sm:gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight sm:text-3xl">Pick Up List</h1>
            <p className="text-slate-500 mt-1">
              Track missing items, reorders, and tasks per project
              {openCount > 0 && <span className="ml-2 text-amber-600 font-medium">• {openCount} open</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowArchived(v => !v)}
              className="gap-2"
            >
              <Archive className="w-4 h-4" />
              {showArchived ? "Show Active" : "View Archived"}
            </Button>
            <Button onClick={() => { setEditingItem(null); setShowForm(true); }} className="bg-amber-600 hover:bg-amber-700">
              <Plus className="w-4 h-4 mr-2" />
              Add Item
            </Button>
          </div>
        </div>

        <div>
          {/* Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                className="pl-9 h-9"
              />
            </div>
            <Select value={filterProjectId} onValueChange={setFilterProjectId}>
              <SelectTrigger className="w-48 h-9">
                <SelectValue placeholder="All Projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {projects.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.project_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-44 h-9">
                <SelectValue placeholder="All Stages" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Stages</SelectItem>
                <SelectItem value="open">Missing</SelectItem>
                <SelectItem value="in_progress">Ordered</SelectItem>
                <SelectItem value="ready_at_shop">In Shop</SelectItem>
                <SelectItem value="installers">Installers</SelectItem>
                <SelectItem value="at_job">At job</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-36 h-9">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="missing">Missing</SelectItem>
                <SelectItem value="reorder">Reorder</SelectItem>
                <SelectItem value="task">Task</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Grouped by Project */}
          {Object.keys(grouped).length === 0 ? (
            <div className="text-center py-20 text-slate-400">
              <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-lg font-medium">No pickup or missing items found</p>
              <p className="text-sm mt-1">Add items from here, project rooms, or the production board</p>
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(grouped).map(([projectId, group]) => {
                const project = projects.find(p => p.id === projectId);
                const cardColor = project?.card_color;
                return (
                  <div key={projectId} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <div
                      className="px-5 py-3 border-b border-slate-100 flex items-center justify-between cursor-pointer select-none"
                      style={cardColor ? { borderLeft: `4px solid ${cardColor}`, backgroundColor: cardColor + "15" } : { borderLeft: "4px solid #94a3b8" }}
                      onClick={() => toggleProject(projectId)}
                    >
                      <div className="flex items-center gap-3">
                        {expandedProjects.has(projectId) ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                        <h2 className="font-semibold text-slate-900">{group.projectName}</h2>
                        <Badge variant="outline" className="text-xs">
                          {group.items.filter(i => (i.stage || i.status) !== "resolved").length} open
                        </Badge>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-amber-600 hover:text-amber-700 h-7"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingItem({ project_id: projectId, project_name: group.projectName, source: "manual" });
                          setShowForm(true);
                        }}
                      >
                        <Plus className="w-3 h-3 mr-1" /> Add Item
                      </Button>
                    </div>

                    {/* Group by room */}
                    {expandedProjects.has(projectId) && (() => {
                      const byRoom = group.items.reduce((acc, item) => {
                        const room = item.room_name || "General";
                        if (!acc[room]) acc[room] = [];
                        acc[room].push(item);
                        return acc;
                      }, {});
                      return Object.entries(byRoom).map(([room, roomItems]) => {
                        const roomStage = getRoomStage(roomItems);
                        const roomColor = roomStageColors[roomStage];
                        const roomKey = `${projectId}-${room}`;
                        const isRoomExpanded = expandedRooms.has(roomKey);
                        return (
                        <div key={room}>
                          <div
                            className="px-5 py-2 border-b border-slate-100 flex items-center gap-2 cursor-pointer select-none"
                            style={{ borderLeft: `4px solid ${roomColor.border}`, backgroundColor: roomColor.bg }}
                            onClick={() => toggleRoom(roomKey)}
                          >
                            {isRoomExpanded ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
                            <span className={cn("text-xs font-semibold uppercase tracking-wider", roomColor.text)}>{room}</span>
                            <Badge variant="outline" className={cn("text-xs border-0 bg-white/50", roomColor.text)}>
                              {roomColor.label}
                            </Badge>
                            <span className="text-xs text-slate-400">{roomItems.length} item{roomItems.length !== 1 ? "s" : ""}</span>
                          </div>
                          {isRoomExpanded && (
                          <div className="divide-y divide-slate-50">
                            {roomItems.map(item => {
                              const TypeIcon = typeConfig[item.type]?.icon || AlertCircle;
                              const hasAttachments = (item.files && item.files.length > 0) || item.sketch_url;
                              const isExpanded = expandedItems.has(item.id);
                              const isResolved = (item.stage || item.status) === "resolved";
                              return (
                                <div key={item._source + item.id} className={cn("border-b border-slate-50 last:border-0", isResolved && "opacity-50")}>
                                  <div
                                    className="px-5 py-3 flex items-center gap-3 transition-colors"
                                    style={{ borderLeft: getPickupCardStyle(item.priority).borderLeft || "4px solid transparent", backgroundColor: getPickupCardStyle(item.priority).backgroundColor || undefined }}
                                  >
                                    <button onClick={() => handleStageCycle(item)} title="Click to advance stage">
                                      <TypeIcon className={cn("w-5 h-5 flex-shrink-0", isResolved ? "text-emerald-500" : "text-slate-400")} />
                                    </button>
                                    <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <p className={cn("text-sm font-medium text-slate-900", isResolved && "line-through")}>{item.title}</p>
                                      {item.pts > 0 && <span className="text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5">{item.pts} PTS</span>}
                                      {item._source === "missing" && (
                                        <span className="text-[10px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded px-1 py-0.5" title="Reported from the production board">reported</span>
                                      )}
                                    </div>
                                    {item._source === "pickup" && (item.wood_type || item.finish) && (
                                      <p className="text-[11px] font-medium text-slate-600 mt-0.5 truncate">
                                        {[item.wood_type, item.finish].filter(Boolean).join(" · ")}
                                      </p>
                                    )}
                                    {item.notes && <p className="text-xs text-slate-500 mt-0.5 truncate">{item.notes}</p>}
                                    {item.reported_by && <p className="text-[11px] text-slate-400 mt-0.5">by {item.reported_by}</p>}
                                    {hasAttachments && (
                                        <div className="flex items-center gap-2 mt-1">
                                          {item.files?.length > 0 && <span className="text-xs text-slate-400 flex items-center gap-1"><FileText className="w-3 h-3" />{item.files.length} file{item.files.length !== 1 ? "s" : ""}</span>}
                                          {item.sketch_url && <span className="text-xs text-slate-400 flex items-center gap-1"><PenLine className="w-3 h-3" />Sketch</span>}
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 flex-shrink-0">
                                      {item.type && typeConfig[item.type] && (
                                        <Badge className={cn("text-xs border-0", typeConfig[item.type]?.color)}>{typeConfig[item.type]?.label}</Badge>
                                      )}
                                      {item._source === "pickup" && (
                                        <Badge className={cn("text-xs font-semibold border-0",
                                          item.priority === "high" ? "bg-red-200 text-red-800" :
                                          item.priority === "medium" ? "bg-yellow-100 text-yellow-800" :
                                          "bg-slate-100 text-slate-600"
                                        )}>
                                          {item.priority === "high" ? "🔴 High" : item.priority === "medium" ? "🟡 Medium" : "Low"}
                                        </Badge>
                                      )}
                                      {(() => {
                                        const stg = item.stage || item.status || "open";
                                        const sc = stageConfig[stg] || stageConfig.open;
                                        return (
                                          <button
                                            onClick={(e) => { e.stopPropagation(); handleStageCycle(item); }}
                                            title="Click to advance stage"
                                            className={cn("text-xs font-semibold border rounded-full px-2 py-0.5 transition-all hover:opacity-80", sc.color)}
                                          >
                                            {sc.label}
                                          </button>
                                        );
                                      })()}
                                      {item.production_item_id ? (() => {
                                        const stageInfo = productionStageColors[item.production_stage] || productionStageColors.face_frame;
                                        return (
                                          <Link to={createPageUrl("ShopProduction")} title="View in Production" onClick={(e) => e.stopPropagation()}>
                                            <Badge variant="outline" className={`text-xs gap-1 cursor-pointer hover:opacity-80 ${stageInfo.color}`}>
                                              <Factory className="w-2.5 h-2.5" />
                                              {stageInfo.label}
                                            </Badge>
                                          </Link>
                                        );
                                      })() : !isResolved ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-7 text-xs text-green-700 border-green-200 hover:bg-green-50 gap-1"
                                          disabled={sendToProductionMutation.isPending}
                                          onClick={(e) => { e.stopPropagation(); sendToProductionMutation.mutate(item); }}
                                          title="Send to the shop production queue so it can be built/cut"
                                        >
                                          <ArrowRight className="w-3 h-3" /> Send to Production
                                        </Button>
                                      ) : null}
                                      {hasAttachments && (
                                        <Button variant="ghost" size="icon" className="h-6 w-6 text-slate-400" onClick={() => toggleExpanded(item.id)}>
                                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                        </Button>
                                      )}
                                      {!item.archived && (
                                        <Button variant="ghost" size="icon" className="h-6 w-6 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" title="Archive"
                                          onClick={(e) => { e.stopPropagation(); archiveMutation.mutate(item); }}>
                                          <Archive className="w-3 h-3" />
                                        </Button>
                                      )}
                                      {item._source === "pickup" && (
                                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setEditingItem(item); setShowForm(true); }}>
                                          <Pencil className="w-3 h-3" />
                                        </Button>
                                      )}
                                      <Button variant="ghost" size="icon" className="h-6 w-6 text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => {
                                        if (confirm("Delete this item?")) deleteMutation.mutate(item);
                                      }}>
                                        <Trash2 className="w-3 h-3" />
                                      </Button>
                                    </div>
                                  </div>
                                  {/* Expanded attachments */}
                                  {isExpanded && hasAttachments && (
                                    <div className="px-5 pb-4 space-y-3 bg-slate-50 border-t border-slate-100">
                                      {item.sketch_url && (
                                        <div className="pt-3">
                                          <p className="text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1"><PenLine className="w-3 h-3" /> Sketch</p>
                                          <img src={item.sketch_url} alt="Sketch" className="w-full max-w-xs rounded-lg border border-slate-200 max-h-48 object-contain bg-white" />
                                        </div>
                                      )}
                                      {item.files && item.files.length > 0 && (
                                        <div className="pt-3 space-y-2">
                                          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1"><FileText className="w-3 h-3" /> Files</p>
                                          {item.files.map((file, idx) => {
                                            if (!file.url) return null;
                                            const isImg = file.url.match(/\.(jpg|jpeg|png|gif|webp)$/i);
                                            if (isImg) return (
                                              <img key={idx} src={file.url} alt={file.name} className="w-full rounded-md border border-slate-200 max-h-48 object-contain bg-white" />
                                            );
                                            return (
                                              <button key={idx}
                                                onClick={() => openFilePreview(file)}
                                                className="flex items-center gap-2 text-xs text-amber-600 hover:text-amber-800 underline">
                                                <FileText className="w-3 h-3 text-red-500 flex-shrink-0" />
                                                {file.name}
                                              </button>
                                            );
                                          })}
                                        </div>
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
                      });
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>

      <PickupItemForm
        open={showForm}
        onOpenChange={(open) => { setShowForm(open); if (!open) setEditingItem(null); }}
        onSubmit={(data) => {
          if (editingItem?.id) {
            const { linkToProduction, productionStage, ...itemData } = data;
            if (editingItem.production_item_id) {
              base44.entities.ProductionItem.update(editingItem.production_item_id, {
                priority: itemData.priority,
                notes: itemData.notes,
                files: itemData.files,
                sketch_url: itemData.sketch_url,
                pts: itemData.pts,
              });
            }
            updateMutation.mutate({ id: editingItem.id, data: itemData });
          } else {
            createMutation.mutate(data);
          }
        }}
        initialData={editingItem}
        projectId={editingItem?.project_id || (filterProjectId !== "all" ? filterProjectId : null)}
        projectName={editingItem?.project_name || projects.find(p => p.id === filterProjectId)?.project_name}
        rooms={editingItem?.project_id ? (projects.find(p => p.id === editingItem.project_id)?.rooms || []) : []}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />
      </div>
    </div>
  );
}