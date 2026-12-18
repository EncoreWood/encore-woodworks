import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Badge } from "@/components/ui/badge";
import { Calendar, ChevronRight, DollarSign } from "lucide-react";
import { format } from "date-fns";
import { parseDate } from "@/lib/parseDate";
import { cn } from "@/lib/utils";
import UnreadBadge from "@/components/projects/UnreadBadge";

const priorityColors = {
  low: "bg-blue-100 text-blue-700",
  medium: "bg-slate-100 text-slate-700",
  high: "bg-amber-100 text-amber-700",
  urgent: "bg-red-100 text-red-700",
};

/**
 * The project card on a phone: one short row the shop can scan — job, client,
 * due date, value — and tap straight through to the project. Everything else the
 * board card carries (managers, rooms, tasks, card actions) lives on the project
 * page it opens, so a column of jobs stays readable without a long scroll.
 */
export default function ProjectMobileCard({ project, unread }) {
  const budget =
    (project.base_amount || project.total_amount || project.estimated_budget || 0) +
    (project.change_orders || []).reduce((sum, co) => sum + (co.amount || 0), 0);

  return (
    <Link
      to={createPageUrl("ProjectDetails") + "?id=" + project.id}
      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 shadow-sm active:bg-slate-50"
      style={project.card_color ? { borderLeft: `4px solid ${project.card_color}` } : undefined}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <h3 className="truncate text-[13px] font-semibold leading-tight text-slate-900">
            {project.project_name}
          </h3>
          {unread?.total > 0 && <UnreadBadge count={unread.total} />}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-tight text-slate-500">
          {project.client_name && <span className="max-w-[45%] truncate">{project.client_name}</span>}
          {project.estimated_completion && (
            <span className="inline-flex items-center gap-0.5">
              <Calendar className="h-3 w-3" />
              {format(parseDate(project.estimated_completion), "MMM d")}
            </span>
          )}
          {budget > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <DollarSign className="h-3 w-3" />
              {budget.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          )}
          {project.rooms?.length > 0 && (
            <span>{project.rooms.length} rm</span>
          )}
        </div>
      </div>
      <Badge
        className={cn(
          "flex-shrink-0 border-0 text-[10px] capitalize",
          priorityColors[project.priority] || priorityColors.medium
        )}
      >
        {project.priority || "medium"}
      </Badge>
      <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-400" />
    </Link>
  );
}