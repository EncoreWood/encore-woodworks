import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Calendar, MapPin, User, ChevronRight, DoorOpen, ExternalLink, CheckCircle2, Circle, Plus, ClipboardList, Image, X, BarChart3, Hammer } from "lucide-react";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { cn } from "@/lib/utils";
import { parseDate } from "@/lib/parseDate";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useState } from "react";
import { useProjectNotifications, countsFor } from "@/hooks/useProjectNotifications";
import UnreadBadge from "@/components/projects/UnreadBadge";
import TaskForm from "./TaskForm";
import PickupItemForm from "../pickup/PickupItemForm";
import TimelineModal from "./TimelineModal";
import CardChecklist from "./checklists/CardChecklist";
import { useChecklistStages, useProjectChecklistItems, useToggleChecklistTask } from "@/hooks/useProjectChecklists";
import { stageForStatus } from "@/lib/projectChecklists";

const statusConfig = {
  inquiry: { label: "Inquiry", color: "bg-slate-100 text-slate-700" },
  quoted: { label: "Quoted", color: "bg-blue-50 text-blue-700" },
  approved: { label: "Approved", color: "bg-emerald-50 text-emerald-700" },
  in_design: { label: "In Design", color: "bg-violet-50 text-violet-700" },
  in_production: { label: "In Production", color: "bg-amber-50 text-amber-700" },
  ready_for_install: { label: "Ready for Install", color: "bg-cyan-50 text-cyan-700" },
  installing: { label: "Installing", color: "bg-orange-50 text-orange-700" },
  completed: { label: "Completed", color: "bg-emerald-50 text-emerald-700" },
  on_hold: { label: "On Hold", color: "bg-red-50 text-red-700" }
};

const typeConfig = {
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  closet: "Closet",
  garage: "Garage",
  office: "Office",
  laundry: "Laundry",
  custom: "Custom"
};

const priorityConfig = {
  low: { label: "Low", color: "text-slate-500" },
  medium: { label: "Medium", color: "text-blue-600" },
  high: { label: "High", color: "text-amber-600" },
  urgent: { label: "Urgent", color: "text-red-600" }
};

export default function ProjectCard({ project }) {
  const queryClient = useQueryClient();
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showPickupForm, setShowPickupForm] = useState(false);
  const [showTimeline, setShowTimeline] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const status = statusConfig[project.status] || statusConfig.inquiry;
  const type = typeConfig[project.project_type] || project.project_type;
  const priority = priorityConfig[project.priority] || priorityConfig.medium;
  const { data: notifData } = useProjectNotifications();
  const unread = countsFor(project, notifData);

  // Stage checklist for the status this project is currently in
  const { data: checklistStages = [] } = useChecklistStages();
  const { data: checklistItems = [] } = useProjectChecklistItems(project.id);
  const toggleChecklistTask = useToggleChecklistTask(project.id);
  const checklistStage = stageForStatus(checklistStages, project.status);

  // Fetch tasks for this project
  const { data: installAppts = [] } = useQuery({
    queryKey: ["InstallAppointment"],
    queryFn: () => base44.entities.InstallAppointment.list("date", 500),
  });
  const installEvents = installAppts.filter(a => a.project_id === project.id && a.status !== "cancelled");
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks", project.id],
    queryFn: () => base44.entities.Task.filter({ project_id: project.id })
  });

  // Fetch orders to count unordered items
  const { data: projectOrders = [] } = useQuery({
    queryKey: ["projectOrders", project.id],
    queryFn: () => base44.entities.ProjectOrder.filter({ project_id: project.id })
  });
  const ORDER_COLUMNS_COUNT = 9; // drawer_boxes, fronts, face_frame, panel_stock, case, internal_hardware, inserts, external_hardware, glass
  const orderedCount = projectOrders.filter(o => o.status && !["not_ordered", "not_applicable", "partially_ordered"].includes(o.status)).length;
  const unorderedCount = ORDER_COLUMNS_COUNT - projectOrders.filter(o => o.status === "not_applicable").length - orderedCount;

  const completedTasks = tasks.filter(t => t.status === "completed").length;

  const createTaskMutation = useMutation({
    mutationFn: (data) => base44.entities.Task.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks", project.id] });
      setShowTaskForm(false);
    }
  });

  const createPickupMutation = useMutation({
    mutationFn: (data) => base44.entities.PickupItem.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
      setShowPickupForm(false);
    }
  });
  
  // Calculate progress
  const phases = [
    project.design_complete,
    project.materials_ordered,
    project.production_complete,
    project.installation_complete
  ];
  const completedPhases = phases.filter(Boolean).length;
  const progress = (completedPhases / phases.length) * 100;

  const cardColor = project.card_color;

  return (
    <Link to={createPageUrl("ProjectDetails") + `?id=${project.id}`}>
      <Card
        className="group p-5 bg-white border-0 shadow-sm hover:shadow-lg transition-all duration-300 cursor-pointer overflow-hidden relative"
        style={cardColor ? { borderLeft: `4px solid ${cardColor}` } : undefined}
      >
        <div className="flex items-start justify-between mb-4">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-slate-900 group-hover:text-amber-700 transition-colors">
                {project.project_name}
              </h3>
              <Link 
                to={createPageUrl("Kanban") + `?project=${project.id}`}
                onClick={(e) => e.stopPropagation()}
                className="text-slate-400 hover:text-amber-600 transition-colors"
                title="View on Board"
              >
                <ExternalLink className="w-4 h-4" />
              </Link>
              <span className={cn("text-xs font-medium", priority.color)}>
                • {priority.label}
              </span>
              {unread.total > 0 && <UnreadBadge count={unread.total} className="ml-1" />}
            </div>
            <p className="text-sm text-slate-500">{type} Cabinets</p>
          </div>
          <Badge className={cn("font-medium border-0", status.color)}>
            {status.label}
          </Badge>
        </div>

        <div className="space-y-3 mb-4">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <User className="w-4 h-4 text-slate-400" />
            <span>{project.client_name}</span>
          </div>
          {project.address && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <MapPin className="w-4 h-4 text-slate-400" />
              <span className="truncate">{project.address}</span>
            </div>
          )}
          {project.estimated_completion && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Calendar className="w-4 h-4 text-slate-400" />
              <span>Due {format(parseDate(project.estimated_completion), "MMM d, yyyy")}</span>
              <button
                onClick={(e) => { e.preventDefault(); setShowTimeline(true); }}
                className="ml-auto text-xs flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors"
                title="View Timeline"
              >
                <BarChart3 className="w-3 h-3" /> Timeline
              </button>
            </div>
          )}
          {!project.estimated_completion && (
            <button
              onClick={(e) => { e.preventDefault(); setShowTimeline(true); }}
              className="flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors w-fit"
              title="View Timeline"
            >
              <BarChart3 className="w-3 h-3" /> Timeline
            </button>
          )}
          {(project.install_start_date || project.install_end_date) && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Calendar className="w-4 h-4 text-amber-500" />
              <span className="text-amber-700 font-medium">
                Install: {project.install_start_date ? format(parseDate(project.install_start_date), "MMM d") : "?"}
                {project.install_end_date ? ` – ${format(parseDate(project.install_end_date), "MMM d, yyyy")}` : ""}
              </span>
            </div>
          )}
          {installEvents.length > 0 && (
            <div className="space-y-0.5">
              {installEvents.slice(0, 2).map(ev => (
                <div key={ev.id} className="flex items-center gap-2 text-xs">
                  <Hammer className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />
                  <span className="text-orange-700 font-medium">Install Event</span>
                  <span className="text-slate-500">
                    {ev.date ? format(parseDate(ev.date), "MMM d") : ""}
                    {ev.time ? ` · ${ev.time}` : ""}
                    {(ev.tasks || []).filter(t => t.text).length > 0 ? ` · ${(ev.tasks || []).filter(t => t.text).length} task${(ev.tasks || []).filter(t => t.text).length > 1 ? "s" : ""}` : ""}
                  </span>
                  {ev.crew?.length > 0 && (
                    <span className="text-slate-400 truncate">{ev.crew.join(", ")}</span>
                  )}
                </div>
              ))}
              {installEvents.length > 2 && (
                <p className="text-[10px] text-slate-400 pl-5">+{installEvents.length - 2} more install {installEvents.length - 2 === 1 ? "event" : "events"}</p>
              )}
            </div>
          )}
        </div>

        {/* Tasks */}
        <div className="mb-4 p-3 bg-slate-50 rounded-lg">
          <div className="flex items-center justify-between text-sm font-medium text-slate-700 mb-2">
            <span>Tasks {tasks.length > 0 && `(${completedTasks}/${tasks.length})`}</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
              onClick={(e) => {
                e.preventDefault();
                setShowTaskForm(true);
              }}
            >
              <Plus className="w-3 h-3 mr-1" />
              Add
            </Button>
          </div>
          {tasks.length > 0 ? (
            <div className="space-y-1.5">
              {tasks.slice(0, 3).map((task) => (
                <div key={task.id} className="flex items-center gap-2 text-sm">
                  {task.status === "completed" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  )}
                  <span className={cn(
                    "truncate flex-1",
                    task.status === "completed" ? "line-through text-slate-400" : "text-slate-700"
                  )}>
                    {task.title}
                  </span>
                  {task.priority === "high" && task.status !== "completed" && (
                    <Badge variant="outline" className="text-xs py-0 bg-amber-50 text-amber-700 border-amber-200">
                      High
                    </Badge>
                  )}
                </div>
              ))}
              {tasks.length > 3 && (
                <p className="text-xs text-slate-400">+{tasks.length - 3} more tasks</p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No tasks yet</p>
          )}
        </div>

        {/* Stage checklist for the current stage */}
        {checklistStage && (checklistStage.tasks || []).length > 0 && (
          <CardChecklist
            stage={checklistStage}
            items={checklistItems}
            onToggle={toggleChecklistTask}
          />
        )}

        {/* Rooms List */}
        {project.rooms && project.rooms.length > 0 && (
          <div className="mb-4 p-3 bg-slate-50 rounded-lg">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-2">
              <DoorOpen className="w-4 h-4 text-slate-400" />
              <span>Rooms ({project.rooms.length})</span>
            </div>
            <div className="space-y-1.5">
              {project.rooms.slice(0, 3).map((room, idx) => (
                <div key={idx} className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">{room.room_name}</span>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    {room.cabinet_count && <span>{room.cabinet_count} cabinets</span>}
                    {room.style && <Badge variant="outline" className="text-xs py-0">{room.style}</Badge>}
                  </div>
                </div>
              ))}
              {project.rooms.length > 3 && (
                <p className="text-xs text-slate-400">+{project.rooms.length - 3} more rooms</p>
              )}
            </div>
          </div>
        )}

        {/* Chat Photos */}
        {(() => {
          const photos = (project.files || []).filter(f => {
            const ext = (f.name || '').split('.').pop().toLowerCase();
            return ['jpg','jpeg','png','gif','webp','svg'].includes(ext) || f.url?.match(/\.(jpg|jpeg|png|gif|webp|svg)/i);
          });
          if (photos.length === 0) return null;
          return (
            <div className="mb-4 p-3 bg-slate-50 rounded-lg">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-2">
                <Image className="w-4 h-4 text-slate-400" />
                <span>Photos ({photos.length})</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {photos.slice(0, 8).map((photo, idx) => (
                  <button key={idx} onClick={e => { e.preventDefault(); setLightboxPhoto(photos.indexOf(photo)); }}
                    className="aspect-square rounded-lg overflow-hidden bg-slate-200 hover:opacity-80 transition-opacity">
                    <img src={photo.url} alt={photo.name} className="w-full h-full object-cover" />
                  </button>
                ))}
                {photos.length > 8 && (
                  <div className="aspect-square rounded-lg bg-slate-200 flex items-center justify-center text-xs text-slate-500 font-medium">
                    +{photos.length - 8}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">Progress</span>
            <span className="font-medium text-slate-700">{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-1.5 bg-slate-100" />
        </div>

        {unorderedCount > 0 && (
          <div className="mt-3 flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-lg">
            <span className="text-xs font-bold text-red-600 bg-red-100 rounded-full w-5 h-5 flex items-center justify-center flex-shrink-0">{unorderedCount}</span>
            <span className="text-xs text-red-700 font-medium">
              {unorderedCount === 1 ? "item" : "items"} still need to be ordered
            </span>
            <Link
              to={createPageUrl("OrdersBoard")}
              onClick={(e) => e.stopPropagation()}
              className="ml-auto text-xs text-red-600 hover:text-red-800 underline font-medium whitespace-nowrap"
            >
              View Orders
            </Link>
          </div>
        )}

        {project.estimated_budget && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-sm text-slate-500">Budget</span>
            <span className="font-semibold text-slate-900">
              ${project.estimated_budget.toLocaleString()}
            </span>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="text-amber-600 hover:text-amber-700 hover:bg-amber-50 h-7 px-2 text-xs"
            onClick={(e) => { e.preventDefault(); setShowPickupForm(true); }}
          >
            <ClipboardList className="w-3 h-3 mr-1" />
            Add Pickup Item
          </Button>
          <div className="flex items-center text-amber-600 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="text-sm font-medium">View Details</span>
            <ChevronRight className="w-4 h-4 ml-1" />
          </div>
        </div>
      </Card>

      <TimelineModal open={showTimeline} onOpenChange={setShowTimeline} project={project} />
      <TaskForm
        open={showTaskForm}
        onOpenChange={setShowTaskForm}
        projectId={project.id}
        projectName={project.project_name}
        onSubmit={(data) => createTaskMutation.mutate(data)}
        isLoading={createTaskMutation.isPending}
      />
      <PickupItemForm
        open={showPickupForm}
        onOpenChange={setShowPickupForm}
        onSubmit={(data) => createPickupMutation.mutate({ ...data, source: "project" })}
        projectId={project.id}
        projectName={project.project_name}
        rooms={project.rooms || []}
        isLoading={createPickupMutation.isPending}
      />

      {/* Photo lightbox */}
      {lightboxPhoto !== null && (() => {
        const photos = (project.files || []).filter(f => {
          const ext = (f.name || '').split('.').pop().toLowerCase();
          return ['jpg','jpeg','png','gif','webp','svg'].includes(ext) || f.url?.match(/\.(jpg|jpeg|png|gif|webp|svg)/i);
        });
        return (
          <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={e => { e.preventDefault(); setLightboxPhoto(null); }}>
            <div className="relative max-w-4xl max-h-full" onClick={e => e.stopPropagation()}>
              <img src={photos[lightboxPhoto]?.url} alt="" className="max-h-[85vh] max-w-full rounded-xl object-contain" />
              <button className="absolute top-2 right-2 bg-black/50 text-white rounded-full p-1.5" onClick={() => setLightboxPhoto(null)}>
                <X className="w-4 h-4" />
              </button>
              {lightboxPhoto > 0 && (
                <button className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full px-3 py-1 text-xl" onClick={() => setLightboxPhoto(i => i - 1)}>‹</button>
              )}
              {lightboxPhoto < photos.length - 1 && (
                <button className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full px-3 py-1 text-xl" onClick={() => setLightboxPhoto(i => i + 1)}>›</button>
              )}
            </div>
          </div>
        );
      })()}
    </Link>
  );
}