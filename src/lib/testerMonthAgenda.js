import { buildManagerTesterEvents } from "@/lib/managerSchedulePreview";
import { sortDayEvents } from "@/components/calendar-tester/testerData";

// The overlay exists on Current Encore only, for a viewer the manager roster
// already allows, and only once it has been switched on. Sample data never
// reads the managers, and neither does a switched-off or unauthorized viewer.
export function canOverlayManagerTasks({ isLive, canSeeManagers, showManagerTasks }) {
  return Boolean(isLive && canSeeManagers && showManagerTasks);
}

// Manager tasks the Current Encore grid may draw beside its own events.
//
// Only rows carrying a date are shaped, so undated tasks stay in Manager
// Schedules. A row is dropped when an Encore event already covers the same
// record: the match is the source key the backend assigns (`task-<id>` etc.),
// never a guessed match on the same title or date.
export function overlayManagerEvents({ rows = [], dayKeys = [], encoreEvents = [] }) {
  const covered = new Set(encoreEvents.map((event) => event.sourceKey).filter(Boolean));
  return buildManagerTesterEvents(rows, dayKeys, "all").filter(
    (event) => !covered.has(event.sourceKey)
  );
}

// One day's agenda, from the mode's own unfiltered events: every type that day,
// all day first, then real times. The grid's event-type filters never reach it.
export function eventsOnDay(events = [], dateKey) {
  if (!dateKey) return [];
  return events.filter((event) => event.date === dateKey).sort(sortDayEvents);
}