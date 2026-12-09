// One palette shared by the grid markers, the day lists and the legend so a
// colour always means the same event type (Encore's existing amber/teal/violet set).
export const EVENT_TONE = {
  project: { dot: "bg-amber-500" },
  overdue: { dot: "bg-red-600" },
  installProject: { dot: "bg-orange-500" },
  install: { dot: "bg-orange-600" },
  delivery: { dot: "bg-teal-600" },
  timeline: { dot: "bg-blue-500" },
  meeting: { dot: "bg-violet-500" },
  generalMeeting: { dot: "bg-rose-500" },
  task: { dot: "bg-purple-500" },
  myTask: { dot: "bg-indigo-500" },
  cleaning: { dot: "bg-cyan-500" },
  cleaningWeek: { dot: "bg-teal-500" },
  vacation: { dot: "bg-pink-500" },
  birthday: { dot: "bg-pink-400" },
  holiday: { dot: "bg-emerald-600" },
  presenter: { dot: "bg-blue-600" },
  // Manager Schedules roll-up: a manager's own dated task (both record types are tasks).
  managerTask: { dot: "bg-indigo-500" },
  // Read-only personal Google overlay — its own colour so it never reads as Encore data.
  google: { dot: "bg-sky-500" },
};

export const toneFor = (ev) => EVENT_TONE[ev.overdue ? "overdue" : ev.kind] || EVENT_TONE.project;

// Human words for accessible summaries ("2 projects, 1 install").
export const EVENT_LABEL = {
  project: "project",
  overdue: "overdue project",
  installProject: "install",
  install: "install",
  delivery: "delivery",
  timeline: "timeline phase",
  meeting: "meeting",
  generalMeeting: "meeting",
  task: "task",
  myTask: "task",
  cleaning: "cleaning",
  cleaningWeek: "cleaning",
  vacation: "time off",
  birthday: "birthday",
  holiday: "holiday",
  presenter: "presenter",
  managerTask: "manager task",
  google: "Google event",
};

export const EVENT_LEGEND = [
  { label: "Overdue", dot: EVENT_TONE.overdue.dot },
  { label: "Project", dot: EVENT_TONE.project.dot },
  { label: "Install", dot: EVENT_TONE.install.dot },
  { label: "Delivery", dot: EVENT_TONE.delivery.dot },
  { label: "Timeline phase", dot: EVENT_TONE.timeline.dot },
  { label: "Meeting", dot: EVENT_TONE.meeting.dot },
  { label: "Task", dot: EVENT_TONE.task.dot },
  { label: "Cleaning", dot: EVENT_TONE.cleaningWeek.dot },
  { label: "Time off", dot: EVENT_TONE.vacation.dot },
  { label: "Birthday", dot: EVENT_TONE.birthday.dot },
  { label: "Holiday", dot: EVENT_TONE.holiday.dot },
  { label: "Presenter", dot: EVENT_TONE.presenter.dot },
  { label: "Google Calendar", dot: EVENT_TONE.google.dot, overlay: true },
];