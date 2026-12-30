import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Clock, Plus, Trash2, Play, Square, Settings, Circle, Coffee,
  Calendar, Pencil, Briefcase, ArrowLeftRight, Sunrise,
  UtensilsCrossed, ChevronDown, ChevronRight, PencilLine, User
} from "lucide-react";
import { format, addWeeks, startOfWeek, endOfWeek, eachDayOfInterval, isWithinInterval } from "date-fns";
import { Link } from "react-router-dom";
import EditRequestDialog from "../components/timesheet/EditRequestDialog";
import EditRequestFixDialog from "../components/timesheet/EditRequestFixDialog";
import EditRequestsReviewCard from "../components/timesheet/EditRequestsReviewCard";
import VacationRequestForm from "../components/team/VacationRequestForm";
import CompanyHolidaysCard from "../components/timesheet/CompanyHolidaysCard";
import ClockInModal from "../components/timesheet/ClockInModal";
import TimePicker from "../components/timesheet/TimePicker";
import TimeDataTab from "../components/timesheet/TimeDataTab";
import PayPeriodsView from "../components/timesheet/PayPeriodsView";
import UsePtoButton from "../components/timesheet/UsePtoButton";
import PayrollTab from "../components/timesheet/PayrollTab";
import GustoTab from "../components/timesheet/GustoTab";
import EndOfDayDialog from "../components/production/EndOfDayDialog";
import { cn } from "@/lib/utils";
import { findMyEmployee } from "@/lib/findMyEmployee";
import { PTO_ACCRUAL_RATE, PTO_HOURS_PER_YEAR } from "@/lib/ptoAccrual";

function useElapsedTime(clockInTime) {
  const [elapsed, setElapsed] = useState("00:00:00");
  useEffect(() => {
    if (!clockInTime) { setElapsed("00:00:00"); return; }
    const tick = () => {
      const diff = Date.now() - clockInTime;
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setElapsed(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [clockInTime]);
  return elapsed;
}

function to12hr(time24) {
  if (!time24) return null;
  const [h, m] = time24.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function calculateHours(clockIn, clockOut) {
  if (!clockIn || !clockOut) return 0;
  const [inH, inM] = clockIn.split(":").map(Number);
  const [outH, outM] = clockOut.split(":").map(Number);
  let minutes = outH * 60 + outM - inH * 60 - inM;
  if (minutes < 0) minutes += 24 * 60; // overnight shift crossed midnight
  return (minutes / 60).toFixed(2);
}

const typeColors = {
  work: "bg-blue-100 text-blue-800",
  pto: "bg-yellow-100 text-yellow-800",
  vacation: "bg-purple-100 text-purple-800",
  sick: "bg-red-100 text-red-800",
  holiday: "bg-teal-100 text-teal-800"
};

function DayRow({ date, entries, isToday, isAdmin, onEdit, onDelete, onDeductLunch, editRequests = [], onRequestEdit, onMarkTimeOff, ptoRequests = [] }) {
  const [expanded, setExpanded] = useState(isToday);
  const dateStr = format(date, "yyyy-MM-dd");
  const pendingRequest = editRequests.find(r => r.status === "pending");
  const lastDecided = [...editRequests].filter(r => r.status !== "pending")
    .sort((a, b) => (b.reviewed_at || "").localeCompare(a.reviewed_at || ""))[0];
  const workEntries = entries.filter(e => e.entry_type === "work");
  const otherEntries = entries.filter(e => e.entry_type !== "work");
  const totalHours = workEntries.reduce((s, e) => s + (e.hours_worked || 0), 0);
  const hasActive = workEntries.some(e => !e.clock_out);
  const hasEntries = entries.length > 0;
  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
  const lunchDeducted = workEntries.some(e => e.notes?.includes("[−30 min lunch]"));
  const canDeductLunch = isAdmin && !lunchDeducted && totalHours >= 5 && workEntries.some(e => e.clock_out);

  return (
    <div className={cn(
      "border rounded-xl overflow-hidden transition-all",
      isToday ? "border-amber-300 shadow-sm" : "border-slate-200",
      isWeekend && !hasEntries ? "opacity-40" : ""
    )}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => hasEntries && setExpanded(e => !e)}
        className={cn(
          "w-full flex items-center gap-3 px-4 py-3 text-left transition-colors",
          isToday ? "bg-amber-50 hover:bg-amber-100" : "bg-white hover:bg-slate-50",
          !hasEntries && "cursor-default"
        )}
      >
        <div className="w-5 flex-shrink-0 text-slate-400">
          {hasEntries ? (expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />) : null}
        </div>
        <div className="w-28 flex-shrink-0">
          <p className={cn("text-sm font-semibold", isToday ? "text-amber-800" : "text-slate-800")}>
            {isToday ? "Today" : format(date, "EEE")}
          </p>
          <p className="text-xs text-slate-500">{format(date, "MMM d")}</p>
        </div>
        <div className="flex-1 flex items-center gap-2 flex-wrap">
          {hasActive && (
            <span className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-100 px-2 py-0.5 rounded-full animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-green-600 inline-block" /> Active
            </span>
          )}
          {otherEntries.map(e => (
            <span key={e.id} className={`text-xs font-semibold px-2 py-0.5 rounded-full uppercase ${typeColors[e.entry_type]}`}>
              {e.entry_type}{e.entry_type === "pto" ? ` · ${(e.hours_worked || 0).toFixed(2)}h` : ""}
            </span>
          ))}
          {workEntries.length > 0 && (
            <span className="text-xs text-slate-500">{workEntries.length} {workEntries.length === 1 ? "entry" : "entries"}</span>
          )}
          {pendingRequest ? (
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
              <PencilLine className="w-3 h-3" /> Edit requested
            </span>
          ) : lastDecided ? (
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${lastDecided.status === "approved" ? "text-green-700 bg-green-100" : "text-red-600 bg-red-100"}`}>
              {lastDecided.status === "approved" ? "Edit accepted" : "Edit declined"}
            </span>
          ) : null}
        </div>
        {totalHours > 0 && (
          <span className={cn("text-sm font-bold px-3 py-1 rounded-full flex-shrink-0",
            totalHours >= 8 ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700")}>
            {totalHours.toFixed(2)} hrs
          </span>
        )}
        {!hasEntries && <span className="text-xs text-slate-400 flex-shrink-0">—</span>}
        {isAdmin && otherEntries.length === 0 && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1 flex-shrink-0 border-slate-300 text-slate-600 hover:bg-purple-50 hover:border-purple-300 hover:text-purple-700"
            onClick={(e) => { e.stopPropagation(); onMarkTimeOff(dateStr); }}
          >
            <Calendar className="w-3 h-3" /> Time Off
          </Button>
        )}
        {!isAdmin && !pendingRequest && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1 flex-shrink-0 border-slate-300 text-slate-600 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-700"
            onClick={(e) => { e.stopPropagation(); onRequestEdit(dateStr); }}
          >
            <PencilLine className="w-3 h-3" /> Request Edit
          </Button>
        )}
      </div>

      {expanded && hasEntries && (
        <div className="border-t border-slate-100 divide-y divide-slate-50 bg-white">
          {canDeductLunch && (
            <div className="px-4 py-2 bg-orange-50 flex items-center justify-between">
              <span className="text-xs text-orange-700 font-medium flex items-center gap-1">
                <UtensilsCrossed className="w-3 h-3" /> No lunch deducted
              </span>
              <Button size="sm" variant="outline" className="h-7 text-xs border-orange-300 text-orange-700 hover:bg-orange-100" onClick={() => onDeductLunch(dateStr, workEntries)}>
                Subtract 30 min Lunch
              </Button>
            </div>
          )}
          {workEntries.map((entry, idx) => (
            <div key={entry.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="w-6 h-6 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                <span className="text-xs font-bold text-amber-700">{idx + 1}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {entry.project_name && (
                    <span className="flex items-center gap-1 text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full">
                      <Briefcase className="w-3 h-3" /> {entry.project_name}
                    </span>
                  )}
                  {entry.notes?.includes("[−30 min lunch]") && (
                    <span className="flex items-center gap-1 text-xs text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
                      <UtensilsCrossed className="w-3 h-3" /> lunch deducted
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-0.5 text-sm text-slate-600">
                  <span className="font-mono text-xs text-slate-700">
                    {to12hr(entry.clock_in) || "—"} {"→"} {entry.clock_out
                      ? to12hr(entry.clock_out)
                      : <span className="text-green-600 animate-pulse font-semibold">Active</span>
                    }
                  </span>
                  {entry.hours_worked != null && (
                    <span className="text-xs bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded-full border border-blue-100">
                      {entry.hours_worked.toFixed(2)} hrs
                    </span>
                  )}
                </div>
                {entry.notes && !entry.notes.includes("[−30 min lunch]") && (
                  <p className="text-xs text-slate-400 mt-0.5 italic">{entry.notes}</p>
                )}
              </div>
              {isAdmin && (
                <div className="flex gap-1 flex-shrink-0">
                  <Button size="sm" variant="ghost" onClick={() => onEdit(entry)} className="text-blue-600 hover:bg-blue-50 h-7 w-7 p-0">
                    <Pencil className="w-3 h-3" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onDelete(entry.id)} className="text-red-500 hover:bg-red-50 h-7 w-7 p-0">
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              )}
            </div>
          ))}
          {otherEntries.map(entry => (
            <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div>
                <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded-full ${typeColors[entry.entry_type]}`}>
                  {entry.entry_type}
                </span>
                {entry.entry_type === "pto" && (
                  <p className={cn("text-xs font-semibold mt-1 ml-1", entry.hours_worked > 0 ? "text-foreground" : "text-destructive")}>
                    {(entry.hours_worked || 0).toFixed(2)} PTO hours{!entry.hours_worked ? " (no hours allocated)" : ""}
                  </p>
                )}
                {entry.notes && <p className="text-xs text-slate-500 mt-0.5 ml-1">{entry.notes}</p>}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {(entry.entry_type === "sick" || (isAdmin && ["pto", "vacation"].includes(entry.entry_type))) && (
                  <UsePtoButton
                    entry={entry}
                    isAdmin={isAdmin}
                    ptoRequest={ptoRequests.find(r =>
                      r.status === "pending" && r.request_type === "sick" && r.use_pto &&
                      r.start_date <= entry.date && r.end_date >= entry.date
                    )}
                  />
                )}
                {isAdmin && (
                  <Button size="sm" variant="ghost" onClick={() => onDelete(entry.id)} className="text-red-500 hover:bg-red-50 h-7 w-7 p-0">
                    <Trash2 className="w-3 h-3" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ClockWidget({ isClockedIn, onBreak, elapsedTime, currentProjectName, todayHours, onClockIn, onClockOut, onSwitch, onStartBreak, onEndBreak, loading }) {
  const working = isClockedIn || onBreak;
  return (
    <div className={cn(
      "rounded-3xl p-8 text-center transition-all shadow-xl",
      onBreak
        ? "bg-gradient-to-br from-amber-500 to-orange-600 text-white"
        : isClockedIn
          ? "bg-gradient-to-br from-green-600 to-emerald-700 text-white"
          : "bg-gradient-to-br from-slate-700 to-slate-900 text-white"
    )}>
      <div className="flex items-center justify-center gap-2 mb-4">
        <span className={cn("w-3 h-3 rounded-full", working ? "bg-green-200 animate-pulse" : "bg-slate-500")} />
        <span className="text-sm font-semibold uppercase tracking-widest opacity-80">
          {onBreak ? "On Break" : isClockedIn ? "Clocked In" : "Clocked Out"}
        </span>
      </div>
      <div className={cn("font-mono font-bold tracking-tight mb-2 tabular-nums", onBreak ? "text-4xl" : "text-6xl")}>
        {isClockedIn ? elapsedTime : onBreak ? "ON BREAK" : "--:--:--"}
      </div>
      {working && currentProjectName && (
        <div className="flex items-center justify-center gap-2 mb-5 opacity-90">
          <Briefcase className="w-4 h-4" />
          <span className="text-lg font-semibold">{currentProjectName}</span>
        </div>
      )}
      {working && !currentProjectName && <div className="mb-5" />}
      {!working && <div className="mb-5" />}
      {todayHours > 0 && (
        <div className="inline-flex items-center gap-1.5 bg-white/20 rounded-full px-4 py-1.5 text-sm font-semibold mb-6">
          <Clock className="w-4 h-4" />
          {todayHours.toFixed(2)} hrs today
        </div>
      )}
      {todayHours === 0 && <div className="mb-6" />}
      {onBreak ? (
        <button onClick={onEndBreak} disabled={loading}
          className="flex items-center gap-2 mx-auto bg-white text-slate-900 font-bold text-lg px-8 py-4 rounded-2xl shadow-lg transition-all active:scale-95 hover:bg-amber-50 disabled:opacity-60">
          <Play className="w-5 h-5 text-green-600" /> End Break
        </button>
      ) : isClockedIn ? (
        <div className="flex gap-3 justify-center">
          <button onClick={onClockOut} disabled={loading}
            className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white font-bold text-lg px-8 py-4 rounded-2xl shadow-lg transition-all active:scale-95 disabled:opacity-60">
            <Square className="w-5 h-5" /> Clock Out
          </button>
          <button onClick={onSwitch} disabled={loading}
            className="flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white font-semibold text-base px-6 py-4 rounded-2xl transition-all active:scale-95 disabled:opacity-60">
            <ArrowLeftRight className="w-5 h-5" /> Switch
          </button>
        </div>
      ) : (
        <button onClick={onClockIn} disabled={loading}
          className="flex items-center gap-3 mx-auto bg-white text-slate-900 font-bold text-xl px-12 py-5 rounded-2xl shadow-lg transition-all active:scale-95 hover:bg-green-50 disabled:opacity-60">
          <Play className="w-6 h-6 text-green-600" /> Clock In
        </button>
      )}

      {/* Break — pauses the clock so break time is not counted as work */}
      {isClockedIn && (
        <button onClick={onStartBreak} disabled={loading}
          className="flex items-center gap-2 mx-auto mt-3 bg-white/20 hover:bg-white/30 text-white font-semibold text-base px-6 py-3 rounded-2xl transition-all active:scale-95 disabled:opacity-60">
          <Coffee className="w-5 h-5" /> Take a Break
        </button>
      )}
    </div>
  );
}

export default function TimeSheet() {
  const queryClient = useQueryClient();

  const [currentUser, setCurrentUser] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [clockInTime, setClockInTime] = useState(null);
  const [openTimeEntryId, setOpenTimeEntryId] = useState(null);
  const [currentProjectName, setCurrentProjectName] = useState(null);
  const [showClockInModal, setShowClockInModal] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [showEndOfDay, setShowEndOfDay] = useState(false);
  const [clockLoading, setClockLoading] = useState(false);
  const [onBreak, setOnBreak] = useState(false);
  const [breakProject, setBreakProject] = useState(null);

  const [currentTab, setCurrentTab] = useState("timecard");
  const [weekOffset, setWeekOffset] = useState(0);
  const [editingEntry, setEditingEntry] = useState(null);
  const [fixingRequest, setFixingRequest] = useState(null);
  const [editForm, setEditForm] = useState({ clock_in: "", clock_out: "", notes: "" });

  const [showAddEntry, setShowAddEntry] = useState(false);
  const [formData, setFormData] = useState({ clock_in: "", clock_out: "", entry_type: "work", notes: "", date: "" });
  const [showAdminVacation, setShowAdminVacation] = useState(false);
  const [timeOffDialog, setTimeOffDialog] = useState(null);
  const [adminVacForm, setAdminVacForm] = useState({ employee_id: "", entry_type: "vacation", date: "", hours_worked: "8", notes: "" });
  const [applyingLunch, setApplyingLunch] = useState(false);
  const [lunchResult, setLunchResult] = useState(null);
  const [requestEditDate, setRequestEditDate] = useState(null);
  const [requestSaving, setRequestSaving] = useState(false);

  const [settingsData, setSettingsData] = useState({
    hours_per_year: PTO_HOURS_PER_YEAR, accrual_rate: PTO_ACCRUAL_RATE,
    pay_period_start_day: 16, pay_period_end_day: 15,
    pay_period_days: 30, work_days: [1, 2, 3, 4],
    work_start_time: "07:00", work_end_time: "17:30", lunch_break_minutes: 30
  });

  const elapsedTime = useElapsedTime(clockInTime);

  const { data: employees = [] } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list()
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list()
  });

  const { data: timeEntries = [] } = useQuery({
    queryKey: ["timeEntries"],
    queryFn: () => base44.entities.TimeEntry.list(),
    refetchInterval: 30000
  });

  const { data: settings = [] } = useQuery({
    queryKey: ["settings"],
    queryFn: () => base44.entities.Settings.filter({ setting_type: "pto_calculation" })
  });

  const { data: allVacations = [] } = useQuery({
    queryKey: ["allVacations"],
    queryFn: () => base44.entities.Vacation.list()
  });

  const { data: editRequests = [] } = useQuery({
    queryKey: ["timeEditRequests"],
    queryFn: () => base44.entities.TimeEditRequest.list(),
    refetchInterval: 30000
  });

  useEffect(() => {
    const unsub = base44.entities.TimeEntry.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
    });
    return unsub;
  }, [queryClient]);

  useEffect(() => {
    const unsub = base44.entities.TimeEditRequest.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ["timeEditRequests"] });
    });
    return unsub;
  }, [queryClient]);

  const handleRequestEdit = async (dateStr, reason) => {
    if (!selectedEmployee || !reason) return;
    setRequestSaving(true);
    try {
      await base44.entities.TimeEditRequest.create({
        employee_id: selectedEmployee.id,
        employee_name: selectedEmployee.full_name,
        date: dateStr,
        reason,
        status: "pending",
        requested_by: currentUser?.full_name || "",
        requested_at: new Date().toISOString()
      });
      queryClient.invalidateQueries({ queryKey: ["timeEditRequests"] });
      setRequestEditDate(null);
    } catch (err) {
      console.error("Failed to submit edit request:", err);
    } finally {
      setRequestSaving(false);
    }
  };

  const reviewEditRequest = async (req, status) => {
    await base44.entities.TimeEditRequest.update(req.id, {
      status,
      reviewed_by: currentUser?.full_name || "Admin",
      reviewed_at: new Date().toISOString()
    });
    queryClient.invalidateQueries({ queryKey: ["timeEditRequests"] });
  };

  // Reads the employee's open entry so the clock widget matches the database —
  // used on load and after the End of Day review clocks someone out.
  const syncOpenEntry = async (employeeId) => {
    if (!employeeId) return;
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const entries = await base44.entities.TimeEntry.filter({ employee_id: employeeId });
    const open = entries.find(e => e.date === todayStr && e.clock_in && !e.clock_out);
    if (open) {
      setOpenTimeEntryId(open.id);
      setOnBreak(false);
      setBreakProject(null);
      setCurrentProjectName(open.project_name || null);
      const [h, m] = open.clock_in.split(":").map(Number);
      const t = new Date(); t.setHours(h, m, 0, 0);
      setClockInTime(t.getTime());
    } else {
      setOpenTimeEntryId(null);
      setCurrentProjectName(null);
      setClockInTime(null);
    }
  };

  useEffect(() => {
    if (!employees.length) return;
    const init = async () => {
      const user = await base44.auth.me();
      setCurrentUser(user);
      // Support ?employee_id= deep link (e.g. "Timesheet" button on the Team page)
      const urlEmpId = new URLSearchParams(window.location.search).get("employee_id");
      const emp = (urlEmpId && employees.find(e => e.id === urlEmpId)) ||
        findMyEmployee(employees, user?.email);
      if (emp) {
        setSelectedEmployee(emp);
        await syncOpenEntry(emp.id);
      }
    };
    init();
  }, [employees]);

  const createEntryMutation = useMutation({
    mutationFn: (data) => base44.entities.TimeEntry.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
      setShowAddEntry(false);
      setFormData({ clock_in: "", clock_out: "", entry_type: "work", notes: "", date: "" });
    }
  });

  const deleteEntryMutation = useMutation({
    mutationFn: (id) => base44.entities.TimeEntry.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["timeEntries"] })
  });

  const updateEntryMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.TimeEntry.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["timeEntries"] }); setEditingEntry(null); }
  });

  const updateSettingsMutation = useMutation({
    mutationFn: (data) => settings[0]
      ? base44.entities.Settings.update(settings[0].id, data)
      : base44.entities.Settings.create({ setting_type: "pto_calculation", ...data }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings"] })
  });

  const doClockIn = async ({ project_id, project_name }) => {
    if (!selectedEmployee) return;
    setClockLoading(true);
    const now = new Date();
    const entry = await base44.entities.TimeEntry.create({
      employee_id: selectedEmployee.id,
      employee_name: selectedEmployee.full_name,
      date: format(now, "yyyy-MM-dd"),
      clock_in: format(now, "HH:mm"),
      entry_type: "work",
      project_id: project_id || null,
      project_name: project_name || null,
      notes: ""
    });
    setOpenTimeEntryId(entry.id);
    setClockInTime(now.getTime());
    setCurrentProjectName(project_name || null);
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
    setClockLoading(false);
  };

  const handleClockOut = async () => {
    if (!clockInTime || !openTimeEntryId) return;
    setClockLoading(true);
    const now = new Date();
    const clockOutStr = format(now, "HH:mm");
    const clockInStr = format(new Date(clockInTime), "HH:mm");
    const hours = calculateHours(clockInStr, clockOutStr);
    await base44.entities.TimeEntry.update(openTimeEntryId, {
      clock_out: clockOutStr,
      hours_worked: parseFloat(hours)
    });
    setClockInTime(null);
    setOpenTimeEntryId(null);
    setCurrentProjectName(null);
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
    setClockLoading(false);
  };

  // Break: closes the current entry so break time is not paid, then clocks back in on return
  const handleStartBreak = async () => {
    if (!clockInTime || !openTimeEntryId) return;
    setClockLoading(true);
    const now = new Date();
    const clockOutStr = format(now, "HH:mm");
    const clockInStr = format(new Date(clockInTime), "HH:mm");
    const hours = calculateHours(clockInStr, clockOutStr);
    const entry = timeEntries.find(e => e.id === openTimeEntryId);
    await base44.entities.TimeEntry.update(openTimeEntryId, {
      clock_out: clockOutStr,
      hours_worked: parseFloat(hours)
    });
    setBreakProject({ project_id: entry?.project_id || null, project_name: entry?.project_name || null });
    setOnBreak(true);
    setClockInTime(null);
    setOpenTimeEntryId(null);
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
    setClockLoading(false);
  };

  const handleEndBreak = async () => {
    if (!selectedEmployee) return;
    setClockLoading(true);
    const now = new Date();
    const entry = await base44.entities.TimeEntry.create({
      employee_id: selectedEmployee.id,
      employee_name: selectedEmployee.full_name,
      date: format(now, "yyyy-MM-dd"),
      clock_in: format(now, "HH:mm"),
      entry_type: "work",
      project_id: breakProject?.project_id || null,
      project_name: breakProject?.project_name || null,
      notes: ""
    });
    setOpenTimeEntryId(entry.id);
    setClockInTime(now.getTime());
    setCurrentProjectName(breakProject?.project_name || null);
    setOnBreak(false);
    setBreakProject(null);
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
    setClockLoading(false);
  };

  const handleSwitchProject = async ({ project_id, project_name }) => {
    if (clockInTime && openTimeEntryId) {
      const now = new Date();
      const clockOutStr = format(now, "HH:mm");
      const clockInStr = format(new Date(clockInTime), "HH:mm");
      const hours = calculateHours(clockInStr, clockOutStr);
      await base44.entities.TimeEntry.update(openTimeEntryId, {
        clock_out: clockOutStr,
        hours_worked: parseFloat(hours)
      });
    }
    await doClockIn({ project_id, project_name });
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
  };

  // Admin quick-mark: flag a single day as vacation or sick for the selected employee
  const markTimeOff = async () => {
    if (!selectedEmployee || !timeOffDialog) return;
    await base44.entities.TimeEntry.create({
      employee_id: selectedEmployee.id,
      employee_name: selectedEmployee.full_name,
      date: timeOffDialog.date,
      entry_type: timeOffDialog.use_pto ? "pto" : timeOffDialog.type,
      hours_worked: parseFloat(timeOffDialog.hours) || 0,
      notes: timeOffDialog.notes ||
        `${timeOffDialog.type === "sick" ? "Sick day" : "Vacation"}${timeOffDialog.use_pto ? " (PTO)" : ""} — marked by ${currentUser?.full_name || "admin"}`,
      approved: true
    });
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
    setTimeOffDialog(null);
  };

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const employeeEntries = selectedEmployee ? timeEntries.filter(e => e.employee_id === selectedEmployee.id) : [];
  const todayCompletedHours = employeeEntries.filter(e => e.date === todayStr && e.entry_type === "work" && e.clock_out)
    .reduce((s, e) => s + (e.hours_worked || 0), 0);

  const today = new Date();
  const baseDate = addWeeks(today, weekOffset);
  const weekStart = startOfWeek(baseDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(baseDate, { weekStartsOn: 1 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const weekTotal = employeeEntries.filter(e =>
    e.entry_type === "work" &&
    e.date >= format(weekStart, "yyyy-MM-dd") &&
    e.date <= format(weekEnd, "yyyy-MM-dd")
  ).reduce((s, e) => s + (e.hours_worked || 0), 0);
  const weekPtoTotal = employeeEntries.filter(e =>
    (e.entry_type === "pto" || e.entry_type === "vacation") &&
    e.date >= format(weekStart, "yyyy-MM-dd") &&
    e.date <= format(weekEnd, "yyyy-MM-dd")
  ).reduce((s, e) => s + (e.hours_worked || 0), 0);
  const weekHolidayTotal = employeeEntries.filter(e =>
    e.entry_type === "holiday" &&
    e.date >= format(weekStart, "yyyy-MM-dd") &&
    e.date <= format(weekEnd, "yyyy-MM-dd")
  ).reduce((s, e) => s + (e.hours_worked || 0), 0);

  const getPayPeriodDates = () => {
    const startDay = settings[0]?.pay_period_start_day || 16;
    const endDay = settings[0]?.pay_period_end_day || 15;
    const date = today;
    const currentDay = date.getDate();
    let periodStart, periodEnd;
    if (currentDay >= startDay) {
      periodStart = new Date(date.getFullYear(), date.getMonth(), startDay);
      periodEnd = new Date(date.getFullYear(), date.getMonth() + 1, endDay);
    } else {
      periodStart = new Date(date.getFullYear(), date.getMonth() - 1, startDay);
      periodEnd = new Date(date.getFullYear(), date.getMonth(), endDay);
    }
    return { periodStart, periodEnd };
  };

  const { periodStart, periodEnd } = getPayPeriodDates();

  const getEmployeeHoursForPeriod = (employeeId) => {
    const { periodStart, periodEnd } = getPayPeriodDates();
    const entries = timeEntries.filter(e =>
      e.employee_id === employeeId &&
      isWithinInterval(new Date(e.date + "T00:00:00"), { start: periodStart, end: periodEnd }) &&
      e.entry_type === "work"
    );
    let totalHours = 0, regularHours = 0, overtimeHours = 0;
    const weeklyHours = {};
    entries.forEach(entry => {
      // Bucket by calendar week starting Monday — matches OT calc everywhere else
      const d = new Date(entry.date + "T00:00:00");
      const dow = (d.getDay() + 6) % 7; // 0 = Monday
      const weekMonday = new Date(d);
      weekMonday.setDate(d.getDate() - dow);
      const weekKey = format(weekMonday, "yyyy-MM-dd");
      if (!weeklyHours[weekKey]) weeklyHours[weekKey] = 0;
      weeklyHours[weekKey] += entry.hours_worked || 0;
      totalHours += entry.hours_worked || 0;
    });
    Object.values(weeklyHours).forEach(weekly => {
      if (weekly > 40) { regularHours += 40; overtimeHours += weekly - 40; }
      else regularHours += weekly;
    });
    return { totalHours, regularHours, overtimeHours };
  };

  const getClockedInEmployees = () => {
    const todayEntries = timeEntries.filter(e => e.date === todayStr && e.entry_type === "work");
    return employees.map(emp => {
      const entry = todayEntries.find(e => e.employee_id === emp.id);
      return { employee: emp, isClockedIn: entry && !entry.clock_out, clockInTime: entry?.clock_in || null };
    });
  };

  const handleDeductLunch = async (dateStr, workEntries) => {
    const completed = workEntries.filter(e => e.clock_out && e.hours_worked != null);
    if (completed.length === 0) return;
    const PREFERRED = ["General", "Individual Lean", "Group Lean"];
    let target = null;
    for (const pref of PREFERRED) {
      const found = completed.find(e => e.project_name === pref);
      if (found) { target = found; break; }
    }
    if (!target) {
      target = completed.reduce((best, e) => (e.hours_worked || 0) > (best.hours_worked || 0) ? e : best);
    }
    const newHours = Math.max(0, (target.hours_worked || 0) - 0.5);
    await base44.entities.TimeEntry.update(target.id, {
      hours_worked: parseFloat(newHours.toFixed(2)),
      notes: (target.notes ? target.notes + " " : "") + "[−30 min lunch]"
    });
    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
  };

  const handleOpenEdit = (entry) => {
    setEditingEntry(entry);
    setEditForm({ clock_in: entry.clock_in || "", clock_out: entry.clock_out || "", notes: entry.notes || "" });
  };

  const handleSaveEdit = () => {
    if (!editingEntry) return;
    const fromTimes = !!(editForm.clock_in && editForm.clock_out);
    let hoursWorked = fromTimes
      ? parseFloat(calculateHours(editForm.clock_in, editForm.clock_out))
      : editingEntry.hours_worked;
    // Re-deriving hours from the clock times must keep an already-applied 30-min lunch
    if (fromTimes && (editForm.notes || "").includes("[−30 min lunch]")) {
      hoursWorked = parseFloat(Math.max(0, hoursWorked - 0.5).toFixed(2));
    }
    updateEntryMutation.mutate({ id: editingEntry.id, data: { clock_in: editForm.clock_in || null, clock_out: editForm.clock_out || null, notes: editForm.notes, hours_worked: hoursWorked } });
  };

  const isAdmin = currentUser?.role === "admin";

  return (
    <div className="min-h-screen bg-slate-100 pb-10">
      <div className="max-w-2xl mx-auto px-4 pt-2 space-y-3 sm:pt-6 sm:space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Time Sheet</h1>
            {selectedEmployee && (
              <p className="text-sm text-slate-500">{selectedEmployee.full_name} · {format(today, "EEEE, MMMM d")}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
          {selectedEmployee && (
            <Button asChild variant="outline" className="h-9 text-sm">
              <Link to={`/Team?employee_id=${selectedEmployee.id}`}>
                <User className="w-4 h-4 mr-2" />Team Card
              </Link>
            </Button>
          )}
          {isAdmin && (
            <Select
              value={selectedEmployee?.id || ""}
              onValueChange={v => setSelectedEmployee(employees.find(e => e.id === v) || null)}
            >
              <SelectTrigger className="w-44 h-9 text-sm"><SelectValue placeholder="Employee..." /></SelectTrigger>
              <SelectContent>
                {employees.filter(e => !e.archived).map(e => (
                  <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>
                ))}
                {employees.some(e => e.archived) && (
                  <>
                    <div className="px-2 py-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide border-t mt-1 pt-2">Archived</div>
                    {employees.filter(e => e.archived).map(e => (
                      <SelectItem key={e.id} value={e.id}>{e.full_name} (archived)</SelectItem>
                    ))}
                  </>
                )}
              </SelectContent>
            </Select>
          )}
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={currentTab} onValueChange={setCurrentTab}>
          <TabsList
            className={`h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar p-1 [&>*]:shrink-0 lg:h-9 lg:gap-0 lg:overflow-visible lg:grid ${isAdmin ? "lg:grid-cols-7" : "lg:grid-cols-2"}`}
          >
            {isAdmin && <TabsTrigger value="overview">Team</TabsTrigger>}
            <TabsTrigger value="timecard">Time Card</TabsTrigger>
            <TabsTrigger value="vacation">Days Off / PTO</TabsTrigger>
            {isAdmin && <TabsTrigger value="payroll">Payroll</TabsTrigger>}
            {isAdmin && <TabsTrigger value="gusto">Gusto</TabsTrigger>}
            {isAdmin && <TabsTrigger value="data">Data</TabsTrigger>}
            {isAdmin && <TabsTrigger value="settings"><Settings className="w-3.5 h-3.5" /></TabsTrigger>}
          </TabsList>

          {/* TIME CARD TAB */}
          <TabsContent value="timecard" className="space-y-5 mt-5">
            {selectedEmployee ? (
              <>
                {/* Employees only on their own card — the review is filed for the signed-in user */}
                {findMyEmployee([selectedEmployee], currentUser?.email) && (
                  <button
                    type="button"
                    onClick={() => setShowEndOfDay(true)}
                    className="flex items-center justify-center gap-2 w-full bg-amber-500 hover:bg-amber-600 active:scale-[0.99] text-white font-bold text-base px-4 py-2.5 rounded-xl shadow-md ring-1 ring-amber-300 transition-all"
                  >
                    <Sunrise className="w-5 h-5" /> End of Day!
                  </button>
                )}
                <ClockWidget
                  isClockedIn={!!clockInTime}
                  onBreak={onBreak}
                  elapsedTime={elapsedTime}
                  currentProjectName={currentProjectName}
                  todayHours={todayCompletedHours}
                  onClockIn={() => setShowClockInModal(true)}
                  onClockOut={handleClockOut}
                  onSwitch={() => setShowSwitchModal(true)}
                  onStartBreak={handleStartBreak}
                  onEndBreak={handleEndBreak}
                  loading={clockLoading}
                />
                {isAdmin && (
                  <EditRequestsReviewCard requests={editRequests} onReview={reviewEditRequest} onFixTime={setFixingRequest} />
                )}
                <Card className="border-0 shadow-sm">
                  <CardContent className="pt-4 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setWeekOffset(w => w - 1)}>← Prev</Button>
                        <span className="text-sm font-semibold text-slate-700 min-w-[90px] text-center">
                          {weekOffset === 0 ? "This Week" : weekOffset === -1 ? "Last Week" : format(weekStart, "MMM d") + "–" + format(weekEnd, "MMM d")}
                        </span>
                        <Button variant="outline" size="sm" onClick={() => setWeekOffset(w => w + 1)} disabled={weekOffset >= 0}>Next →</Button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-2">
                          <span className={cn("text-sm font-bold px-3 py-1 rounded-full",
                            weekTotal > 40 ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-700")}>
                            {weekTotal.toFixed(2)} hrs {weekTotal > 40 ? `(+${(weekTotal - 40).toFixed(2)} OT)` : ""}
                          </span>
                          {weekPtoTotal > 0 && (
                            <span className="text-sm font-bold px-3 py-1 rounded-full bg-purple-100 text-purple-700">
                              {weekPtoTotal.toFixed(2)} PTO/Vac
                            </span>
                          )}
                          {weekHolidayTotal > 0 && (
                            <span className="text-sm font-bold px-3 py-1 rounded-full bg-teal-100 text-teal-700">
                              {weekHolidayTotal.toFixed(2)} Holiday
                            </span>
                          )}
                        </div>
                        {isAdmin && (
                          <Button size="sm" variant="outline" onClick={() => { setFormData({ clock_in: "", clock_out: "", entry_type: "work", notes: "", date: format(weekStart, "yyyy-MM-dd") }); setShowAddEntry(true); }} className="gap-1">
                            <Plus className="w-3.5 h-3.5" /> Add
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {weekDays.map(day => {
                        const ds = format(day, "yyyy-MM-dd");
                        return (
                          <DayRow
                            key={ds}
                            date={day}
                            entries={employeeEntries.filter(e => e.date === ds)}
                            isToday={ds === todayStr}
                            isAdmin={isAdmin}
                            onEdit={handleOpenEdit}
                            onDelete={(id) => deleteEntryMutation.mutate(id)}
                            onDeductLunch={handleDeductLunch}
                            editRequests={editRequests.filter(r => r.employee_id === selectedEmployee.id && r.date === ds)}
                            ptoRequests={allVacations.filter(v => v.employee_id === selectedEmployee.id)}
                            onRequestEdit={setRequestEditDate}
                            onMarkTimeOff={(ds) => setTimeOffDialog({ date: ds, type: "vacation", hours: "10", use_pto: false, notes: "" })}
                          />
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
                <Card className="border-0 shadow-sm">
                  <CardHeader className="pb-2"><CardTitle className="text-base">Pay Periods</CardTitle></CardHeader>
                  <CardContent>
                    <PayPeriodsView
                      employeeEntries={employeeEntries}
                      isAdmin={isAdmin}
                      onEditEntry={handleOpenEdit}
                      onDeleteEntry={(e) => deleteEntryMutation.mutate(e.id)}
                      ptoRequests={allVacations.filter(v => v.employee_id === selectedEmployee.id)}
                    />
                  </CardContent>
                </Card>
              </>
            ) : (
              <div className="text-center py-20 text-slate-400">
                <Clock className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p className="font-medium">Loading your time card...</p>
              </div>
            )}
          </TabsContent>

          {/* TEAM OVERVIEW TAB */}
          {isAdmin && (
            <TabsContent value="overview" className="space-y-5 mt-5">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Pay Period: {format(periodStart, "MMM d")} – {format(periodEnd, "MMM d, yyyy")}
                </h2>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={applyingLunch}
                  className="gap-1.5 border-orange-300 text-orange-700 hover:bg-orange-50"
                  onClick={async () => {
                    setApplyingLunch(true);
                    setLunchResult(null);
                    const res = await base44.functions.invoke("applyLunchDeductions", {
                      start_date: format(periodStart, "yyyy-MM-dd"),
                      end_date: format(periodEnd, "yyyy-MM-dd")
                    });
                    setLunchResult(res.data);
                    setApplyingLunch(false);
                    queryClient.invalidateQueries({ queryKey: ["timeEntries"] });
                  }}
                >
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  {applyingLunch ? "Applying..." : "Apply Lunch Deductions"}
                </Button>
              </div>
              {lunchResult && (
                <div className="text-xs text-slate-600 bg-orange-50 border border-orange-200 rounded-lg p-3 space-y-0.5">
                  <p className="font-semibold text-orange-800 mb-1">Lunch deduction results:</p>
                  {lunchResult.results?.map((r, i) => (
                    <p key={i}><span className="font-medium">{r.employee}:</span> {r.deductedDays} days deducted, {r.alreadyDone} already done, {r.skippedDays} skipped (&lt;5h)</p>
                  ))}
                </div>
              )}
              <Card className="border-0 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Circle className="w-3.5 h-3.5 fill-green-500 text-green-500" /> Currently Clocked In
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {getClockedInEmployees().filter(e => e.isClockedIn).length > 0 ? (
                    getClockedInEmployees().filter(e => e.isClockedIn).map(e => (
                      <div key={e.employee.id} className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                        <div>
                          <p className="font-semibold text-slate-900">{e.employee.full_name}</p>
                          <p className="text-sm text-slate-600">Since {to12hr(e.clockInTime)}</p>
                        </div>
                        <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-500 text-center py-4">No one clocked in right now</p>
                  )}
                </CardContent>
              </Card>
              <Card className="border-0 shadow-sm">
                <CardHeader className="pb-3"><CardTitle className="text-base">Hours This Period</CardTitle></CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600">
                          <th className="text-left py-2 px-2 font-semibold">Employee</th>
                          <th className="text-center py-2 px-2 font-semibold">Regular</th>
                          <th className="text-center py-2 px-2 font-semibold text-orange-600">OT</th>
                          <th className="text-center py-2 px-2 font-semibold">Total</th>
                          <th className="text-center py-2 px-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {employees.filter(e => !e.archived).map(emp => {
                          const hrs = getEmployeeHoursForPeriod(emp.id);
                          const ci = getClockedInEmployees().find(e => e.employee.id === emp.id);
                          return (
                            <tr key={emp.id} className="border-b border-slate-100 hover:bg-slate-50">
                              <td className="py-2.5 px-2 font-medium text-slate-900">{emp.full_name}</td>
                              <td className="text-center py-2.5 px-2 text-slate-700">{hrs.regularHours.toFixed(1)}</td>
                              <td className="text-center py-2.5 px-2 text-orange-600 font-semibold">{hrs.overtimeHours.toFixed(1)}</td>
                              <td className="text-center py-2.5 px-2 font-bold text-slate-900">{hrs.totalHours.toFixed(1)}</td>
                              <td className="text-center py-2.5 px-2">
                                {ci?.isClockedIn ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-xs font-semibold">
                                    <Circle className="w-2 h-2 fill-green-600" /> In
                                  </span>
                                ) : (
                                  <span className="text-slate-400 text-xs">Out</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* VACATION TAB */}
          <TabsContent value="vacation" className="space-y-5 mt-5">
            {isAdmin && (
              <div className="flex justify-end">
                <Button onClick={() => setShowAdminVacation(true)} className="bg-purple-600 hover:bg-purple-700 gap-2">
                  <Plus className="w-4 h-4" /> Add Days Off / PTO for Employee
                </Button>
              </div>
            )}
            {selectedEmployee ? (
              <VacationRequestForm employee={selectedEmployee} currentUser={currentUser} />
            ) : (
              <div className="text-center py-12 text-slate-400">
                <Calendar className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p>Loading your profile...</p>
              </div>
            )}
            <CompanyHolidaysCard isAdmin={isAdmin} />
            {isAdmin && (
              <Card className="border-0 shadow-sm">
                <CardHeader className="pb-2"><CardTitle className="text-sm">View by Employee</CardTitle></CardHeader>
                <CardContent className="space-y-2 max-h-60 overflow-y-auto">
                  {employees.filter(e => !e.archived).map(emp => (
                    <button key={emp.id} onClick={() => setSelectedEmployee(emp)}
                      className={`w-full text-left p-3 rounded-lg border transition-all text-sm ${selectedEmployee?.id === emp.id ? "bg-amber-50 border-amber-300 font-semibold text-amber-900" : "border-slate-200 hover:bg-slate-50 text-slate-700"}`}>
                      {emp.full_name}
                    </button>
                  ))}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* PAYROLL TAB */}
          {isAdmin && (
            <TabsContent value="payroll" className="mt-5">
              <PayrollTab employees={employees} timeEntries={timeEntries} vacations={allVacations} accrualRate={settings[0]?.accrual_rate || PTO_ACCRUAL_RATE} />
            </TabsContent>
          )}

          {/* GUSTO TAB */}
          {isAdmin && (
            <TabsContent value="gusto" className="mt-5">
              <GustoTab
                employees={employees}
                timeEntries={timeEntries}
                periodStart={periodStart}
                periodEnd={periodEnd}
              />
            </TabsContent>
          )}

          {/* DATA TAB */}
          {isAdmin && (
            <TabsContent value="data" className="mt-5">
              <TimeDataTab timeEntries={timeEntries} employees={employees} projects={projects} />
            </TabsContent>
          )}

          {/* SETTINGS TAB */}
          {isAdmin && (
            <TabsContent value="settings" className="mt-5 space-y-5">
              <Card className="border-0 shadow-sm">
                <CardHeader><CardTitle>Pay Period</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-slate-700">Start Day</label>
                    <Input type="number" min="1" max="31" value={settingsData.pay_period_start_day}
                      onChange={e => setSettingsData(s => ({ ...s, pay_period_start_day: parseInt(e.target.value) }))} className="mt-1" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-700">End Day</label>
                    <Input type="number" min="1" max="31" value={settingsData.pay_period_end_day}
                      onChange={e => setSettingsData(s => ({ ...s, pay_period_end_day: parseInt(e.target.value) }))} className="mt-1" />
                  </div>
                </CardContent>
              </Card>
              <Card className="border-0 shadow-sm">
                <CardHeader><CardTitle>Lunch Deduction</CardTitle></CardHeader>
                <CardContent>
                  <label className="text-sm font-medium text-slate-700">Auto-deduct after (minutes)</label>
                  <Input type="number" min="0" value={settingsData.lunch_break_minutes}
                    onChange={e => setSettingsData(s => ({ ...s, lunch_break_minutes: parseInt(e.target.value) }))} className="mt-1 w-32" />
                  <p className="text-xs text-slate-500 mt-1">Deducted automatically when total day ≥ 5 hours.</p>
                </CardContent>
              </Card>
              <Card className="border-0 shadow-sm">
                <CardHeader><CardTitle>PTO Accrual</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-slate-700">Total PTO Hours / Year</label>
                    <Input type="number" value={settingsData.hours_per_year}
                      onChange={e => setSettingsData(s => ({ ...s, hours_per_year: parseFloat(e.target.value) }))} className="mt-1" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-700">Accrual Rate (hrs per hr worked)</label>
                    <Input type="number" step="0.001" value={settingsData.accrual_rate}
                      onChange={e => setSettingsData(s => ({ ...s, accrual_rate: parseFloat(e.target.value) }))} className="mt-1" />
                  </div>
                </CardContent>
              </Card>
              <Button onClick={() => updateSettingsMutation.mutate(settingsData)} className="w-full bg-amber-600 hover:bg-amber-700" size="lg">
                {updateSettingsMutation.isPending ? "Saving..." : "Save Settings"}
              </Button>
            </TabsContent>
          )}
        </Tabs>
      </div>

      {/* Modals */}
      <ClockInModal open={showClockInModal} onOpenChange={setShowClockInModal} projects={projects}
        onConfirm={doClockIn} title="Clock In" confirmLabel="Clock In" confirmClass="bg-green-600 hover:bg-green-700" />

      <EditRequestDialog
        open={!!requestEditDate}
        onOpenChange={(open) => { if (!open) setRequestEditDate(null); }}
        date={requestEditDate}
        saving={requestSaving}
        onSubmit={(reason) => handleRequestEdit(requestEditDate, reason)}
      />

      <EditRequestFixDialog
        open={!!fixingRequest}
        onOpenChange={(open) => { if (!open) setFixingRequest(null); }}
        request={fixingRequest}
        entries={fixingRequest ? timeEntries.filter(e => e.employee_id === fixingRequest.employee_id && e.date === fixingRequest.date) : []}
        reviewerName={currentUser?.full_name}
      />

      <ClockInModal open={showSwitchModal} onOpenChange={setShowSwitchModal} projects={projects}
        onConfirm={handleSwitchProject} title="Switch Job" confirmLabel="Switch" confirmClass="bg-amber-600 hover:bg-amber-700" />

      <EndOfDayDialog
        open={showEndOfDay}
        onOpenChange={(open) => {
          setShowEndOfDay(open);
          // The review can clock the employee out — keep the clock widget in step
          if (!open) syncOpenEntry(selectedEmployee?.id);
        }}
        currentUser={currentUser}
      />

      <Dialog open={!!editingEntry} onOpenChange={(open) => { if (!open) setEditingEntry(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Time Entry</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {editingEntry && <p className="text-sm text-slate-500">{editingEntry.employee_name} · {editingEntry.date}</p>}
            <div>
              <label className="text-sm font-medium text-slate-700">Clock In</label>
              <div className="mt-1"><TimePicker value={editForm.clock_in} onChange={v => setEditForm(p => ({ ...p, clock_in: v }))} /></div>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Clock Out</label>
              <div className="mt-1"><TimePicker value={editForm.clock_out} onChange={v => setEditForm(p => ({ ...p, clock_out: v }))} /></div>
            </div>
            {editForm.clock_in && editForm.clock_out && (
              <p className="text-sm text-slate-500">Hours: {calculateHours(editForm.clock_in, editForm.clock_out)}</p>
            )}
            <div>
              <label className="text-sm font-medium text-slate-700">Notes</label>
              <Input value={editForm.notes} onChange={e => setEditForm(p => ({ ...p, notes: e.target.value }))} placeholder="Notes..." className="mt-1" />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setEditingEntry(null)}>Cancel</Button>
              <Button onClick={handleSaveEdit} className="bg-amber-600 hover:bg-amber-700" disabled={updateEntryMutation.isPending}>
                {updateEntryMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showAdminVacation} onOpenChange={setShowAdminVacation}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Vacation / PTO for Employee</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700">Employee</label>
              <Select value={adminVacForm.employee_id} onValueChange={v => setAdminVacForm(p => ({ ...p, employee_id: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {employees.filter(e => !e.archived).map(e => (
                    <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Type</label>
              <Select value={adminVacForm.entry_type} onValueChange={v => setAdminVacForm(p => ({ ...p, entry_type: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="vacation">Days Off / PTO</SelectItem>
                  <SelectItem value="pto">PTO</SelectItem>
                  <SelectItem value="sick">Sick Day</SelectItem>
                  <SelectItem value="holiday">Holiday (Paid)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Date</label>
              <Input type="date" className="mt-1" value={adminVacForm.date} onChange={e => setAdminVacForm(p => ({ ...p, date: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Hours</label>
              <Input type="number" min="1" max="24" step="0.5" className="mt-1" value={adminVacForm.hours_worked} onChange={e => setAdminVacForm(p => ({ ...p, hours_worked: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Notes</label>
              <Input className="mt-1" value={adminVacForm.notes} onChange={e => setAdminVacForm(p => ({ ...p, notes: e.target.value }))} />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowAdminVacation(false)}>Cancel</Button>
              <Button
                disabled={!adminVacForm.employee_id || !adminVacForm.date}
                className="bg-purple-600 hover:bg-purple-700"
                onClick={() => {
                  const emp = employees.find(e => e.id === adminVacForm.employee_id);
                  if (!emp) return;
                  createEntryMutation.mutate({
                    employee_id: emp.id, employee_name: emp.full_name,
                    date: adminVacForm.date, entry_type: adminVacForm.entry_type,
                    hours_worked: parseFloat(adminVacForm.hours_worked) || 8,
                    notes: adminVacForm.notes || "Added by admin", approved: true
                  });
                  setShowAdminVacation(false);
                  setAdminVacForm({ employee_id: "", entry_type: "vacation", date: "", hours_worked: "8", notes: "" });
                }}
              >Add Entry</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!timeOffDialog} onOpenChange={(open) => { if (!open) setTimeOffDialog(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark Time Off</DialogTitle></DialogHeader>
          {timeOffDialog && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                {selectedEmployee?.full_name} ·{" "}
                {format(new Date(timeOffDialog.date + "T00:00:00"), "EEEE, MMM d")}
              </p>
              <div>
                <label className="text-sm font-medium text-slate-700">Type</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  {[{ value: "vacation", label: "Days Off / PTO" }, { value: "sick", label: "Sick Day" }].map(option => (
                    <Button
                      key={option.value}
                      type="button"
                      variant="outline"
                      onClick={() => setTimeOffDialog(d => ({ ...d, type: option.value }))}
                      className={timeOffDialog.type === option.value
                        ? "bg-purple-600 hover:bg-purple-700 text-white border-purple-600"
                        : "text-slate-700"}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Hours</label>
                <Input
                  type="number"
                  min="0.5"
                  max="24"
                  step="0.5"
                  className="mt-1"
                  value={timeOffDialog.hours}
                  onChange={e => setTimeOffDialog(d => ({ ...d, hours: e.target.value }))}
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={timeOffDialog.use_pto}
                  onChange={e => setTimeOffDialog(d => ({ ...d, use_pto: e.target.checked }))}
                />
                Covered by PTO
              </label>
              <div>
                <label className="text-sm font-medium text-slate-700">Notes</label>
                <Input
                  className="mt-1"
                  placeholder="Optional"
                  value={timeOffDialog.notes}
                  onChange={e => setTimeOffDialog(d => ({ ...d, notes: e.target.value }))}
                />
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setTimeOffDialog(null)}>Cancel</Button>
                <Button className="bg-purple-600 hover:bg-purple-700" disabled={!Number.isFinite(Number(timeOffDialog.hours)) || Number(timeOffDialog.hours) < 0.01 || Number(timeOffDialog.hours) > 24} onClick={markTimeOff}>Mark Time Off</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showAddEntry} onOpenChange={setShowAddEntry}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Time Entry</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700">Date</label>
              <Input type="date" value={formData.date} onChange={e => setFormData(d => ({ ...d, date: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Type</label>
              <Select value={formData.entry_type} onValueChange={v => setFormData(d => ({ ...d, entry_type: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="work">Work</SelectItem>
                  <SelectItem value="pto">PTO</SelectItem>
                  <SelectItem value="vacation">Days Off / PTO</SelectItem>
                  <SelectItem value="sick">Sick Day</SelectItem>
                  <SelectItem value="holiday">Holiday (Paid)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {formData.entry_type === "work" && (
              <>
                <div>
                  <label className="text-sm font-medium text-slate-700">Clock In</label>
                  <div className="mt-1"><TimePicker value={formData.clock_in} onChange={v => setFormData(d => ({ ...d, clock_in: v }))} /></div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700">Clock Out</label>
                  <div className="mt-1"><TimePicker value={formData.clock_out} onChange={v => setFormData(d => ({ ...d, clock_out: v }))} /></div>
                </div>
              </>
            )}
            {formData.entry_type !== "work" && (
              <div>
                <label className="text-sm font-medium text-foreground">{formData.entry_type === "pto" ? "PTO hours" : "Hours"}</label>
                <Input type="number" min="0" max="24" step="0.01" value={formData.hours_worked ?? ""}
                  onChange={event => setFormData(data => ({ ...data, hours_worked: event.target.value }))} className="mt-1" />
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-slate-700">Notes</label>
              <Input placeholder="Notes..." value={formData.notes} onChange={e => setFormData(d => ({ ...d, notes: e.target.value }))} className="mt-1" />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowAddEntry(false)}>Cancel</Button>
              <Button className="bg-amber-600 hover:bg-amber-700"
                disabled={formData.entry_type !== "work" && (formData.hours_worked == null || formData.hours_worked === "" || !Number.isFinite(Number(formData.hours_worked)) || Number(formData.hours_worked) < (formData.entry_type === "pto" ? 0.01 : 0) || Number(formData.hours_worked) > 24)}
                onClick={() => {
                if (!selectedEmployee) return;
                const hours = formData.entry_type === "work" ? calculateHours(formData.clock_in, formData.clock_out) : Number(formData.hours_worked);
                createEntryMutation.mutate({
                  employee_id: selectedEmployee.id, employee_name: selectedEmployee.full_name,
                  date: formData.date || format(today, "yyyy-MM-dd"), clock_in: formData.clock_in || null,
                  clock_out: formData.clock_out || null, hours_worked: hours != null ? parseFloat(hours) : null,
                  entry_type: formData.entry_type, notes: formData.notes
                });
              }}>Add</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}