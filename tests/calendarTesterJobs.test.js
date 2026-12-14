// Regression tests for the Calendar Tester's job labels and its Month default.
// No network, no React and no records: the day builder is loaded with its
// imports injected, so the real mapping code runs against fixtures.
//
//   node tests/calendarTesterJobs.test.js

import assert from "node:assert/strict";
import fs from "node:fs";
import { differenceInCalendarDays, format, isWithinInterval, startOfDay } from "date-fns";
import { jobNameForRecord } from "../src/lib/calendarJobLink.js";
import { itemLabel, jobLabel } from "../src/lib/testerJobLabel.js";
import { DEFAULT_TESTER_VIEW } from "../src/components/calendar-tester/testerData.js";
import { buildManagerSchedule } from "../base44/shared/managerSchedules.js";

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/* ------------------------- the shipped day builder ------------------------- */

// encoreCalendarRead pulls in the SDK and several app aliases; only the pure
// builder is under test, so its imports are replaced with the real helpers it
// needs and stubs for the paths these fixtures never reach.
const body = read("src/lib/encoreCalendarRead.js")
  .replace(/^import[\s\S]*?from\s+["'][^"']+["'];?/gm, "")
  .replace(/^export /gm, "");

const { buildEncoreDayEvents, toTesterEvent } = new Function(
  "useCallback",
  "useEffect",
  "useMemo",
  "useRef",
  "useState",
  "differenceInCalendarDays",
  "format",
  "isWithinInterval",
  "startOfDay",
  "base44",
  "parseDate",
  "holidayDates",
  "computeWeekPairs",
  "getRotationPool",
  "getWeekMonday",
  "matchesFilters",
  "FEDERAL_HOLIDAY_TONE",
  "federalHolidayLabel",
  "federalHolidaysOn",
  "jobNameForRecord",
  `${body}\nreturn { buildEncoreDayEvents, toTesterEvent };`
)(
  () => {},
  () => {},
  () => {},
  () => ({ current: true }),
  () => [null, () => {}],
  differenceInCalendarDays,
  format,
  isWithinInterval,
  startOfDay,
  {},
  (value) => new Date(`${value}T00:00:00`),
  () => [],
  () => ({ day1: [], day2: [] }),
  () => [],
  () => "",
  () => true,
  {},
  () => "",
  () => [],
  jobNameForRecord
);

const DAY = new Date(2026, 11, 9);
const DAY_KEY = "2026-12-09";
const ADMIN = { email: "owner@encorewood.com", role: "admin" };

const PROJECTS = [
  { id: "p1", project_name: "Maple Kitchen", start_date: "2026-12-01", estimated_completion: "2026-12-20" },
  { id: "p2", project_name: "Cedar Loop" },
];

const build = (sources, user = ADMIN) =>
  buildEncoreDayEvents(DAY, { projects: PROJECTS, ...sources }, user, { federalHolidays: false });

const testerItem = (entry) => toTesterEvent(entry, DAY_KEY);

/* ------------------------------ jobNameForRecord --------------------------- */

assert.equal(jobNameForRecord({ project_id: "p1" }, PROJECTS), "Maple Kitchen");
assert.equal(jobNameForRecord({ project_id: "p1", project_name: "Stale" }, PROJECTS), "Maple Kitchen");
assert.equal(jobNameForRecord({ project_name: "Only On The Record" }, PROJECTS), "Only On The Record");
assert.equal(jobNameForRecord({ project_id: "hidden" }, PROJECTS), null, "an id alone never becomes text");
assert.equal(jobNameForRecord({ project_id: "hidden", project_name: "Its Own Name" }, PROJECTS), "Its Own Name");
assert.equal(jobNameForRecord(null, PROJECTS), null);
assert.equal(jobNameForRecord({ project_id: "p1" }), null, "no project list means no joined name");

/* --------------------------------- labels --------------------------------- */

assert.equal(jobLabel({ title: "Hang doors", job: "Maple Kitchen" }), "Maple Kitchen");
assert.equal(itemLabel({ title: "Hang doors", job: "Maple Kitchen" }), "Hang doors · Maple Kitchen");
assert.equal(itemLabel({ title: "Hang doors", job: "" }), "Hang doors");
assert.equal(itemLabel({ title: "Hang doors" }), "Hang doors");
assert.equal(itemLabel({ title: "Hang doors", job: "   " }), "Hang doors");

// A title that already carries the job name never repeats it.
assert.equal(jobLabel({ title: "Maple Kitchen — drawer fronts", job: "Maple Kitchen" }), "");
assert.equal(jobLabel({ title: "maple  kitchen", job: "Maple Kitchen" }), "");
assert.equal(itemLabel({ title: "Maple Kitchen", job: "Maple Kitchen" }), "Maple Kitchen");
assert.equal(jobLabel({ title: "Install — Maple Kitchen", job: "MAPLE KITCHEN" }), "");

// The job survives when the title says something else.
assert.equal(itemLabel({ title: "Install", job: "Maple Kitchen" }), "Install · Maple Kitchen");
assert.equal(itemLabel({ title: "", job: "Maple Kitchen" }), "Maple Kitchen");

/* ------------------------ different event types --------------------------- */

// A project event is the project: its title already is the job name.
const [project] = build({}).filter((entry) => entry.kind === "project");
assert.equal(project.job, undefined);
assert.equal(itemLabel(testerItem(project)), "Maple Kitchen");

// A timeline phase names its phase and carries the project beside it.
const [timeline] = build({
  timelineEvents: [
    {
      id: "tl1",
      project_id: "p1",
      project_name: "Old Name",
      event_name: "Install phase",
      start_date: DAY_KEY,
      end_date: DAY_KEY,
    },
  ],
}).filter((entry) => entry.kind === "timeline");
assert.equal(timeline.job, "Maple Kitchen", "the visible project's own name wins");
assert.equal(itemLabel(testerItem(timeline)), "Install phase · Maple Kitchen");

// A hidden or missing project leaves the phase with no job name at all.
const [orphanTimeline] = build({
  timelineEvents: [
    { id: "tl2", project_id: "gone", event_name: "Punch list", start_date: DAY_KEY },
  ],
}).filter((entry) => entry.kind === "timeline");
assert.equal(orphanTimeline.job, null);
assert.equal(itemLabel(testerItem(orphanTimeline)), "Punch list");

// Install and delivery appointments already title themselves with the project.
const appointments = build({
  installAppointments: [
    { id: "i1", date: DAY_KEY, project_id: "p1", project_name: "Maple Kitchen", client_name: "Dana" },
    { id: "i2", date: DAY_KEY, project_id: "gone", project_name: "Ghost Job" },
    { id: "i3", date: DAY_KEY, project_id: "gone" },
  ],
  deliveryAppointments: [
    { id: "d1", date: DAY_KEY, project_id: "p2", project_name: "Cedar Loop" },
  ],
});
const install = (id) =>
  testerItem(
    appointments.find((entry) => entry.key === `install-${id}` || entry.key === `delivery-${id}`)
  );
assert.equal(itemLabel(install("i1")), "Maple Kitchen", "no repeat of its own project name");
assert.equal(itemLabel(install("i2")), "Ghost Job");
assert.equal(itemLabel(install("i3")), "Install", "an id never shows as text");
assert.equal(itemLabel(install("d1")), "Cedar Loop");

// A design meeting is titled with the client and shows the job beside it.
const [meeting] = build({
  designMeetings: [{ id: "m1", date: DAY_KEY, client_name: "Dana Client", project_name: "Cedar Loop" }],
}).filter((entry) => entry.kind === "meeting");
assert.equal(meeting.job, "Cedar Loop");
assert.equal(itemLabel(testerItem(meeting)), "Dana Client · Cedar Loop");

// An assigned task links to its project by exact id.
const tasks = build({
  assignedTasks: [
    {
      id: "a1",
      title: "Order drawer slides",
      due_date: DAY_KEY,
      assigned_to_email: ADMIN.email,
      project_id: "p1",
      project_name: "Stale Name",
    },
    {
      id: "a2",
      title: "Maple Kitchen — punch list",
      due_date: DAY_KEY,
      assigned_to_email: ADMIN.email,
      project_id: "p1",
    },
    { id: "a3", title: "Standalone task", due_date: DAY_KEY, assigned_to_email: ADMIN.email },
  ],
});
const myTask = (id) => testerItem(tasks.find((entry) => entry.key === `mytask-${id}`));
assert.equal(itemLabel(myTask("a1")), "Order drawer slides · Maple Kitchen");
assert.equal(itemLabel(myTask("a2")), "Maple Kitchen — punch list");
assert.equal(itemLabel(myTask("a3")), "Standalone task");

// Types with no job link keep their own title only.
const noJob = build({
  tasks: [{ id: "t1", date: DAY_KEY, task: "Morning meeting follow-up" }],
  generalMeetings: [{ id: "g1", date: DAY_KEY, title: "Shop meeting" }],
});
assert.equal(itemLabel(testerItem(noJob.find((entry) => entry.key === "task-t1"))), "Morning meeting follow-up");
assert.equal(itemLabel(testerItem(noJob.find((entry) => entry.key === "general-g1"))), "Shop meeting");

/* --------------------- manager tasks and checklist tasks ------------------ */

const MANAGER = {
  id: "e1",
  name: "Mitch Ivie",
  names: ["Mitch Ivie"],
  email: "mitch@encorewood.com",
  emails: ["mitch@encorewood.com"],
};

const rows = buildManagerSchedule({
  managers: [MANAGER],
  tasks: [
    {
      id: "t1",
      title: "Order slides",
      assigned_to_email: "mitch@encorewood.com",
      due_date: DAY_KEY,
      project_id: "p1",
      project_name: "Stale Name",
    },
    { id: "t2", title: "Call supplier", assigned_to_email: "mitch@encorewood.com", due_date: DAY_KEY },
  ],
  checklistItems: [
    {
      id: "c1",
      text: "Hang doors",
      assigned_to_email: "mitch@encorewood.com",
      due_date: DAY_KEY,
      project_id: "p2",
    },
  ],
  projects: PROJECTS,
});

const row = (key) => rows.find((entry) => entry.key === key);
assert.equal(row("task-t1").job, "Maple Kitchen", "the project's own name, joined by exact id");
assert.equal(row("checklist-c1").job, "Cedar Loop");
assert.equal(row("task-t2").job, "");

const managerItem = (entry) =>
  testerItem({
    key: entry.key,
    kind: "managerTask",
    category: "Manager task",
    title: entry.title,
    owner: entry.owner_name,
    job: entry.job || null,
  });
assert.equal(itemLabel(managerItem(row("task-t1"))), "Order slides · Maple Kitchen");
assert.equal(itemLabel(managerItem(row("checklist-c1"))), "Hang doors · Cedar Loop");
assert.equal(itemLabel(managerItem(row("task-t2"))), "Call supplier");

/* ------------------------------ Month default ----------------------------- */

assert.equal(DEFAULT_TESTER_VIEW, "month");

const page = read("src/pages/CalendarTester.jsx");
assert.match(page, /useState\(DEFAULT_TESTER_VIEW\)/, "the page opens on the shared default");
assert.doesNotMatch(page, /useState\(\(\) => \(isNarrow/, "no viewport decides the opening view");

const modeChange = page.slice(page.indexOf("const handleModeChange"), page.indexOf("const toggleCalendar"));
assert.doesNotMatch(modeChange, /setView\(/, "a data-source switch keeps the active view");
assert.doesNotMatch(modeChange, /setSelectedDate\(/, "a data-source switch keeps the selected day");

const toolbar = read("src/components/calendar-tester/TesterToolbar.jsx");
["day", "week", "month", "schedule"].forEach((id) => {
  assert.match(toolbar, new RegExp(`id: "${id}"`), `${id} stays available`);
});

/* ---------------------------- the job surfaces ---------------------------- */

const surfaces = {
  "src/components/calendar-tester/MonthView.jsx": "month grid",
  "src/components/calendar-tester/MonthDayAgenda.jsx": "day agenda",
  "src/components/calendar-tester/WeekTimeGrid.jsx": "week and day grid",
  "src/components/calendar-tester/ScheduleView.jsx": "schedule",
  "src/components/calendar-tester/DayEventsDialog.jsx": "day dialog",
  "src/components/calendar-tester/LiveEventDetailsDialog.jsx": "read-only details",
};

Object.entries(surfaces).forEach(([path, name]) => {
  const source = read(path);
  assert.match(source, /testerJobLabel/, `${name} uses the shared label helpers`);
  assert.match(source, /itemLabel\(/, `${name} has a full readable label`);
  assert.doesNotMatch(source, /\bitem\.job\b|\bevent\.job\b/, `${name} never prints a raw job field`);
});

console.log("calendarTesterJobs: all assertions passed");