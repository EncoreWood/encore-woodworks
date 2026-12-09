import { Button } from "@/components/ui/button";
import { ChevronLeft } from "lucide-react";
import DesignMeetingTab from "./DesignMeetingTab";
import InstallsTab from "./InstallsTab";
import AppointmentTab from "./AppointmentTab";

// The related schedules reached from the header's Schedules menu. Each one keeps
// its own back link to the Calendar.
export default function RelatedScheduleSection({ section, onBack }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 bg-white/60 px-3 py-1.5">
        <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={onBack}>
          <ChevronLeft className="h-3.5 w-3.5" /> Calendar
        </Button>
        <span className="text-xs font-semibold text-slate-600">
          {section === "design" ? "Design Meetings" : section === "install" ? "Installs" : "Deliveries"}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {section === "design" && <DesignMeetingTab />}
        {section === "install" && <InstallsTab />}
        {section === "delivery" && <AppointmentTab type="delivery" />}
      </div>
    </div>
  );
}