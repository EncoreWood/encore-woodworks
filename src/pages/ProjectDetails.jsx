import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { parseDate } from "@/lib/parseDate";
import { usePaneSearch } from "@/lib/paneSearch";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
ArrowLeft, Edit, Trash2, User, Mail, Phone, MapPin, Calendar,
DollarSign, Palette, Wrench, FileText, Loader2, DoorOpen,
ExternalLink, Plus, Eye, PackageOpen, Paintbrush, TreePine, Save, X, Box, Upload, Archive, ArchiveRestore,
ChevronDown, ChevronRight, Pencil
} from "lucide-react";
import { format } from "date-fns";
import ProjectForm from "../components/projects/ProjectForm";
import FileViewer from "../components/projects/FileViewer";
import ProposalForm from "../components/proposals/ProposalForm";
import ProposalViewer from "../components/proposals/ProposalViewer";
import RoomManager from "../components/projects/RoomManager";
import PaymentLog from "../components/projects/PaymentLog";
import NextActionBanner from "../components/projects/NextActionBanner";
import PageSlideWrapper from "@/components/PageSlideWrapper";
import CadDrawingsSection from "../components/cad/CadDrawingsSection";
import ClientPortalTab from "../components/projects/ClientPortalTab";
import GlbViewer from "../components/cad/GlbViewer";
import RoomFilesSection from "../components/projects/RoomFilesSection";
import RoomClientNotes from "../components/projects/RoomClientNotes";
import RoomNotesSection from "../components/projects/RoomNotesSection";
import RoomModelFiles from "../components/projects/RoomModelFiles";
import JobMeasurementsTab from "../components/measurements/JobMeasurementsTab";
import ProjectTimelineSection from "../components/projects/ProjectTimelineSection";
import GoogleFolderButton from "../components/projects/GoogleFolderButton";
import JobPacketsRoomModal from "../components/production/JobPacketsRoomModal";
import RoomWorkspace from "../components/production/room-workspace/RoomWorkspace";
import RoomQuickActions from "../components/projects/RoomQuickActions";
import RoomPickupMissingModal from "../components/pickup/RoomPickupMissingModal";
import RoomSelectionsButton from "../components/projects/RoomSelectionsButton";
import ProjectEmailsTab from "../components/projects/ProjectEmailsTab";
import ProjectChatTab from "../components/projects/ProjectChatTab";
import JobPhotosTab from "../components/projects/JobPhotosTab";
import ProjectOnsiteGallery from "../components/projects/ProjectOnsiteGallery";
import EstimatesProposalTab from "../components/projects/EstimatesProposalTab";
import ProjectFilesPanel from "../components/projects/ProjectFilesPanel";
import ProjectOverviewCards from "../components/projects/ProjectOverviewCards";
import ProjectMeetingsTab from "../components/projects/ProjectMeetingsTab";
import { useProjectNotifications, countsFor } from "@/hooks/useProjectNotifications";
import UnreadBadge from "@/components/projects/UnreadBadge";
import ProjectChecklistsTab from "@/components/projects/checklists/ProjectChecklistsTab";
import RoomProgressBar from "@/components/production/RoomProgressBar";
import { roomProgress } from "@/lib/roomProgress";
import { progressBand } from "@/lib/stagePalette";

const statusConfig = {
  inquiry: { label: "Inquiry", color: "bg-slate-100 text-slate-700" },
  quoted: { label: "Quoted", color: "bg-blue-50 text-blue-700" },
  likely_approved: { label: "Likely to Be Approved", color: "bg-teal-50 text-teal-700" },
  approved: { label: "Approved", color: "bg-emerald-50 text-emerald-700" },
  in_design: { label: "In Design", color: "bg-violet-50 text-violet-700" },
  in_production: { label: "In Production", color: "bg-amber-50 text-amber-700" },
  ready_for_install: { label: "Ready for Install", color: "bg-cyan-50 text-cyan-700" },
  installing: { label: "Installing", color: "bg-orange-50 text-orange-700" },
  completed: { label: "Completed", color: "bg-emerald-50 text-emerald-700" },
  on_hold: { label: "On Hold", color: "bg-red-50 text-red-700" }
};

const typeConfig = {
  kitchen: "Kitchen", bathroom: "Bathroom", closet: "Closet", garage: "Garage",
  office: "Office", laundry: "Laundry", new_construction: "New Construction",
  remodel: "Remodel", custom: "Custom"
};

// Inline date editor for a single field
function InlineDateEdit({ label, value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(value || "");

  const handleSave = () => { onSave(val); setEditing(false); };
  const handleCancel = () => { setVal(value || ""); setEditing(false); };

  if (editing) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-sm text-slate-500">{label}</p>
        <div className="flex items-center gap-2">
          <Input type="date" value={val} onChange={e => setVal(e.target.value)} className="h-8 text-sm w-40" />
          <Button size="icon" className="h-7 w-7 bg-emerald-600 hover:bg-emerald-700" onClick={handleSave}><Save className="w-3 h-3" /></Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={handleCancel}><X className="w-3 h-3" /></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between group">
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="font-medium text-slate-900">{value ? format(parseDate(value), "MMM d, yyyy") : <span className="text-slate-400 text-sm">Not set</span>}</p>
      </div>
      <Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover:opacity-100" onClick={() => { setVal(value || ""); setEditing(true); }}>
        <Edit className="w-3 h-3" />
      </Button>
    </div>
  );
}

export default function ProjectDetails() {
  const queryClient = useQueryClient();
  const urlParams = new URLSearchParams(usePaneSearch());
  const projectId = urlParams.get("id");

  const [currentUser, setCurrentUser] = useState(null);
  const [activeTab, setActiveTab] = useState("project");
  const [showEditForm, setShowEditForm] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showProposalForm, setShowProposalForm] = useState(false);
  const [showProposalView, setShowProposalView] = useState(false);
  const [showRoomManager, setShowRoomManager] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [editingRoomIndex, setEditingRoomIndex] = useState(null);
  // inline section editing
  const [editingSection, setEditingSection] = useState(null); // 'notes', 'budget', 'client'
  const [sectionDraft, setSectionDraft] = useState({});
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [showPhotos, setShowPhotos] = useState(false);
  const [viewingRoomGlb, setViewingRoomGlb] = useState(null); // { url, name }
  const [uploadingRoomGlbIdx, setUploadingRoomGlbIdx] = useState(null);
  const [roomGlbPickerIdx, setRoomGlbPickerIdx] = useState(null);
  // Per-room expand/collapse state (session only — defaults to all collapsed)
  const [expandedRooms, setExpandedRooms] = useState(() => new Set());
  // Room index whose combined two-pane workspace is open (null = closed)
  const [workspaceRoomIdx, setWorkspaceRoomIdx] = useState(null);

  useEffect(() => { base44.auth.me().then(u => setCurrentUser(u)).catch(() => {}); }, []);

  const { data: productionItems = [] } = useQuery({
    queryKey: ["productionItems", projectId],
    queryFn: () => base44.entities.ProductionItem.filter({ project_id: projectId }),
    enabled: !!projectId,
    staleTime: 30_000,
  });

  const { data: meetings = [] } = useQuery({
    queryKey: ["portalMeetings", projectId],
    queryFn: () => base44.entities.PortalMeeting.filter({ project_id: projectId }),
    enabled: !!projectId,
    staleTime: 30000,
  });

  const { data: project, isLoading } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => base44.entities.Project.filter({ id: projectId }).then((res) => res[0]),
    enabled: !!projectId,
    staleTime: 30000
  });

  // Per-room production progress, so every room row shows its own bar.
  // Same filtering + mapping as the Room Workspace header bar.
  const roomProgressList = useMemo(() => {
    const rooms = project?.rooms || [];
    return rooms.map((room, idx) => {
      const name = room.room_name || `Room ${idx + 1}`;
      const roomItems = (productionItems || []).filter(
        (i) => i.project_id === project.id && i.room_name === name && !i.is_job_info && !i.is_merged
      );
      return roomProgress(roomItems);
    });
  }, [project?.rooms, project?.id, productionItems]);

  const startedRooms = roomProgressList.filter((r) => r.cardCount > 0);
  const completeRoomCount = startedRooms.filter((r) => r.pct === 100).length;
  const overallRoomPct = startedRooms.length
    ? Math.round(startedRooms.reduce((s, r) => s + r.pct, 0) / startedRooms.length)
    : 0;

  const { data: proposal } = useQuery({
    queryKey: ["proposal", projectId],
    queryFn: () => base44.entities.Proposal.filter({ project_id: projectId }).then((res) => res[0]),
    enabled: !!projectId,
    staleTime: 30000
  });

  const { data: projectOrders = [] } = useQuery({
    queryKey: ["projectOrders", projectId],
    queryFn: () => base44.entities.ProjectOrder.filter({ project_id: projectId }),
    enabled: !!projectId,
    staleTime: 30000
  });

  const { data: linkedPresentations = [] } = useQuery({
    queryKey: ["presentations_for_project", projectId],
    queryFn: () => base44.entities.Presentation.filter({ project_id: projectId }),
    enabled: !!projectId,
    staleTime: 30000
  });

  const { data: notifData } = useProjectNotifications();

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.Project.update(projectId, data),
    onMutate: async (data) => {
      await queryClient.cancelQueries({ queryKey: ["project", projectId] });
      const previous = queryClient.getQueryData(["project", projectId]);
      queryClient.setQueryData(["project", projectId], old => old ? { ...old, ...data } : old);
      return { previous };
    },
    onError: (_err, _data, context) => {
      if (context?.previous) queryClient.setQueryData(["project", projectId], context.previous);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setShowEditForm(false);
      setEditingSection(null);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: () => base44.entities.Project.delete(projectId),
    onSuccess: () => { window.location.href = createPageUrl("Kanban"); }
  });

  const saveProposalMutation = useMutation({
    mutationFn: (data) => proposal ? base44.entities.Proposal.update(proposal.id, data) : base44.entities.Proposal.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["proposal", projectId] });
      setShowProposalForm(false);
    }
  });

  const handleSaveRoom = (roomData) => {
    const updatedRooms = [...(project.rooms || [])];
    const oldName = editingRoomIndex !== null ? project.rooms?.[editingRoomIndex]?.room_name : null;
    if (editingRoomIndex !== null) updatedRooms[editingRoomIndex] = roomData;
    else updatedRooms.push(roomData);
    // A room rename must follow through to the production cards already filed under the old name
    if (oldName && roomData.room_name && oldName !== roomData.room_name) {
      base44.entities.ProductionItem
        .updateMany({ project_id: project.id, room_name: oldName }, { $set: { room_name: roomData.room_name } })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["productionItems"] });
          queryClient.invalidateQueries({ queryKey: ["productionItemsAll"] });
        })
        .catch(() => {});
      // Room files are filed under the room name too — keep them attached after a rename
      base44.entities.RoomFile
        .updateMany({ project_id: project.id, room_name: oldName }, { $set: { room_name: roomData.room_name } })
        .then(() => queryClient.invalidateQueries({ queryKey: ["roomFiles", project.id] }))
        .catch(() => {});
    }
    updateMutation.mutate({ rooms: updatedRooms });
    setShowRoomManager(false);
    setEditingRoom(null);
    setEditingRoomIndex(null);
  };

  const handleRoomGlbUpload = async (e, roomIdx) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRoomGlbIdx(roomIdx);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    const fresh = queryClient.getQueryData(["project", projectId]);
    const updatedRooms = [...((fresh || project).rooms || [])];
    updatedRooms[roomIdx] = { ...updatedRooms[roomIdx], glb_url: file_url, glb_name: file.name };
    updateMutation.mutate({ rooms: updatedRooms });
    setUploadingRoomGlbIdx(null);
    e.target.value = "";
  };

  const handleDeleteRoom = (index) => {
    if (confirm("Delete this room?")) {
      updateMutation.mutate({ rooms: project.rooms.filter((_, i) => i !== index) });
    }
  };

  const startEditSection = (section) => {
    setSectionDraft({
      notes: project.notes || "",
      estimated_budget: project.estimated_budget || "",
      actual_cost: project.actual_cost || "",
      deposit_paid: project.deposit_paid || "",
    });
    setEditingSection(section);
  };

  if (!projectId) {
    // No ID in URL — redirect straight back to Kanban
    window.location.replace(createPageUrl("Kanban"));
    return null;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
        <h2 className="text-xl font-semibold text-slate-700 mb-4">Project not found</h2>
        <Link to={createPageUrl("Kanban")}>
          <Button variant="outline"><ArrowLeft className="w-4 h-4 mr-2" />Back to Projects</Button>
        </Link>
      </div>
    );
  }

  const status = statusConfig[project.status] || statusConfig.inquiry;
  const type = typeConfig[project.project_type] || project.project_type;

  const clientName = project.home_owner?.name || project.client_name || project.project_name;
  const clientEmail = project.home_owner?.email || project.client_email;
  const clientPhone = project.home_owner?.phone || project.client_phone;

  const unread = countsFor(project, notifData);
  const handleTabClick = (key) => {
    setActiveTab(key);
    const channelMap = {
      meetings: ["meeting_read_at"],
      chat: ["chat_read_at"],
      client_relations: ["meeting_read_at", "chat_read_at"],
    };
    const fields = channelMap[key];
    if (fields) {
      const updates = Object.fromEntries(fields.map(f => [f, new Date().toISOString()]));
      base44.entities.Project.update(projectId, updates)
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["project", projectId] });
          queryClient.invalidateQueries({ queryKey: ["projects"] });
          queryClient.invalidateQueries({ queryKey: ["project_notifications"] });
        })
        .catch(() => {});
    }
  };

  return (
    <PageSlideWrapper>
    {/* Fills the tab's own height instead of 100vh, so the page can't be scrolled
        past its content into an empty grey band. */}
    <div className="min-h-full bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 py-3 sm:px-6 sm:py-8 lg:px-8">
        {/* Header — Client Info */}
        <div className="mb-3 sm:mb-6">
          <Link to={createPageUrl("Kanban")} className="inline-flex items-center text-sm text-slate-500 hover:text-slate-700 mb-3">
            <ArrowLeft className="w-4 h-4 mr-1" />Back to Projects
          </Link>
          <Card className="p-6 bg-white border-0 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              {/* Left: Project name + client info */}
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 truncate">{project.project_name}</h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5">
                  {clientName && (
                    <span className="text-sm font-medium text-slate-600">{clientName}</span>
                  )}
                  {clientEmail && (
                    <a href={`mailto:${clientEmail}`} className="flex items-center gap-1 text-sm text-slate-500 hover:text-amber-600 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />{clientEmail}
                    </a>
                  )}
                  {clientPhone && (
                    <a href={`tel:${clientPhone}`} className="flex items-center gap-1 text-sm text-slate-500 hover:text-amber-600">
                      <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />{clientPhone}
                    </a>
                  )}
                  <span className="text-xs text-slate-400">{type}</span>
                </div>
                {/* Assignments: Project Manager & Drawings */}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  {project.project_manager_name && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 rounded-full px-2.5 py-1">
                      <User className="w-3 h-3" />PM: {project.project_manager_name}
                    </span>
                  )}
                  {project.drawings_name && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-full px-2.5 py-1">
                      <Pencil className="w-3 h-3" />Drawings: {project.drawings_name}
                    </span>
                  )}
                </div>
              </div>
              {/* Right: Status badge + address */}
              <div className="flex flex-col items-start sm:items-end gap-2 flex-shrink-0">
                <Badge className={cn("font-medium border-0 text-sm px-3 py-1", status.color)}>{status.label}</Badge>
                {project.address && (
                  <div className="flex items-start gap-1.5 text-sm text-slate-500">
                    <MapPin className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                    <span className="sm:text-right">{project.address}</span>
                  </div>
                )}
              </div>
            </div>
            {/* Action buttons */}
            <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-100">
              {proposal && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setShowProposalView(true)}><Eye className="w-4 h-4 mr-1.5" />View Proposal</Button>
                  <Button variant="outline" size="sm" onClick={() => setShowProposalForm(true)}><Edit className="w-4 h-4 mr-1.5" />Edit Proposal</Button>
                </>
              )}
              {linkedPresentations.length > 0 && (
                <Link to={createPageUrl("Presentations") + "?mode=editor&id=" + linkedPresentations[0].id}>
                  <Button variant="outline" size="sm"><ExternalLink className="w-4 h-4 mr-1.5" />Presentation</Button>
                </Link>
              )}
              <GoogleFolderButton project={project} onSave={(data) => updateMutation.mutate(data)} isLoading={updateMutation.isPending} />
              <Button variant="outline" size="sm" onClick={() => setShowEditForm(true)}><Edit className="w-4 h-4 mr-1.5" />Edit Project</Button>
              {project.archived ? (
                <Button variant="outline" size="sm" className="text-amber-600 hover:text-amber-700 hover:bg-amber-50" onClick={() => updateMutation.mutate({ archived: false, archived_date: null })}>
                  <ArchiveRestore className="w-4 h-4 mr-1.5" />Restore
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="text-slate-600 hover:text-slate-700 hover:bg-slate-100" onClick={() => { if (confirm(`Archive "${project.project_name}"? It will be removed from active views.`)) updateMutation.mutate({ archived: true, archived_date: new Date().toISOString().split("T")[0] }); }}>
                  <Archive className="w-4 h-4 mr-1.5" />Archive
                </Button>
              )}
              <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => setShowDeleteDialog(true)}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </Card>
        </div>

        <NextActionBanner project={project} onSave={(data) => updateMutation.mutate(data)} />

        {/* Tabs */}
        {currentUser?.role === "admin" && (
          <div className="no-scrollbar mb-3 flex gap-1 overflow-x-auto rounded-xl border border-slate-100 bg-white p-1 shadow-sm [&>*]:flex-shrink-0 sm:mb-6">
            {[
              { key: "project", label: "Project", count: unread.notes, channel: "note_read_at" },
              { key: "info", label: "Project Info" },
              { key: "checklists", label: "Checklists" },
              { key: "onsite", label: "Onsite" },
              { key: "financials", label: "Financials" },
              { key: "client_relations", label: "Client Relations", count: (unread.meetings || 0) + (unread.messages || 0) },
            ].map(t => (
              <button key={t.key} onClick={() => handleTabClick(t.key)}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 ${activeTab === t.key ? "bg-amber-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-800"}`}>
                {t.label}
                {t.count > 0 && <UnreadBadge count={t.count} size="sm" />}
              </button>
            ))}
          </div>
        )}

        {activeTab === "onsite" && currentUser?.role === "admin" && (
          <div className="space-y-6">
            <JobMeasurementsTab project={project} />
            <JobPhotosTab project={project} currentUser={currentUser} />
            <ProjectOnsiteGallery project={project} currentUser={currentUser} />
          </div>
        )}
        {activeTab === "financials" && currentUser?.role === "admin" && (
          <div className="space-y-6">
            <EstimatesProposalTab project={project} />
            <PaymentLog project={project} onSave={(data) => updateMutation.mutate(data)} />
          </div>
        )}
        {activeTab === "client_relations" && currentUser?.role === "admin" && (
          <div className="space-y-6">
            <ClientPortalTab project={project} />
            <ProjectMeetingsTab project={project} />
            <ProjectChatTab project={project} />
            <ProjectEmailsTab project={project} />
          </div>
        )}
        {activeTab === "checklists" && currentUser?.role === "admin" && (
          <ProjectChecklistsTab project={project} currentUser={currentUser} />
        )}
        {(activeTab === "project" || activeTab === "info" || currentUser?.role !== "admin") && (
        <>
        {(activeTab === "project" || currentUser?.role !== "admin") && (
          <ProjectTimelineSection project={project} />
        )}

        {currentUser?.role !== "admin" && (
          <div className="mb-6">
            <ProjectChecklistsTab project={project} currentUser={currentUser} />
          </div>
        )}

        {activeTab === "project" && currentUser?.role === "admin" && (
          <ProjectOverviewCards project={project} meetings={meetings} />
        )}

        <div className={activeTab === "info" ? "grid grid-cols-1 xl:grid-cols-3 items-start gap-6" : "space-y-6"}>
          <div className={activeTab === "info" ? "xl:col-span-2 space-y-6" : "space-y-6"}>
            {/* Rooms */}
            {(activeTab === "info" || currentUser?.role !== "admin") && (
            <Card className="p-6 bg-white border-0 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-semibold text-slate-900">Rooms ({project.rooms?.length || 0})</h2>
                <div className="flex flex-wrap items-center gap-3">
                  {project.rooms?.length > 0 && (
                    <div
                      className="flex items-center gap-2"
                      title={`${completeRoomCount} of ${project.rooms.length} room${project.rooms.length !== 1 ? "s" : ""} finished production · ${overallRoomPct}% overall`}
                    >
                      <span className="text-sm text-slate-500">{completeRoomCount}/{project.rooms.length} complete</span>
                      <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={cn("h-full rounded-full transition-[width] duration-300 ease-out", progressBand(overallRoomPct).fill)}
                          style={{ width: `${overallRoomPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {project.rooms?.length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs h-7 text-slate-600 hover:text-amber-700"
                      onClick={() => {
                        setExpandedRooms(prev => {
                          const allExpanded = prev.size === (project.rooms?.length || 0);
                          if (allExpanded) return new Set();
                          return new Set(project.rooms.map((_, i) => i));
                        });
                      }}
                    >
                      {expandedRooms.size === (project.rooms?.length || 0) ? "Collapse All" : "Expand All"}
                    </Button>
                  )}
                  <Button onClick={() => { setEditingRoom(null); setEditingRoomIndex(null); setShowRoomManager(true); }} size="sm" className="bg-amber-600 hover:bg-amber-700">
                    <Plus className="w-4 h-4 mr-2" />Add Room
                  </Button>
                </div>
              </div>
              {project.rooms?.length > 0 ? (
                <div className="space-y-3">
                  {project.rooms.map((room, idx) => {
                    const isExpanded = expandedRooms.has(idx);
                    const toggleRoom = () => {
                      // Expanding a room opens the combined two-pane Room Workspace
                      if (!expandedRooms.has(idx)) setWorkspaceRoomIdx(idx);
                      setExpandedRooms(prev => {
                        const next = new Set(prev);
                        if (next.has(idx)) next.delete(idx); else next.add(idx);
                        return next;
                      });
                      // Expanding a room reveals its client notes — mark project notes as read (clears the bubble).
                      if (!expandedRooms.has(idx) && unread.notes > 0) {
                        base44.entities.Project.update(projectId, { note_read_at: new Date().toISOString() })
                          .then(() => {
                            queryClient.invalidateQueries({ queryKey: ["project", projectId] });
                            queryClient.invalidateQueries({ queryKey: ["projects"] });
                            queryClient.invalidateQueries({ queryKey: ["project_notifications"] });
                          })
                          .catch(() => {});
                      }
                    };
                    return (
                    <div
                      key={idx}
                      onClick={() => setWorkspaceRoomIdx(idx)}
                      title="Open room"
                      className={cn("p-4 rounded-lg border transition-all hover:border-amber-300 cursor-pointer",
                        room.completed ? "bg-emerald-50 border-emerald-200" : "bg-slate-50 border-slate-100"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox
                          checked={room.completed}
                          onCheckedChange={(checked) => {
                            const updatedRooms = [...project.rooms];
                            updatedRooms[idx] = { ...room, completed: checked, completed_at: checked ? new Date().toISOString() : "" };
                            updateMutation.mutate({ rooms: updatedRooms });
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-0.5 data-[state=checked]:bg-emerald-600 data-[state=checked]:border-emerald-600"
                        />
                        <button type="button" onClick={(e) => { e.stopPropagation(); toggleRoom(); }} className="mt-0.5 flex-shrink-0 text-slate-400 hover:text-amber-600" aria-label={isExpanded ? "Collapse room" : "Expand room"}>
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                        <DoorOpen className={cn("w-5 h-5 mt-0.5", room.completed ? "text-emerald-600" : "text-amber-500")} />
                        <div className="flex-1 min-w-0">
                          <div className="mb-2">
                            <div className="flex items-center gap-2 flex-wrap mb-2">
                              <button type="button" onClick={() => setWorkspaceRoomIdx(idx)} className="text-left" title="Open room workspace">
                                <h3 className={cn("font-medium hover:text-amber-700", room.completed ? "text-emerald-700" : "text-slate-900")}>{room.room_name || `Room ${idx + 1}`}</h3>
                              </button>
                              {room.cabinet_count && <Badge variant="outline" className="text-xs">{room.cabinet_count} cabinets</Badge>}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={(e) => { e.stopPropagation(); setEditingRoom(room); setEditingRoomIndex(idx); setShowRoomManager(true); }}
                                className="h-6 px-2 text-xs text-slate-500 hover:text-amber-700"
                                title="Edit room"
                              >
                                <Edit className="w-3 h-3" />
                              </Button>
                              {/* This room's production progress — matches the Room Workspace bar */}
                              <RoomProgressBar
                                items={(productionItems || []).filter(
                                  (i) => i.project_id === project.id && i.room_name === (room.room_name || `Room ${idx + 1}`) && !i.is_job_info
                                )}
                                label=""
                                className="ml-auto w-[104px]"
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              <JobPacketsRoomModal
                                project={project}
                                roomName={room.room_name || `Room ${idx + 1}`}
                                items={productionItems}
                                currentUser={currentUser}
                              />
                              <RoomPickupMissingModal
                                project={project}
                                roomName={room.room_name || `Room ${idx + 1}`}
                              />
                              <RoomSelectionsButton
                                room={room}
                                roomName={room.room_name || `Room ${idx + 1}`}
                                project={project}
                                roomIndex={idx}
                              />
                              {room.glb_url ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      // Project + room context turns on the cabinet side panel in the viewer
                                      setViewingRoomGlb({
                                        url: room.glb_url,
                                        name: room.glb_name || room.room_name,
                                        projectId: project.id,
                                        projectName: project.project_name,
                                        roomName: room.room_name || `Room ${idx + 1}`,
                                      });
                                    }}
                                    className="h-7 text-xs text-violet-600 border-violet-200 hover:bg-violet-50 gap-1"
                                  >
                                    <Box className="w-3 h-3" /> 3D Model View
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const updatedRooms = [...project.rooms];
                                      updatedRooms[idx] = { ...room, glb_url: "", glb_name: "" };
                                      updateMutation.mutate({ rooms: updatedRooms });
                                    }}
                                    className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => { e.stopPropagation(); setRoomGlbPickerIdx(idx); }}
                                  className="h-7 text-xs text-slate-500 border-slate-200 hover:text-violet-600 hover:border-violet-200 gap-1"
                                >
                                  {uploadingRoomGlbIdx === idx ? <Loader2 className="w-3 h-3 animate-spin" /> : <Box className="w-3 h-3" />}
                                  3D
                                </Button>
                              )}
                              <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); handleDeleteRoom(idx); }} className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50">
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                          {isExpanded && (
                          <div onClick={(e) => e.stopPropagation()}>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            {room.style && <div><span className="text-slate-500">Style:</span> <span className="text-slate-700">{room.style}</span></div>}
                            {room.finish && <div><span className="text-slate-500">Finish:</span> <span className="text-slate-700">{room.finish}</span></div>}
                          </div>
                          <RoomFilesSection project={project} roomName={room.room_name || `Room ${idx + 1}`} roomId={`${projectId}_${idx}`} />
                          {room.files?.length > 0 && (
                            <div className="mt-3 space-y-2">
                              <div className="flex items-center justify-between mb-2">
                                <p className="text-xs font-medium text-slate-500">Files ({room.files.length})</p>
                                {room.files.some(f => f.in_production) && (
                                  <Badge className="text-xs bg-blue-100 text-blue-700 border-blue-200">{room.files.filter(f => f.in_production).length} in production</Badge>
                                )}
                              </div>
                              <div className="grid grid-cols-4 gap-2">
                                {room.files.slice(0, 8).map((file, fIdx) => (
                                  <div key={fIdx} className="relative">
                                    {file.url?.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                                      <img src={file.url} alt={file.name} className="w-full h-24 object-cover rounded border border-slate-200" />
                                    ) : (
                                      <div className="w-full h-16 bg-slate-100 rounded border border-slate-200 flex items-center justify-center">
                                        <FileText className="w-4 h-4 text-slate-400" />
                                      </div>
                                    )}
                                    {file.in_production && (
                                      <Badge className="absolute -top-1 -right-1 text-xs bg-blue-600 h-4 px-1">{file.production_stage?.split('_')[0]}</Badge>
                                    )}
                                  </div>
                                ))}
                              </div>
                              {room.files.length > 4 && <p className="text-xs text-slate-500">+{room.files.length - 4} more files</p>}
                              <p className="text-xs text-slate-500">Click room to manage files</p>
                            </div>
                          )}
                          <RoomNotesSection project={project} roomIndex={idx} />
                          <RoomClientNotes project={project} roomName={room.room_name || `Room ${idx + 1}`} />
                          <RoomModelFiles project={project} roomName={room.room_name || `Room ${idx + 1}`} roomId={String(idx)} />
                          </div>
                          )}
                        </div>
                      </div>

                      {workspaceRoomIdx === idx && (
                        <RoomWorkspace
                          project={project}
                          roomName={room.room_name || `Room ${idx + 1}`}
                          items={productionItems}
                          currentUser={currentUser}
                          onClose={() => setWorkspaceRoomIdx(null)}
                          roomActions={
                            <RoomQuickActions
                              project={project}
                              room={room}
                              idx={idx}
                              roomName={room.room_name || `Room ${idx + 1}`}
                              onViewGlb={setViewingRoomGlb}
                              onAttachGlb={() => setRoomGlbPickerIdx(idx)}
                              onDelete={() => { setWorkspaceRoomIdx(null); handleDeleteRoom(idx); }}
                              showPickup={false}
                            />
                          }
                        />
                      )}
                    </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-500 text-center py-8">No rooms added yet. Click "Add Room" to get started.</p>
              )}
            </Card>
            )}
          </div>

          {activeTab === "info" && (
            <ProjectFilesPanel project={project} onSave={(data) => updateMutation.mutate(data)} />
          )}

          {activeTab !== "info" && (
          <div className="space-y-6">
            {/* Job Photos */}
            {(() => {
              const jobPhotos = (project.files || []).filter(f => f.tag === 'job_photo');
              const allPhotos = (project.files || []).filter(f => f.url?.match(/\.(jpg|jpeg|png|gif|webp)$/i));
              const photos = jobPhotos.length > 0 ? jobPhotos : allPhotos;
              if (photos.length === 0) return null;
              return (
                <Card className="p-6 bg-white border-0 shadow-sm">
                  <button className="flex items-center justify-between w-full" onClick={() => setShowPhotos(p => !p)}>
                    <h2 className="text-lg font-semibold text-slate-900">Job Photos ({photos.length})</h2>
                    <span className="text-sm text-amber-600">{showPhotos ? "Hide" : "View"}</span>
                  </button>
                  {showPhotos && (
                    <div className="grid grid-cols-4 md:grid-cols-6 gap-2 mt-4">
                      {photos.map((photo, idx) => (
                        <button key={idx} onClick={() => setLightboxPhoto({ ...photo, allPhotos: photos, idx })} className="focus:outline-none">
                          <img src={photo.url} alt={photo.name} className="w-full h-28 object-cover rounded-lg border border-slate-200 hover:opacity-90 transition-opacity" />
                        </button>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })()}

            {/* Payment Log — admins use the Financials tab; still shown inline for non-admins */}
            {currentUser?.role !== "admin" && <PaymentLog project={project} onSave={(data) => updateMutation.mutate(data)} />}
          </div>
          )}
        </div>

        {activeTab !== "info" && (<>
        {/* Full-width sections below grid */}
        {/* Specifications */}
        {(project.cabinet_style || project.hardware_type || project.finish || project.wood_types?.length > 0 || project.project_url || project.notes) && (
          <Card className="p-6 bg-white border-0 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">Specifications</h2>
              <Button size="sm" variant="outline" onClick={() => setShowEditForm(true)} className="gap-1 text-xs h-7">
                <Edit className="w-3 h-3" />Edit
              </Button>
            </div>
            <div className="space-y-4">
              {project.cabinet_style && (
                <div className="flex items-start gap-3">
                  <Palette className="w-5 h-5 text-slate-400 mt-0.5" />
                  <div><p className="text-sm text-slate-500">Cabinet Style</p><p className="font-medium text-slate-900">{project.cabinet_style}</p></div>
                </div>
              )}
              {project.hardware_type && (
                <div className="flex items-start gap-3">
                  <Wrench className="w-5 h-5 text-slate-400 mt-0.5" />
                  <div><p className="text-sm text-slate-500">Hardware</p><p className="font-medium text-slate-900">{project.hardware_type}</p></div>
                </div>
              )}
              {project.finish && (
                <div className="flex items-start gap-3">
                  <Paintbrush className="w-5 h-5 text-slate-400 mt-0.5" />
                  <div><p className="text-sm text-slate-500">Finish</p><p className="font-medium text-slate-900">{project.finish}</p></div>
                </div>
              )}
              {project.wood_types?.length > 0 && (
                <div className="flex items-start gap-3">
                  <TreePine className="w-5 h-5 text-slate-400 mt-0.5" />
                  <div>
                    <p className="text-sm text-slate-500">Wood Types</p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {project.wood_types.map((wood, idx) => (
                        <Badge key={idx} variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">{wood}</Badge>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {project.project_url && (
                <div className="flex items-start gap-3">
                  <ExternalLink className="w-5 h-5 text-slate-400 mt-0.5" />
                  <div>
                    <p className="text-sm text-slate-500">Project URL</p>
                    <a href={project.project_url} target="_blank" rel="noopener noreferrer" className="font-medium text-amber-600 hover:text-amber-700 underline">{project.project_url}</a>
                  </div>
                </div>
              )}
              {project.notes && (
                <div className="flex items-start gap-3">
                  <FileText className="w-5 h-5 text-slate-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm text-slate-500">Notes</p>
                    {editingSection === "notes" ? (
                      <div className="space-y-2 mt-1">
                        <Textarea value={sectionDraft.notes} onChange={e => setSectionDraft(d => ({...d, notes: e.target.value}))} rows={3} className="text-sm" />
                        <div className="flex gap-2">
                          <Button size="sm" className="h-7 bg-emerald-600 hover:bg-emerald-700" onClick={() => updateMutation.mutate({ notes: sectionDraft.notes })}>Save</Button>
                          <Button size="sm" variant="outline" className="h-7" onClick={() => setEditingSection(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between group">
                        <p className="text-slate-700 whitespace-pre-wrap flex-1">{project.notes}</p>
                        <Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover:opacity-100 flex-shrink-0" onClick={() => startEditSection("notes")}>
                          <Edit className="w-3 h-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Project Files (non-admins — admins use the Project Info tab) */}
        {currentUser?.role !== "admin" && project.files && project.files.filter(f => { const ext = (f.name||"").toLowerCase().split('.').pop(); return f.tag !== "cad_dxf" && f.tag !== "cad_file" && ext !== "dxf" && ext !== "glb" && ext !== "gltf"; }).length > 0 && (
          <Card className="p-6 bg-white border-0 shadow-sm">
            {(() => { const nonCadFiles = project.files.filter(f => { const ext = (f.name||"").toLowerCase().split('.').pop(); return f.tag !== "cad_dxf" && f.tag !== "cad_file" && ext !== "dxf" && ext !== "glb" && ext !== "gltf"; }); return (<>
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Project Files ({nonCadFiles.length})</h2>
              <div className="space-y-4">
                {nonCadFiles.map((file, idx) => <FileViewer key={idx} file={file} />)}
              </div>
            </>); })()}
          </Card>
        )}

        {/* CAD Drawings */}
        <CadDrawingsSection project={project} currentUser={currentUser} onSave={(data) => updateMutation.mutateAsync(data)} />
        </>)}

        </>
        )}

        {/* Edit Form */}
        <ProjectForm open={showEditForm} onOpenChange={setShowEditForm} onSubmit={(data) => updateMutation.mutate(data)} initialData={project} isLoading={updateMutation.isPending} />

        {/* Proposal Form */}
        <Dialog open={showProposalForm} onOpenChange={setShowProposalForm}>
          <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{proposal ? "Edit Proposal" : "Create Proposal"}</DialogTitle></DialogHeader>
            <ProposalForm proposal={proposal} project={project} onSave={(data) => saveProposalMutation.mutate(data)} onCancel={() => setShowProposalForm(false)} />
          </DialogContent>
        </Dialog>

        {/* Proposal Viewer */}
        <Dialog open={showProposalView} onOpenChange={setShowProposalView}>
          <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Proposal - {project.project_name}</DialogTitle></DialogHeader>
            <ProposalViewer proposal={proposal} />
          </DialogContent>
        </Dialog>

        {/* Room Manager */}
        <RoomManager open={showRoomManager} onOpenChange={setShowRoomManager} room={editingRoom} roomIndex={editingRoomIndex} project={project} onSave={handleSaveRoom} currentUser={currentUser} />

        {/* Room GLB Viewer */}
        {viewingRoomGlb && (
          <GlbViewer
            file={viewingRoomGlb}
            projectId={viewingRoomGlb.projectId}
            projectName={viewingRoomGlb.projectName}
            roomName={viewingRoomGlb.roomName}
            onClose={() => setViewingRoomGlb(null)}
          />
        )}

        {/* Room 3D Picker */}
        {roomGlbPickerIdx !== null && (() => {
          const cadGlbs = (project.files || []).filter(f => {
            const ext = (f.name || "").toLowerCase().split('.').pop();
            return ext === "glb" || ext === "gltf";
          });
          return (
            <Dialog open onOpenChange={() => setRoomGlbPickerIdx(null)}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Attach 3D Model to {project.rooms?.[roomGlbPickerIdx]?.room_name || "Room"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  {cadGlbs.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">From CAD Drawings</p>
                      <div className="space-y-2">
                        {cadGlbs.map((f, i) => (
                          <button
                            key={i}
                            onClick={() => {
                              const idx = roomGlbPickerIdx;
                              setRoomGlbPickerIdx(null);
                              const fresh = queryClient.getQueryData(["project", projectId]);
                              const updatedRooms = [...((fresh || project).rooms || [])];
                              updatedRooms[idx] = { ...updatedRooms[idx], glb_url: f.url, glb_name: f.name };
                              updateMutation.mutate({ rooms: updatedRooms });
                            }}
                            className="w-full flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:border-violet-300 hover:bg-violet-50 transition-all text-left"
                          >
                            <Box className="w-5 h-5 text-violet-500 flex-shrink-0" />
                            <span className="text-sm font-medium text-slate-800 truncate">{f.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className={cadGlbs.length > 0 ? "border-t pt-3" : ""}>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Upload New</p>
                    <label className="cursor-pointer">
                      <input type="file" accept=".glb,.gltf" className="hidden" onChange={(e) => { const idx = roomGlbPickerIdx; setRoomGlbPickerIdx(null); handleRoomGlbUpload(e, idx); }} />
                      <span className="flex items-center justify-center gap-2 w-full h-10 rounded-lg border-2 border-dashed border-slate-300 hover:border-violet-400 hover:bg-violet-50 text-sm text-slate-500 hover:text-violet-600 transition-colors">
                        <Upload className="w-4 h-4" /> Upload .glb / .gltf
                      </span>
                    </label>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          );
        })()}

        {/* Photo Lightbox */}
        {lightboxPhoto && (
          <div className="fixed inset-0 z-[9999] bg-black/90 flex items-center justify-center p-4" onClick={() => setLightboxPhoto(null)}>
            <div className="relative max-w-5xl max-h-full" onClick={e => e.stopPropagation()}>
              <img src={lightboxPhoto.url} alt={lightboxPhoto.name} className="max-h-[90vh] max-w-full rounded-xl object-contain" />
              <button className="absolute top-2 right-2 bg-black/50 text-white rounded-full p-1.5" onClick={() => setLightboxPhoto(null)}>
                <X className="w-4 h-4" />
              </button>
              {lightboxPhoto.allPhotos && lightboxPhoto.idx > 0 && (
                <button className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full px-3 py-2 text-2xl leading-none"
                  onClick={e => { e.stopPropagation(); const prev = lightboxPhoto.allPhotos[lightboxPhoto.idx - 1]; setLightboxPhoto({ ...prev, allPhotos: lightboxPhoto.allPhotos, idx: lightboxPhoto.idx - 1 }); }}>‹</button>
              )}
              {lightboxPhoto.allPhotos && lightboxPhoto.idx < lightboxPhoto.allPhotos.length - 1 && (
                <button className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 text-white rounded-full px-3 py-2 text-2xl leading-none"
                  onClick={e => { e.stopPropagation(); const next = lightboxPhoto.allPhotos[lightboxPhoto.idx + 1]; setLightboxPhoto({ ...next, allPhotos: lightboxPhoto.allPhotos, idx: lightboxPhoto.idx + 1 }); }}>›</button>
              )}
              {lightboxPhoto.allPhotos && <p className="absolute bottom-2 left-1/2 -translate-x-1/2 text-white/60 text-xs">{lightboxPhoto.idx + 1} / {lightboxPhoto.allPhotos.length}</p>}
            </div>
          </div>
        )}

        {/* Delete Confirmation */}
        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Project</AlertDialogTitle>
              <AlertDialogDescription>Are you sure you want to delete "{project.project_name}"? This action cannot be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => deleteMutation.mutate()} className="bg-red-600 hover:bg-red-700">
                {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

      </div>
    </div>
    </PageSlideWrapper>
  );
}