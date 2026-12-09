import { useState } from "react";
import { format } from "date-fns";
import { CalendarDays, GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const dayLabel = (day) => format(new Date(`${day}T00:00:00`), "MMM d");

/**
 * The open tasks behind a manager's schedule, dated and undated. A task does not
 * need a date: drag one onto a day in the grid, or use the calendar button to
 * type a date in. Nothing here is a copy — every row points at the real Task or
 * calendar entry the app already stores.
 */
export default function ManagerTaskSidebar({
  rows = [],
  ownerLabel = "",
  showOwner = false,
  onMove,
  onDragStartRow,
  onDragEndRow,
  onAddTask,
  canEditRow = () => true,
}) {
  const [editingKey, setEditingKey] = useState(null);
  const undated = rows.filter((row) => !row.date);
  const dated = rows.filter((row) => !!row.date);

  const renderRow = (row) => {
    // Someone else's task can be read here, but only its own manager (or an
    // admin) reschedules it.
    const editable = canEditRow(row);
    return (
    <div
      key={row.key}
      draggable={editable}
      onDragStart={
        editable
          ? (e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", row.key);
              onDragStartRow?.(row);
            }
          : undefined
      }
      onDragEnd={editable ? () => onDragEndRow?.() : undefined}
      className={`group flex items-start gap-1.5 border-b border-slate-100 px-2 py-1.5 last:border-b-0 ${
        editable ? "hover:bg-amber-50/60" : ""
      }`}
    >
      {editable ? (
        <GripVertical
          className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 cursor-grab text-slate-300 group-hover:text-slate-400"
          aria-hidden="true"
        />
      ) : (
        <span className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold leading-snug text-slate-800">{row.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
          {row.date ? dayLabel(row.date) : <span className="italic">No date yet</span>}
          {showOwner && <span className="font-semibold text-slate-600">· {row.owner_name}</span>}
        </p>
        {editingKey === row.key && (
          <Input
            type="date"
            autoFocus
            defaultValue={row.date || ""}
            aria-label={`Set a date for ${row.title}`}
            onChange={(e) => {
              const value = e.target.value;
              setEditingKey(null);
              if (value) onMove?.(row, value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setEditingKey(null);
            }}
            className="mt-1 h-8 text-xs"
          />
        )}
      </div>
      {editable && (
        <button
          type="button"
          aria-label={`Set a date for ${row.title}`}
          onClick={() => setEditingKey(editingKey === row.key ? null : row.key)}
          className="mt-0.5 flex-shrink-0 rounded p-1 text-slate-400 hover:bg-white hover:text-amber-700"
        >
          <CalendarDays className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Tasks</h3>
          {ownerLabel && <p className="truncate text-xs font-semibold text-slate-800">{ownerLabel}</p>}
        </div>
        <span className="flex-shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
          {rows.length}
        </span>
        {onAddTask && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 flex-shrink-0 gap-1 px-1.5 text-[11px]"
            onClick={onAddTask}
          >
            <Plus className="h-3 w-3" /> Add
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {rows.length === 0 ? (
          <p className="px-2.5 py-6 text-center text-[11px] italic text-slate-400">
            No open tasks.
          </p>
        ) : (
          <>
            {undated.length > 0 && (
              <section>
                <p className="bg-amber-50/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                  No date yet ({undated.length})
                </p>
                {undated.map(renderRow)}
              </section>
            )}
            {dated.length > 0 && (
              <section>
                <p className="bg-slate-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Scheduled ({dated.length})
                </p>
                {dated.map(renderRow)}
              </section>
            )}
          </>
        )}
      </div>

      <p className="flex-shrink-0 border-t border-slate-200 px-2.5 py-1.5 text-[10px] leading-snug text-slate-500">
        Drag your task onto a day, or use the calendar button to set its date.
      </p>
    </div>
  );
}