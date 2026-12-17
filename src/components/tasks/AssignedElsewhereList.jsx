import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { CalendarDays, Image as ImageIcon, ListChecks, Loader2, Square } from "lucide-react";
import { format, parseISO } from "date-fns";

const SOURCE_STYLES = {
  meeting: { label: "Meeting task", Icon: CalendarDays, tone: "bg-sky-100 text-sky-700" },
  checklist: { label: "Project task", Icon: ListChecks, tone: "bg-violet-100 text-violet-700" },
  photo: { label: "Photo task", Icon: ImageIcon, tone: "bg-amber-100 text-amber-800" },
};

const prettyDate = (value) => {
  if (!value) return "";
  try {
    return format(parseISO(value), "MMM d");
  } catch {
    return value;
  }
};

/**
 * Tasks assigned to this person on other screens — a project checklist, a morning
 * meeting, an onsite photo — shown on their Tasks list with the same checkbox.
 * Ticking one completes it on its own record, so the screen it came from agrees.
 */
export default function AssignedElsewhereList({
  items = [],
  onComplete,
  busyKey = "",
  showAssignee = false,
}) {
  if (!items.length) return null;

  return (
    <section className="mt-5">
      <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-2">
        {showAssignee ? "Assigned on other screens" : "Also assigned to you"}
      </h2>
      <div className="space-y-2">
        {items.map((item) => {
          const style = SOURCE_STYLES[item.source] || SOURCE_STYLES.checklist;
          const { Icon } = style;
          const busy = busyKey === item.key;
          return (
            <div
              key={item.key}
              className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <button
                type="button"
                onClick={() => onComplete(item)}
                disabled={!!busyKey}
                className="flex-shrink-0 -m-1 p-1 mt-0.5 text-slate-400 hover:text-indigo-600 disabled:opacity-40"
                title="Mark as done"
                aria-label="Mark as done"
              >
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Square className="w-5 h-5" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 break-words">{item.title}</p>
                {item.subtitle && (
                  <p className="text-xs text-slate-500 mt-0.5 truncate">{item.subtitle}</p>
                )}
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${style.tone}`}>
                    <Icon className="w-3 h-3" /> {style.label}
                  </span>
                  {showAssignee && item.assignee && (
                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded-full">
                      {item.assignee}
                    </span>
                  )}
                  {item.date && (
                    <span className="text-[10px] text-slate-500">Due {prettyDate(item.date)}</span>
                  )}
                  {item.projectId && (
                    <Link
                      to={createPageUrl(`ProjectDetails?id=${item.projectId}`)}
                      className="text-[10px] font-semibold text-indigo-600 hover:underline"
                    >
                      Open project
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}