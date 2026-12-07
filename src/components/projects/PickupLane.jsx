import { Link } from "react-router-dom";
import { PackageCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { createPageUrl } from "@/utils";

// Derived, read-only lane. "Pickup" is the shop's final punch-list: the items
// still open before the job can be finished (the Pickup page's open items).
// There is no persisted pickup project stage, so this column is a reference
// view only: not a drop target, no dollars and no stage totals, so a job keeps
// its one real stage card and is never counted twice. The work itself happens
// on the existing Pickup list.
export default function PickupLane({ items = [] }) {
  return (
    <div className="flex-shrink-0 w-full sm:w-80 min-w-0">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold text-amber-800 truncate">Pickup</h2>
          <p className="text-[10px] leading-snug text-slate-500">
            Final items still open before the job can be finished.
          </p>
          <Link
            to={createPageUrl("PickupList")}
            className="mt-1 inline-block text-[10px] font-medium text-amber-700 hover:underline"
          >
            Open Pickup list
          </Link>
        </div>
        <Badge variant="outline" className="text-xs shrink-0">
          {items.length}
        </Badge>
      </div>

      <div
        className="rounded-lg border border-dashed border-amber-300 bg-amber-50/60 p-3 overflow-y-auto"
        style={{ maxHeight: "calc(100vh - 260px)", minHeight: 200 }}
      >
        {items.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No jobs have open pickup items right now.
          </p>
        ) : (
          <div className="space-y-3">
            {items.map(({ project, openCount, inProgressCount, rooms, items: openItems }) => (
              <Link
                key={project.id}
                to={createPageUrl("ProjectDetails") + "?id=" + project.id}
                className="block"
              >
                <Card className="relative p-3 hover:shadow-md transition-all overflow-hidden border-amber-200 bg-white">
                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-slate-900 text-sm line-clamp-1">
                      {project.project_name}
                    </h3>
                    {project.client_name && (
                      <p className="text-[11px] text-slate-600 truncate">{project.client_name}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                        <PackageCheck className="w-3 h-3" />
                        {openCount} open item{openCount === 1 ? "" : "s"}
                      </span>
                      {inProgressCount > 0 && (
                        <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {inProgressCount} in progress
                        </span>
                      )}
                    </div>
                    {rooms.length > 0 && (
                      <p className="text-[10px] text-slate-500 break-words">{rooms.join(", ")}</p>
                    )}
                    {openItems.length > 0 && (
                      <ul className="text-[10px] text-slate-600 space-y-0.5">
                        {openItems.slice(0, 3).map((item) => (
                          <li key={item.id} className="line-clamp-1">
                            · {item.title || "Pickup item"}
                          </li>
                        ))}
                        {openItems.length > 3 && (
                          <li className="text-slate-400">+{openItems.length - 3} more</li>
                        )}
                      </ul>
                    )}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}