import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Briefcase,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Hammer,
  LayoutList,
  PanelLeft,
  Plus,
  Sparkles,
  Star,
  User,
  Users,
  X,
} from "lucide-react";
import CalendarFiltersMenu from "./CalendarFiltersMenu";
import { filterLabel } from "./calendarFilters";

const VIEWS = [
  { id: "agenda", label: "Agenda" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "3months", label: "3 months" },
  { id: "6months", label: "6 months" },
  { id: "year", label: "Year" },
];

const SECTIONS = [
  { id: "calendar", label: "Calendar" },
  { id: "design", label: "Design Meetings" },
  { id: "install", label: "Installs" },
  { id: "delivery", label: "Deliveries" },
];

// The existing Add menu, in its existing order.
const ADD_ITEMS = [
  { type: "event", label: "Event", Icon: CalendarIcon },
  { type: "presenter", label: "Meeting Presenter", Icon: User },
  { type: "task", label: "Task", Icon: CheckCircle2 },
  { type: "project", label: "New Project", Icon: Briefcase },
  { type: "install", label: "Install", Icon: Hammer },
  { type: "designMeeting", label: "Design Meeting", Icon: Users },
  { type: "bathroomCleaning", label: "Bathroom Cleaning", Icon: Sparkles },
  { type: "vacation", label: "Vacation", Icon: CalendarIcon },
  { type: "holiday", label: "Holiday", Icon: Star },
  { type: "generalMeeting", label: "General Meeting", Icon: CalendarIcon },
];

export default function CalendarHeader({
  section,
  onSection,
  canSeeManagers = false,
  canAddManagerTask = false,
  canAssignManagerTask = false,
  onAddManagerTask,
  heading,
  view,
  onView,
  views = VIEWS,
  layout = "classic",
  onToggleLayout,
  onToggleSidebar,
  hideFilters = false,
  onPrev,
  onNext,
  onToday,
  onAdd,
  onAddCleaningSchedule,
  onCleaningSchedule,
  filters,
  onToggleFilter,
  onResetFilters,
  showGoogle = false,
  googleStatus = "unknown",
  onOpenGoogle,
}) {
  const viewLabel = views.find((v) => v.id === view)?.label || "Month";
  const onCalendar = section === "calendar";
  // The Add menu writes the same records from either tab, so it stays reachable
  // on Manager Schedules instead of sending people back to Calendar first.
  const showAdd = onCalendar || section === "managers";
  const calendarTabActive = section !== "managers";

  return (
    <header className="flex-shrink-0 border-b border-slate-200 bg-white/70 backdrop-blur-sm">
      <div className="flex flex-wrap items-center gap-2 px-3 pb-1.5 pt-2.5 sm:px-4">
        <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label="Calendar views">
          <button
            type="button"
            role="tab"
            aria-selected={calendarTabActive}
            onClick={() => onSection("calendar")}
            className={`h-9 rounded-md px-3 text-sm font-bold transition-colors ${
              calendarTabActive ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Calendar
          </button>
          {canSeeManagers && (
            <button
              type="button"
              role="tab"
              aria-selected={section === "managers"}
              onClick={() => onSection("managers")}
              className={`h-9 rounded-md px-3 text-sm font-bold transition-colors ${
                section === "managers" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Manager Schedules
            </button>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-10 gap-1.5 text-xs sm:h-9" aria-label="Related schedules">
                <LayoutList className="h-3.5 w-3.5" />
                <span>Schedules</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-slate-400">
                Related schedules
              </DropdownMenuLabel>
              {SECTIONS.map((s) => (
                <DropdownMenuItem key={s.id} onClick={() => onSection(s.id)} className="text-xs">
                  <span className="flex-1">{s.label}</span>
                  {section === s.id && <Check className="h-3.5 w-3.5 text-amber-600" />}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onCleaningSchedule} className="text-xs">
                <Sparkles className="mr-2 h-3.5 w-3.5 text-teal-600" />
                Cleaning Schedule
              </DropdownMenuItem>
              {/* Drawn only for the pilot identity with a settled status, so a
                  shared login never sees a Google control at all. */}
              {onCalendar && showGoogle && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-slate-400">
                    My calendar
                  </DropdownMenuLabel>
                  <DropdownMenuItem onClick={onOpenGoogle} className="text-xs">
                    <CalendarIcon className="mr-2 h-3.5 w-3.5 text-sky-600" />
                    {googleStatus === "connected"
                      ? "Manage Google Calendar"
                      : googleStatus === "not_connected"
                        ? "Connect Google Calendar"
                        : "Google Calendar status"}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {showAdd && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="h-10 gap-1 bg-amber-600 text-xs font-bold text-white hover:bg-amber-700 sm:h-9">
                  <Plus className="h-4 w-4" /> Add
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {section === "managers" && canAddManagerTask && (
                  <>
                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-slate-400">
                      {canAssignManagerTask ? "Manager tasks" : "My schedule"}
                    </DropdownMenuLabel>
                    <DropdownMenuItem onClick={onAddManagerTask} className="text-xs">
                      <Plus className="mr-2 h-4 w-4 text-amber-600" />
                      {canAssignManagerTask ? "Add Manager Task" : "Add Task to My Schedule"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-slate-400">
                      Calendar items
                    </DropdownMenuLabel>
                  </>
                )}
                {ADD_ITEMS.map(({ type, label, Icon }) => (
                  <DropdownMenuItem key={type} onClick={() => onAdd(type)} className="text-xs">
                    <Icon className="mr-2 h-4 w-4" />
                    {label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onAddCleaningSchedule} className="text-xs">
                  <Sparkles className="mr-2 h-4 w-4 text-teal-600" />
                  Cleaning Schedule
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {onCalendar && (
        <>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 pb-2 sm:px-4">
            <div className="flex items-center gap-1">
              {onToggleSidebar && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 text-slate-600 sm:h-9 sm:w-9"
                  onClick={onToggleSidebar}
                  aria-label="Toggle calendar sidebar"
                >
                  <PanelLeft className="h-4 w-4" />
                </Button>
              )}
              <Button variant="outline" size="icon" className="h-10 w-10 sm:h-9 sm:w-9" onClick={onPrev} aria-label="Previous month">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" className="h-10 px-2.5 text-xs sm:h-9" onClick={onToday}>
                Today
              </Button>
              <Button variant="outline" size="icon" className="h-10 w-10 sm:h-9 sm:w-9" onClick={onNext} aria-label="Next month">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <h2 className="min-w-0 text-sm font-semibold text-slate-900 sm:text-base">{heading}</h2>

            <div className="ml-auto flex items-center gap-1.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 gap-1.5 text-xs sm:h-9"
                    aria-label={`View: ${viewLabel}`}
                  >
                    <CalendarIcon className="h-3.5 w-3.5" />
                    <span>View: {viewLabel}</span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-slate-400">View</DropdownMenuLabel>
                  {views.map((v) => (
                    <DropdownMenuItem key={v.id} onClick={() => onView(v.id)} className="text-xs">
                      <span className="flex-1">{v.label}</span>
                      {view === v.id && <Check className="h-3.5 w-3.5 text-amber-600" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {!hideFilters && (
                <CalendarFiltersMenu active={filters} onToggle={onToggleFilter} onReset={onResetFilters} />
              )}

              {/* Unobtrusive fallback to the complete classic calendar. */}
              {onToggleLayout && (
                <button
                  type="button"
                  onClick={onToggleLayout}
                  className="rounded px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline"
                >
                  {layout === "modern" ? "Classic view" : "New view"}
                </button>
              )}
            </div>
          </div>

          {filters.size > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2 sm:px-4">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Showing</span>
              {[...filters].map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onToggleFilter(id)}
                  aria-label={`Remove ${filterLabel(id)} filter`}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                >
                  {filterLabel(id)}
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={onResetFilters}
                className="text-[11px] font-semibold text-slate-500 underline hover:text-slate-700"
              >
                Clear all
              </button>
            </div>
          )}
        </>
      )}
    </header>
  );
}