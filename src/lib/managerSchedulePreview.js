import { toTesterEvent } from "@/lib/encoreCalendarRead";

// Read-only view model for the tester's Manager Schedules mode. The rows come
// from the same getManagerSchedules response the Calendar's Manager Schedules tab
// draws, so nothing here reads a record directly or invents an owner.
//
// A manager row is a task, never an event: it is all day, carries no time, and
// says "Manager task" wherever a type is named.

const firstName = (name) => (name || "").trim().split(" ")[0];

export function managerRowsFor(rows = [], manager = "all") {
  if (manager === "all") return rows;
  return rows.filter((row) => row.owner_name === manager);
}

export function undatedManagerRows(rows = []) {
  return rows.filter((row) => !row.date);
}

export function buildManagerTesterEvents(rows = [], dayKeys = [], manager = "all") {
  const days = new Set(dayKeys);

  return managerRowsFor(rows, manager)
    .filter((row) => row.date && days.has(row.date))
    .map((row) =>
      toTesterEvent(
        {
          key: row.key,
          kind: "managerTask",
          category: "Manager task",
          // With every manager shown, the owner rides along so two people's tasks
          // never read the same in a month cell.
          title: manager === "all" ? `${firstName(row.owner_name)} · ${row.title}` : row.title,
          owner: row.owner_name,
          job: row.job || null,
          completed: false,
          overdue: !!row.overdue,
        },
        row.date
      )
    );
}