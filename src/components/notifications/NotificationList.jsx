import { Link } from "react-router-dom";
import { Package, Clock, CalendarDays, CheckCircle2, Sun, FileText, ListTodo } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";

const KIND_STYLE = {
  inventory: { Icon: Package, chip: "bg-amber-100 text-amber-700" },
  time_edit: { Icon: Clock, chip: "bg-blue-100 text-blue-700" },
  time_off: { Icon: CalendarDays, chip: "bg-violet-100 text-violet-700" },
  end_of_day: { Icon: Sun, chip: "bg-amber-100 text-amber-600" },
  event_invite: { Icon: CalendarDays, chip: "bg-violet-100 text-violet-700" },
  evaluation: { Icon: FileText, chip: "bg-blue-100 text-blue-700" },
  task: { Icon: ListTodo, chip: "bg-green-100 text-green-700" },
};

// A private evaluation opens its own page with the assignment id — never a
// shared list of anyone else's evaluations.
const linkFor = (item) => {
  const base = createPageUrl(item.page);
  if (typeof item.action === "string" && item.action.startsWith("evaluation:")) {
    const id = item.action.split(":")[1];
    return id ? `${base}?assignment=${encodeURIComponent(id)}` : base;
  }
  // A task placed on a picture opens that exact picture, not a generic page.
  if (typeof item.action === "string" && item.action.startsWith("task:")) {
    const id = item.action.split(":")[1];
    return id ? `${base}?id=${encodeURIComponent(id)}` : base;
  }
  return base;
};

/**
 * Opening a notice: per-user ones (e.g. the End of Day reminder) carry an action
 * the app performs, and opening one also clears it from the bell.
 */
export function openNotification(item) {
  if (item.action === "end_of_day") {
    window.dispatchEvent(new CustomEvent("encore:open-end-of-day"));
  }
  if (item.notificationId) {
    base44.entities.Notification.update(item.notificationId, { read: true }).catch(() => {});
  }
}

/** The notification rows, shared by the desktop dropdown and the phone sheet. */
export default function NotificationList({ notifications = [], onOpen, rowClassName = "" }) {
  if (!notifications.length) {
    return (
      <div className="px-4 py-8 text-center">
        <CheckCircle2 className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
        <p className="text-xs text-slate-400">You're all caught up</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-slate-100">
      {notifications.map((item) => {
        const style = KIND_STYLE[item.kind] || KIND_STYLE.inventory;
        const Icon = style.Icon;
        return (
          <li key={item.id}>
            <Link
              to={linkFor(item)}
              onClick={() => {
                onOpen?.(item);
                openNotification(item);
              }}
              className={`flex items-start gap-2.5 px-3 py-2.5 hover:bg-slate-50 active:bg-slate-100 transition-colors ${rowClassName}`}
            >
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${style.chip}`}>
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-xs font-semibold text-slate-900 leading-snug">{item.title}</span>
                {item.description && (
                  <span className="block text-[11px] text-slate-500 leading-snug truncate">{item.description}</span>
                )}
                {item.date && (
                  <span className="block text-[10px] text-slate-400 mt-0.5">
                    {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}