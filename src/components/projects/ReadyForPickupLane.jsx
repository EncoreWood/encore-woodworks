import { Link } from "react-router-dom";
import { PackageCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { createPageUrl } from "@/utils";

// Derived, read-only lane. There is no persisted "ready_for_pickup" project
// status, so this column is a reference view built from pickup items that are
// already marked In Shop / Installers. It is deliberately not a drop target and
// carries no dollars or stage totals — the job keeps its one real stage card.
export default function ReadyForPickupLane({ items = [] }) {
  return (
    <div className="flex-shrink-0 w-full sm:w-80 min-w-0">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold text-emerald-800 truncate">Ready for Pickup</h2>
          <p className="text-[10px] leading-snug text-slate-500">
            Reference lane · from pickup items marked In Shop or Installers. Not counted in stage totals.
          </p>
        </div>
        <Badge variant="outline" className="text-xs shrink-0">
          {items.length}
        </Badge>
      </div>

      <div
        className="rounded-lg border border-dashed border-emerald-300 bg-emerald-50/60 p-3 overflow-y-auto"
        style={{ maxHeight: "calc(100vh - 260px)", minHeight: 200 }}
      >
        {items.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No jobs have pickup items marked In Shop or Installers yet.
          </p>
        ) : (
          <div className="space-y-3">
            {items.map(({ project, readyCount, rooms, items: readyItems }) => (
              <Link
                key={project.id}
                to={createPageUrl("ProjectDetails") + "?id=" + project.id}
                className="block"
              >
                <Card className="relative p-3 hover:shadow-md transition-all overflow-hidden border-emerald-200 bg-white">
                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-slate-900 text-sm line-clamp-1">
                      {project.project_name}
                    </h3>
                    {project.client_name && (
                      <p className="text-[11px] text-slate-600 truncate">{project.client_name}</p>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <PackageCheck className="w-3 h-3" />
                      {readyCount} item{readyCount === 1 ? "" : "s"} ready
                    </span>
                    {rooms.length > 0 && (
                      <p className="text-[10px] text-slate-500 break-words">{rooms.join(", ")}</p>
                    )}
                    {readyItems.length > 0 && (
                      <ul className="text-[10px] text-slate-600 space-y-0.5">
                        {readyItems.slice(0, 3).map((item) => (
                          <li key={item.id} className="line-clamp-1">
                            · {item.title || "Pickup item"}
                          </li>
                        ))}
                        {readyItems.length > 3 && (
                          <li className="text-slate-400">+{readyItems.length - 3} more</li>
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