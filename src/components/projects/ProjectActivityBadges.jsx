import { HardHat, Hammer } from "lucide-react";
import { parseDate } from "@/lib/parseDate";

// Overlap badges for a project card whose primary stage is In Production while
// installation is already running (or the mirror case). Purely read-only: the
// card still belongs to its one real stage column and links to the same job.
export default function ProjectActivityBadges({ activity }) {
  if (!activity?.showOverlap) return null;

  const install = activity.installs[0];
  const installDate = install?.date ? parseDate(install.date) : null;
  const crew = (install?.crew || []).filter(Boolean);

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        {activity.alsoInstalling && (
          <span className="inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">
            <HardHat className="w-3 h-3" />
            Also installing
          </span>
        )}
        {activity.alsoInProduction && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            <Hammer className="w-3 h-3" />
            Also in production
          </span>
        )}
      </div>
      <p className="text-[10px] leading-snug text-slate-500">
        {activity.alsoInstalling
          ? `Install in progress${installDate ? ` · ${installDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}${crew.length ? ` · ${crew.join(", ")}` : ""}`
          : `${activity.productionCards} production card${activity.productionCards === 1 ? "" : "s"} still active${activity.productionRooms.length ? ` · ${activity.productionRooms.join(", ")}` : ""}`}
      </p>
    </div>
  );
}