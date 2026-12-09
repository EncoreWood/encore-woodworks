// Month quick add, in Encore's own words. Kept in one place so the read-only
// previews and the sample sandbox draw exactly the same choices.
export const QUICK_TYPES = [
  { id: "event", label: "Event", calendar: "shop" },
  { id: "meeting", label: "Meeting", calendar: "design" },
  { id: "install", label: "Install", calendar: "installs" },
  { id: "delivery", label: "Delivery", calendar: "installs" },
  { id: "task", label: "Task", calendar: "tasks" },
  { id: "time_off", label: "Time off", calendar: "design" },
];

export const quickTypeFor = (id) =>
  QUICK_TYPES.find((type) => type.id === id) || QUICK_TYPES[0];

// A month click starts on the clicked day, all day, with nothing invented.
export function quickDraftFor(dateKey) {
  return {
    title: "",
    type: "event",
    date: dateKey || "",
    allDay: true,
    start: "09:00",
    end: "10:00",
    notes: "",
  };
}

// Only the sample sandbox writes. Current Encore and Manager Schedules are
// read-only previews, so the same form must not save there.
export function canSaveQuickAdd(mode) {
  return mode === "sample";
}

// Moving a draft into the sample sandbox keeps every value already typed; the
// save itself still waits for the person's explicit click.
export function transferDraftToSample(draft = {}) {
  return { ...draft };
}

// The sample event the existing editor and save path already expect. The type
// picks which sample calendar colours the row, and its label rides along so the
// row reads "Time off" instead of a calendar name.
export function draftToSampleEvent(draft = {}) {
  const type = quickTypeFor(draft.type);
  return {
    id: null,
    title: (draft.title || "").trim() || type.label,
    calendar: type.calendar,
    date: draft.date,
    allDay: Boolean(draft.allDay),
    start: draft.allDay ? null : draft.start || "09:00",
    end: draft.allDay ? null : draft.end || "10:00",
    location: "",
    notes: draft.notes || "",
    quickType: type.label,
  };
}