import {
  Briefcase,
  Calendar as CalendarIcon,
  CheckCircle2,
  Hammer,
  Sparkles,
  Star,
  User,
  Users,
} from "lucide-react";

// The Calendar's Add menu, in its existing order. `inItemDialog` marks the types
// the existing AddCalendarItemDialog writes itself; New Project opens the project
// form instead, so it is never offered inside the item dialog.
// `adminOnly` marks the shop-wide items only a manager/admin schedules: everyone
// else keeps events, tasks, meetings and their own time off.
export const ADD_ITEMS = [
  { type: "event", label: "Event", Icon: CalendarIcon, inItemDialog: true },
  { type: "presenter", label: "Meeting Presenter", Icon: User, inItemDialog: true, adminOnly: true },
  { type: "task", label: "Task", Icon: CheckCircle2, inItemDialog: true },
  { type: "project", label: "New Project", Icon: Briefcase, inItemDialog: false, adminOnly: true },
  { type: "install", label: "Install", Icon: Hammer, inItemDialog: true, adminOnly: true },
  { type: "designMeeting", label: "Design Meeting", Icon: Users, inItemDialog: true, adminOnly: true },
  { type: "bathroomCleaning", label: "Bathroom Cleaning", Icon: Sparkles, inItemDialog: true, adminOnly: true },
  { type: "vacation", label: "Vacation", Icon: CalendarIcon, inItemDialog: true },
  { type: "holiday", label: "Holiday", Icon: Star, inItemDialog: true, adminOnly: true },
  { type: "generalMeeting", label: "General Meeting", Icon: CalendarIcon, inItemDialog: true },
];

// Exactly the types the item dialog can actually write.
export const DIALOG_ADD_TYPES = ADD_ITEMS.filter((item) => item.inItemDialog);

// The Add menu and the dialog's type list, without the admin-only items for
// anyone who is not an admin.
export const addItemsFor = (canManage) => ADD_ITEMS.filter((item) => canManage || !item.adminOnly);
export const dialogAddTypesFor = (canManage) =>
  DIALOG_ADD_TYPES.filter((item) => canManage || !item.adminOnly);
export const isAdminOnlyAddType = (type) =>
  ADD_ITEMS.some((item) => item.type === type && item.adminOnly);

// Types that deliberately have no repeat, and the reason shown in the dialog.
// Each one either feeds payroll / PTO, another shop schedule or the Google
// Calendar sync, so repeating it from the calendar alone would be a lie.
export const REPEAT_UNAVAILABLE = {
  presenter: "The meeting presenter belongs to the Morning Meeting, not to a repeating series.",
  designMeeting: "Design meetings are tied to a project and synced to Google Calendar.",
  install: "Installs follow the project's own install dates.",
  bathroomCleaning: "Cleaning follows the shop's cleaning rotation.",
  vacation: "Time off is tracked against PTO and payroll, so it can't repeat.",
  holiday: "Paid holiday hours are calculated per holiday.",
};