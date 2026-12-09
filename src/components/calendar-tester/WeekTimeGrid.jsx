import { useEffect, useRef, useState } from "react";
import { format, isToday } from "date-fns";
import {
  HOUR_HEIGHT,
  PX_PER_MIN,
  displayTime,
  displayTimeRange,
  eventTone,
  formatTimeLabel,
  layoutTimedEvents,
  minutesFromTime,
  snapTo,
  timeFromMinutes,
  toDateKey,
} from "./testerData";
import { itemLabel, jobLabel } from "@/lib/testerJobLabel";

const HOURS = Array.from({ length: 24 }, (_, index) => index);
const LAST_START = 23 * 60;

function AllDayChip({ item, onOpen }) {
  const calendar = eventTone(item);
  const job = jobLabel(item);
  return (
    <button
      type="button"
      title={itemLabel(item)}
      aria-label={`${itemLabel(item)}, ${calendar.label}, all day`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(item);
      }}
      className="mb-0.5 flex w-full items-center truncate rounded px-1 py-0.5 text-left text-[10px] font-medium leading-tight text-slate-800"
      style={{ backgroundColor: calendar.tint, borderLeft: `2px solid ${calendar.accent}` }}
    >
      <span className="truncate">
        {item.displayTitle || item.title}
        {job && <span className="font-normal text-slate-600"> · {job}</span>}
      </span>
    </button>
  );
}

export default function WeekTimeGrid({
  days,
  events,
  selectedDate,
  now,
  readOnly = false,
  onOpenEvent,
  onEmptySlot,
  onShowDay,
  onMoveEvent,
}) {
  const scrollerRef = useRef(null);
  const columnRefs = useRef([]);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [drag, setDrag] = useState(null);

  const dayKeys = days.map(toDateKey);
  const firstKey = dayKeys[0];
  const columnCount = days.length;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const selectedKey = toDateKey(selectedDate);

  useEffect(() => {
    // Land on working hours instead of midnight.
    if (scrollerRef.current) scrollerRef.current.scrollTop = 7.5 * HOUR_HEIGHT;
  }, [firstKey, columnCount]);

  const eventsForDay = (key) => events.filter((event) => event.date === key);

  const timedForDay = (key, dayIndex) => {
    const list = eventsForDay(key).filter((event) => !event.allDay);
    if (!drag) return list;

    const withoutDragged = list.filter((event) => event.id !== drag.id);
    if (drag.dayIndex === dayIndex) {
      const moving = events.find((event) => event.id === drag.id);
      if (moving) {
        withoutDragged.push({
          ...moving,
          date: key,
          start: timeFromMinutes(drag.startMin),
          end: timeFromMinutes(drag.endMin),
        });
      }
    }
    return withoutDragged;
  };

  const beginDrag = (pointerEvent, item, mode) => {
    // Current Encore is read-only; touch uses the fields instead of drag.
    if (readOnly || pointerEvent.pointerType !== "mouse") return;
    pointerEvent.preventDefault();
    pointerEvent.stopPropagation();

    const startMin = minutesFromTime(item.start);
    const endMin = minutesFromTime(item.end);
    const scroller = scrollerRef.current;
    if (startMin == null || endMin == null || !scroller) return;

    const duration = endMin - startMin;
    const startX = pointerEvent.clientX;
    const startY = pointerEvent.clientY;
    let moved = false;

    const handleMove = (event) => {
      if (!moved && Math.abs(event.clientX - startX) < 4 && Math.abs(event.clientY - startY) < 4) {
        return;
      }
      moved = true;

      const rect = scroller.getBoundingClientRect();
      const pointerMinutes = (event.clientY - rect.top + scroller.scrollTop) / PX_PER_MIN;
      const snapped = snapTo(pointerMinutes, 15);

      let dayIndex = 0;
      columnRefs.current.forEach((column, index) => {
        if (!column) return;
        const box = column.getBoundingClientRect();
        if (event.clientX >= box.left && event.clientX <= box.right) dayIndex = index;
      });

      let next;
      if (mode === "resize") {
        const nextEnd = Math.min(LAST_START + 59, Math.max(startMin + 15, snapped));
        next = { id: item.id, mode, dayIndex, startMin, endMin: nextEnd };
      } else {
        // Keep the original duration, even when dropped near the end of the day.
        const maxStart = Math.max(0, LAST_START + 59 - duration);
        const nextStart = Math.max(0, Math.min(maxStart, snapped));
        next = { id: item.id, mode, dayIndex, startMin: nextStart, endMin: nextStart + duration };
      }

      dragRef.current = next;
      setDrag(next);
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);

      const final = dragRef.current;
      dragRef.current = null;
      setDrag(null);

      // A click follows pointerup; ignore it so nothing opens twice.
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);

      if (!moved || !final) {
        onOpenEvent(item);
        return;
      }

      onMoveEvent(item.id, {
        date: dayKeys[final.dayIndex],
        start: timeFromMinutes(final.startMin),
        end: timeFromMinutes(final.endMin),
      });
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      {/* Date header — click creates an all-day event */}
      <div className="flex shrink-0 border-b border-slate-200">
        <div className="w-12 shrink-0 sm:w-14" />
        {days.map((day) => {
          const key = toDateKey(day);
          const today = isToday(day);
          const selected = key === selectedKey;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onEmptySlot({ date: key, allDay: true })}
              aria-label={
                readOnly
                  ? `Select ${format(day, "EEEE, MMMM d")}`
                  : `Add all-day sample event on ${format(day, "EEEE, MMMM d")}`
              }
              className="flex h-[68px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-l border-slate-200 hover:bg-slate-50"
            >
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                {format(day, "EEE")}
              </span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-semibold ${
                  today
                    ? "bg-blue-600 text-white"
                    : selected
                      ? "bg-blue-50 text-blue-700 ring-1 ring-blue-300"
                      : "text-slate-800"
                }`}
              >
                {format(day, "d")}
              </span>
              <span
                className={`whitespace-nowrap text-[9px] font-semibold uppercase leading-none ${
                  today ? "text-blue-600" : "invisible"
                }`}
              >
                Today
              </span>
            </button>
          );
        })}
      </div>

      {/* All-day strip */}
      <div className="flex shrink-0 border-b border-slate-200 bg-slate-50/50">
        <div className="flex w-12 shrink-0 items-start justify-end pr-1 pt-1 sm:w-14">
          <span className="text-[9px] font-medium uppercase tracking-wide text-slate-400">All-day</span>
        </div>
        {days.map((day) => {
          const key = toDateKey(day);
          const allDay = eventsForDay(key).filter((event) => event.allDay);
          return (
            <div
              key={key}
              onClick={() => onEmptySlot({ date: key, allDay: true })}
              className="min-h-[34px] min-w-0 flex-1 cursor-pointer border-l border-slate-200 p-0.5"
            >
              {allDay.slice(0, 3).map((item) => (
                <AllDayChip key={item.id} item={item} onOpen={onOpenEvent} />
              ))}
              {allDay.length > 3 && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onShowDay(day);
                  }}
                  className="w-full truncate rounded px-1 text-left text-[10px] font-medium text-slate-500 hover:bg-slate-100"
                >
                  +{allDay.length - 3} more
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Timed grid */}
      <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="flex" style={{ height: 24 * HOUR_HEIGHT }}>
          <div className="relative w-12 shrink-0 sm:w-14">
            {HOURS.map((hour) => (
              <div key={hour} className="relative" style={{ height: HOUR_HEIGHT }}>
                {hour > 0 && (
                  <span className="absolute -top-[7px] right-1 text-[10px] tabular-nums text-slate-400">
                    {format(new Date(2000, 0, 1, hour), "h a")}
                  </span>
                )}
              </div>
            ))}
          </div>

          {days.map((day, dayIndex) => {
            const key = toDateKey(day);
            const timed = timedForDay(key, dayIndex);
            const positions = layoutTimedEvents(timed);
            const today = isToday(day);

            return (
              <div
                key={key}
                ref={(element) => {
                  columnRefs.current[dayIndex] = element;
                }}
                className={`relative min-w-0 flex-1 border-l border-slate-200 ${
                  today ? "bg-blue-50/30" : ""
                }`}
              >
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: HOUR_HEIGHT }}
                    className="border-b border-slate-100"
                    onClick={(event) => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      const offset = ((event.clientY - rect.top) / HOUR_HEIGHT) * 60;
                      const start = Math.min(hour * 60 + snapTo(offset, 30), LAST_START);
                      onEmptySlot({
                        date: key,
                        allDay: false,
                        start: timeFromMinutes(start),
                        end: timeFromMinutes(Math.min(start + 60, LAST_START + 59)),
                      });
                    }}
                  />
                ))}

                {timed.map((item) => {
                  const calendar = eventTone(item);
                  const job = jobLabel(item);
                  const start = minutesFromTime(item.start);
                  const end = minutesFromTime(item.end);
                  if (start == null || end == null || end <= start) return null;

                  const position = positions.get(item.id) || { col: 0, cols: 1 };
                  const height = Math.max(18, (end - start) * PX_PER_MIN - 2);
                  const isDragged = drag && drag.id === item.id;

                  return (
                    <div
                      key={item.id}
                      className="absolute px-[1px]"
                      style={{
                        top: start * PX_PER_MIN,
                        height,
                        left: `${(position.col / position.cols) * 100}%`,
                        width: `${100 / position.cols}%`,
                      }}
                    >
                      <button
                        type="button"
                        onPointerDown={(event) => beginDrag(event, item, "move")}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (suppressClickRef.current) return;
                          onOpenEvent(item);
                        }}
                        title={itemLabel(item)}
                        aria-label={`${itemLabel(item)}, ${calendar.label}, ${format(day, "EEEE")} ${displayTimeRange(item)}`}
                        className={`group relative flex h-full w-full flex-col overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-left shadow-sm transition-shadow hover:shadow ${
                          isDragged ? "opacity-90 ring-2 ring-blue-400" : ""
                        }`}
                        style={{
                          backgroundColor: calendar.tint,
                          borderLeftColor: calendar.accent,
                        }}
                      >
                        <span
                          className="truncate text-[10px] font-semibold leading-tight tabular-nums"
                          style={{ color: calendar.accent }}
                        >
                          {displayTime(item)}
                          {height >= 42 && item.endKnown !== false
                            ? ` – ${formatTimeLabel(item.end)}`
                            : ""}
                        </span>
                        <span className="truncate text-[11px] font-semibold leading-tight text-slate-800">
                          {item.displayTitle || item.title}
                          {job && (
                            <span className="font-normal text-slate-500"> · {job}</span>
                          )}
                        </span>
                        {!readOnly && (
                          <span
                            data-resize="true"
                            aria-hidden="true"
                            onPointerDown={(event) => beginDrag(event, item, "resize")}
                            className="absolute inset-x-0 bottom-0 hidden h-2 cursor-ns-resize sm:block"
                          />
                        )}
                      </button>
                    </div>
                  );
                })}

                {today && (
                  <div
                    className="pointer-events-none absolute left-0 right-0 z-20"
                    style={{ top: nowMinutes * PX_PER_MIN }}
                  >
                    <div className="relative h-px bg-blue-500/60">
                      <span className="absolute -left-[3px] -top-[3px] h-[7px] w-[7px] rounded-full bg-blue-600" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}