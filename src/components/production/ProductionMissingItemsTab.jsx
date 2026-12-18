import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, CheckCircle2, ChevronsUpDown, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import MissingItemsGroupedList from "./MissingItemsGroupedList";
import MissingItemStatusLegend from "./MissingItemStatusLegend";
import MissingItemCardViewerDialog from "./MissingItemCardViewerDialog";
import MissingItemEditDialog from "./MissingItemEditDialog";
import PickupItemEditDialog from "@/components/pickup/PickupItemEditDialog";
import useItemEditCapability from "@/hooks/useItemEditCapability";
import ActionQueueList from "./ActionQueueList";
import { STATUS_CONFIG, STATUS_FLOW, DONE_STATUSES } from "./missingItemStatusConfig";
import { STAGE_COLORS, STAGE_LABELS, STAGE_ORDER } from "@/components/pickup/pickupStages";
import { buildAllItems, dedupeByExplicitLink, linkMissingCards } from "@/lib/pickupMissingModel";
import usePickupMissingStatus from "@/components/missing/usePickupMissingStatus";
import persistProductionMove, { productionMovePatch } from "@/lib/productionMoves";
import { format } from "date-fns";
import useIsPhone from "@/hooks/useIsPhone";
import ResponsiveDetail from "@/components/ui/ResponsiveDetail";
import { cn } from "@/lib/utils";

export default function ProductionMissingItemsTab({ currentUser }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterProject, setFilterProject] = useState("all");
  const [updating, setUpdating] = useState(null);
  const [sending, setSending] = useState(null);
  const [expandedJobs, setExpandedJobs] = useState(() => new Set());
  const [expandedRooms, setExpandedRooms] = useState(() => new Set());
  const [viewCardId, setViewCardId] = useState(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState("byProject");
  const isPhone = useIsPhone();
  const [editingItem, setEditingItem] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const toggleJob = (job) => setExpandedJobs(prev => {
    const next = new Set(prev);
    next.has(job) ? next.delete(job) : next.add(job);
    return next;
  });
  const toggleRoom = (job, room) => setExpandedRooms(prev => {
    const key = `${job}||${room}`;
    const next = new Set(prev);
    next.has(key) ? next.delete(key) : next.add(key);
    return next;
  });
  const collapseAll = () => { setExpandedJobs(new Set()); setExpandedRooms(new Set()); };
  const expandAll = () => {
    setExpandedJobs(new Set([...new Set(filtered.map(i => i.project_name || "No Job"))]));
    setExpandedRooms(new Set());
  };

  const { data: missingItems = [] } = useQuery({
    queryKey: ["missingItems"],
    queryFn: () => base44.entities.MissingItem.list("-reported_at"),
  });

  const { data: productionItems = [] } = useQuery({
    queryKey: ["productionItems"],
    queryFn: () => base44.entities.ProductionItem.list(),
  });

  // Pickup records are the same work as a missing item — the room's Pickup /
  // Missing list already shows both, so this list does too.
  const { data: pickupItems = [] } = useQuery({
    queryKey: ["pickupItems"],
    queryFn: () => base44.entities.PickupItem.list("-created_date"),
  });

  const cardById = useMemo(() => new Map(productionItems.map(p => [p.id, p])), [productionItems]);

  // Auto-sync: when a missing item's production card is actively in the shop
  // (cut / face frame / spray / build), its status should read "In Production"
  // rather than "Ordered"/"Received". When the card reaches the complete stage,
  // the missing item is marked "Completed". Synced once per record.
  const autoSyncedIds = useRef(new Set());
  useEffect(() => {
    const ACTIVE_STAGES = ["cut", "face_frame", "spray", "build"];
    const toSync = missingItems.filter(mi => {
      if (mi.archived || !mi.production_item_id || autoSyncedIds.current.has(mi.id)) return false;
      // The linked missing-items card drives status sync when one exists
      const cardStage = cardById.get(mi.missing_card_id || mi.production_item_id)?.stage;
      if (cardStage === "complete") {
        if (DONE_STATUSES.includes(mi.status)) return false;
        // Only auto-complete items that were reported while the card was still in
        // production. A missing item reported ON/after the card completed (e.g. a
        // pick up discovered later) must stay Open.
        const completedDate = cardById.get(mi.missing_card_id || mi.production_item_id)?.completed_date;
        if (!completedDate || !mi.reported_at) return false;
        return mi.reported_at.slice(0, 10) < completedDate;
      }
      return ["Ordered", "Received"].includes(mi.status) && ACTIVE_STAGES.includes(cardStage);
    });
    if (toSync.length === 0) return;
    toSync.forEach(mi => autoSyncedIds.current.add(mi.id));
    (async () => {
      let updated = 0;
      for (const mi of toSync) {
        const cardStage = cardById.get(mi.missing_card_id || mi.production_item_id)?.stage;
        const newStatus = cardStage === "complete" ? "Completed" : "In Production";
        try {
          await base44.entities.MissingItem.update(mi.id, {
            status: newStatus,
            ...(newStatus === "Completed" ? { resolved_date: format(new Date(), "yyyy-MM-dd") } : {}),
          });
          updated++;
        } catch (err) {
          console.error("Auto-sync missing item status failed:", err);
          autoSyncedIds.current.delete(mi.id);
        }
      }
      if (updated > 0) queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    })();
  }, [missingItems, cardById, queryClient]);

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list(),
    staleTime: 60_000,
  });

  // Who may edit: answered by the server capability (active staff roster or admin),
  // never by a client-side role. Admins keep every power they had; other staff get
  // details and status only, so the card-moving actions below stay admin-only.
  const { canEdit, isAdmin } = useItemEditCapability();
  // The one shared status write path — the room's Pickup / Missing list uses it too,
  // so a status chosen in either place lands on the same record.
  const { updateStatus } = usePickupMissingStatus();

  // Edit saves only the edited record's own fields (name, quantity/sizes, material,
  // finish, notes for a missing item; title, notes, priority for a pickup item).
  // Card links, identifiers, attachments, audit metadata and status are never part
  // of the payload, and no card stage is touched.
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
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
    } catch (err) {
      console.error("Failed to update item:", err);
      toast.error(err?.response?.data?.error || "Save failed — nothing was changed. Try again.");
    } finally {
      setSavingEdit(false);
    }
  };

  // Status select handler. A missing item sent back to "Open" also pulls its card
  // out of production (On Hold), exactly as before — that card move stays an admin
  // action, so for other staff reopening only changes the item's own status.
  const handleStatus = (item, status) => {
    if (!item) return;
    if (item._source === "missing" && status === "Open" && isAdmin) {
      sendBackToOpen(item.source_record);
      return;
    }
    updateStatus(item, status);
  };

  // Send a card out of production: card goes to On Hold, item goes back to Open.
  // With the linked-card model, the missing-items card is the one pulled out.
  const sendBackToOpen = async (item) => {
    setUpdating(item.id);
    try {
      await base44.entities.MissingItem.update(item.id, { status: "Open", resolved_date: "" });
      const targetCardId = item.missing_card_id || item.production_item_id;
      if (targetCardId) {
        try {
          const card = cardById.get(targetCardId) || await base44.entities.ProductionItem.get(targetCardId);
          const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
          if (card.stage !== "on_hold") {
            await persistProductionMove(card, productionMovePatch(card, "on_hold", movedBy));
          }
          queryClient.invalidateQueries({ queryKey: ["productionItems"] });
          queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
          queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
        } catch (err) {
          console.error("Failed to move card out of production:", err);
          throw err;
        }
      }
      toast.success("Sent back to Open ✓");
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    } catch (err) {
      console.error("Failed to send item back to Open:", err);
      toast.error("Failed to send back to Open");
    } finally {
      setUpdating(null);
    }
  };

  // Send this item's held missing card into the production flow. With the linked-card
  // model, the missing-items card is the one sent through — it leaves the held "missing"
  // state and behaves like a normal card from there on.
  const sendCardToProduction = async (item, stage, points) => {
    const targetCardId = item.missing_card_id || item.production_item_id;
    if (!targetCardId) {
      toast.error("This item has no linked production card");
      return;
    }
    const targetStage = stage || "cut";
    setSending(item.id);
    try {
      const card = cardById.get(targetCardId) || await base44.entities.ProductionItem.get(targetCardId);
      const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
      if (card.stage !== targetStage) {
        // Points start at whatever was entered (default 0). A missing card never
        // inherits the parent card's points.
        const pts = points === undefined || points === null ? 0 : (Number(points) || 0);
        const nextSort = Math.max(-1, ...productionItems.filter(i => i.stage === targetStage && !i.is_job_info).map(i => i.sort_order ?? -1)) + 1;
        await persistProductionMove(card, productionMovePatch(card, targetStage, movedBy, {
          total_points: pts,
          sort_order: nextSort,
          is_being_worked: false,
        }));
        if (item._source === "missing" && !item.resolved) {
          await base44.entities.MissingItem.update(item.id, { status: "In Production" });
        }
      }
      toast.success(`Card sent to production (${targetStage.replace(/_/g, " ")}) ✓`);
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    } catch (err) {
      console.error("Failed to send card to production:", err);
      toast.error("Failed to send card to production");
    } finally {
      setSending(null);
    }
  };

  // Move the linked card straight to another production stage from the missing
  // items list. Points, sort order and "being worked" are left untouched — only
  // the stage changes, and the item's status follows the card.
  const moveCardStage = async (item, stage) => {
    const targetCardId = item.missing_card_id || item.production_item_id;
    if (!targetCardId) {
      toast.error("This item has no linked production card");
      return;
    }
    setSending(item.id);
    try {
      const card = cardById.get(targetCardId) || await base44.entities.ProductionItem.get(targetCardId);
      const movedBy = currentUser?.full_name || currentUser?.email || "Unknown";
      if (card.stage !== stage) {
        await persistProductionMove(card, productionMovePatch(card, stage, movedBy));
        if (item._source === "missing" && !item.resolved) {
          await base44.entities.MissingItem.update(item.id, {
            status: stage === "complete" ? "Completed" : "In Production",
            ...(stage === "complete" ? { resolved_date: format(new Date(), "yyyy-MM-dd") } : {}),
          });
        }
      }
      toast.success(`Card moved to ${stage.replace(/_/g, " ")} ✓`);
      queryClient.invalidateQueries({ queryKey: ["productionItems"] });
      queryClient.invalidateQueries({ queryKey: ["columnMoveLogs"] });
      queryClient.invalidateQueries({ queryKey: ["productionTodayPoints"] });
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    } catch (err) {
      console.error("Failed to move card stage:", err);
      toast.error("Failed to move card");
    } finally {
      setSending(null);
    }
  };

  // Missing records plus the shop's pickup records, adapted once into one model and
  // deduped only where an explicit card link already ties a pickup item to a missing
  // record of that same part. Archived records are excluded; nothing is copied.
  const allItems = useMemo(
    () => dedupeByExplicitLink(linkMissingCards(buildAllItems({ pickupItems, missingItems }), cardById), cardById),
    [pickupItems, missingItems, cardById]
  );
  const visible = allItems;
  const activeVisible = allItems.filter(i => !i.resolved);

  // Sections open once on first load so the list is scannable straight away;
  // Collapse All still works from there.
  const didInitExpansion = useRef(false);
  useEffect(() => {
    if (didInitExpansion.current || allItems.length === 0) return;
    didInitExpansion.current = true;
    const jobs = new Set();
    const rooms = new Set();
    for (const i of allItems) {
      const job = i.project_name || "No Job";
      jobs.add(job);
      rooms.add(`${job}||${i.room_name || "No Room"}`);
    }
    setExpandedJobs(jobs);
    setExpandedRooms(rooms);
  }, [allItems]);

  // Default view hides completed work — lists, project rows and counts reflect
  // active items only; the summary pills above always count everything.
  const matched = (showCompleted ? visible : activeVisible).filter(item => {
    if (filterStatus !== "all" && item.statusKey !== filterStatus) return false;
    if (filterProject !== "all" && item.project_id !== filterProject) return false;
    if (search) {
      const q = search.toLowerCase();
      // Part, wood/material, finish, part type and card identifiers — every one of
      // these is already recorded on the record, nothing is inferred.
      return [
        item.title,
        item.notes,
        item.production_item_name,
        item.project_name,
        item.room_name,
        item.cabinet_name,
        item.material,
        item.finish,
        item.pickup_type,
        item.missing_item_type,
      ].some(v => (v || "").toLowerCase().includes(q));
    }
    return true;
  });

  // Resolved work is grouped at the bottom; everything still open stays on top.
  const filtered = [
    ...matched.filter(i => !i.resolved),
    ...matched.filter(i => i.resolved),
  ];

  // Counts follow each record's own vocabulary: the missing flow, plus a pill for
  // any pickup stage actually in use. Nothing is folded into a status it isn't in.
  const statusCounts = useMemo(() => {
    const counts = new Map();
    for (const item of allItems) {
      if (!item.statusMapped) continue;
      counts.set(item.statusKey, (counts.get(item.statusKey) || 0) + 1);
    }
    const missingPills = STATUS_FLOW.map(s => ({
      value: s,
      label: STATUS_CONFIG[s]?.label || s,
      count: counts.get(s) || 0,
      color: STATUS_CONFIG[s]?.color || "bg-slate-100 text-slate-600",
    }));
    const pickupPills = STAGE_ORDER
      .filter(s => counts.get(s))
      .map(s => ({
        value: s,
        label: STAGE_LABELS[s] || s,
        count: counts.get(s),
        color: STAGE_COLORS[s] || "bg-slate-100 text-slate-600",
      }));
    return [...missingPills, ...pickupPills];
  }, [allItems]);

  // Phone chip row: statuses actually in use come first, empty ones sit dimmed at the end.
  const orderedPills = useMemo(
    () => [...statusCounts.filter(p => p.count > 0), ...statusCounts.filter(p => p.count === 0)],
    [statusCounts]
  );

  const activeFilterCount =
    (filterStatus !== "all" ? 1 : 0) + (filterProject !== "all" ? 1 : 0);

  // Active vs total counts per job for accordion headers (always both, regardless of toggle)
  const countsByJob = useMemo(() => {
    const m = new Map();
    for (const i of visible) {
      const k = i.project_name || "No Job";
      const e = m.get(k) || { active: 0, total: 0 };
      e.total++;
      if (!i.resolved) e.active++;
      m.set(k, e);
    }
    return m;
  }, [visible]);

  return (
    <div className={isPhone ? "space-y-2" : "space-y-4"}>
      {/* View mode + completed visibility toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 bg-white border border-slate-200 rounded-lg p-1">
          <button onClick={() => setViewMode("byProject")} className={viewMode === "byProject" ? "text-xs px-3 py-1.5 rounded-md bg-slate-800 text-white font-medium transition-colors" : "text-xs px-3 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 transition-colors"}>By Project</button>
          <button onClick={() => setViewMode("queue")} className={viewMode === "queue" ? "text-xs px-3 py-1.5 rounded-md bg-slate-800 text-white font-medium transition-colors" : "text-xs px-3 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 transition-colors"}>Action Queue</button>
        </div>
        <button
          onClick={() => setShowCompleted(v => !v)}
          className={`text-xs px-3 py-1.5 rounded-lg border transition-colors flex items-center gap-1.5 ${showCompleted ? "bg-emerald-50 border-emerald-300 text-emerald-700 font-medium" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}
        >
          <CheckCircle2 className={`w-3.5 h-3.5 ${showCompleted ? "text-emerald-600" : "text-slate-400"}`} />
          Show completed{showCompleted ? " ✓" : ""}
        </button>
      </div>

      {/* Summary pills — click to filter by status, click again to clear (counts include completed).
          On a phone this is one ~32px scrollable chip row, in-use statuses first. */}
      {isPhone ? (
        <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
          {orderedPills.map(({ value, label, count, color }) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilterStatus(filterStatus === value ? "all" : value)}
              title={filterStatus === value ? "Click to clear filter" : `Show only ${label}`}
              className={cn(
                "flex h-8 flex-shrink-0 items-center gap-1.5 rounded-full border border-black/5 px-2.5 text-xs transition-all",
                color,
                count === 0 && "opacity-45",
                filterStatus === value && "ring-2 ring-slate-600 ring-offset-1"
              )}
            >
              <span className="font-bold">{count}</span>
              <span className="whitespace-nowrap">{label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex gap-2 flex-wrap">
          {statusCounts.map(({ value, label, count, color }) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilterStatus(filterStatus === value ? "all" : value)}
              title={filterStatus === value ? "Click to clear filter" : `Show only ${label}`}
              className={`border border-black/5 rounded-lg px-3 py-2 flex items-center gap-2 transition-all ${color} ${filterStatus === value ? "ring-2 ring-slate-600 ring-offset-1" : "hover:shadow-sm"}`}
            >
              <span className="text-sm font-bold">{count}</span>
              <span className="text-xs">{label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Filters — a phone gets one slim search row and a Filter button that opens
          the two dropdowns in a sheet; wider screens keep the inline row. */}
      {isPhone ? (
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search part, wood, finish…"
              className="pl-9 h-9"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className="flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 active:bg-slate-50"
            aria-label="Filter missing items"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filter
            {activeFilterCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-44">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search part, wood, finish, cabinet…" className="pl-9 h-9" />
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {statusCounts.map(({ value, label }) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
              <SelectItem value="Resolved">Completed (legacy)</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterProject} onValueChange={setFilterProject}>
            <SelectTrigger className="w-44 h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Projects</SelectItem>
              {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.project_name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* The status sequence, once for the whole list — skipped on a phone to keep
          the list itself above the fold */}
      <div className="hidden sm:block">
        <MissingItemStatusLegend />
      </div>

      {/* List: Action Queue (flat, cross-project) or By Project accordion */}
      {viewMode === "queue" ? (
        <ActionQueueList
          items={filtered}
          cardById={cardById}
          canEdit={canEdit}
          isAdmin={isAdmin}
          updating={updating}
          onStatus={handleStatus}
          onSendToProduction={sendCardToProduction}
          onBackToOpen={sendBackToOpen}
          sending={sending}
          onViewCard={setViewCardId}
          onEdit={setEditingItem}
          onMoveStage={moveCardStage}
        />
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-slate-400">
          <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-lg font-medium">No missing items</p>
        </div>
      ) : (
        <>
          <div className="hidden justify-end gap-2 sm:flex">
            <button onClick={expandAll} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors">Expand All</button>
            <button onClick={collapseAll} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors flex items-center gap-1">
              <ChevronsUpDown className="w-3 h-3" /> Collapse All
            </button>
          </div>
          <MissingItemsGroupedList
            items={filtered}
            cardById={cardById}
            projects={projects}
            canEdit={canEdit}
            isAdmin={isAdmin}
            updating={updating}
            onStatus={handleStatus}
            onSendToProduction={sendCardToProduction}
            onBackToOpen={sendBackToOpen}
            sending={sending}
            onViewCard={setViewCardId}
            onEdit={setEditingItem}
            onMoveStage={moveCardStage}
            expandedJobs={expandedJobs}
            expandedRooms={expandedRooms}
            onToggleJob={toggleJob}
            onToggleRoom={toggleRoom}
            countsByJob={countsByJob}
          />
        </>
      )}

      {/* Phone filter sheet — status and project, with the current count on the button */}
      <ResponsiveDetail
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filters"
        description="Narrow the list by status and project"
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setFilterStatus("all"); setFilterProject("all"); }}
              className="h-10 flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
            >
              Clear filters
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="h-10 flex-1 rounded-lg bg-slate-900 text-xs font-semibold text-white"
            >
              Done
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Status</p>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="h-10 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                {statusCounts.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
                <SelectItem value="Resolved">Completed (legacy)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Project</p>
            <Select value={filterProject} onValueChange={setFilterProject}>
              <SelectTrigger className="h-10 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.project_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </ResponsiveDetail>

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
      <MissingItemCardViewerDialog cardId={viewCardId} onClose={() => setViewCardId(null)} />
    </div>
  );
}