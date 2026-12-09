import { Link } from "react-router-dom";
import { ChevronDown, Factory, DoorOpen } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createPageUrl } from "@/utils";
import { toneFor } from "./calendarTones";

// A job the shop is working on today. Its name opens the two places that job
// lives: the production board, or that job's room info.
export default function WorkingOnRow({ ev }) {
  const job = ev.workingOn || {};
  const rooms = job.rooms || [];
  const boardUrl =
    createPageUrl("ShopProduction") +
    (job.project_id ? `?project_id=${encodeURIComponent(job.project_id)}` : "");
  const roomUrl = (room) =>
    createPageUrl("ShopProduction") +
    `?project_id=${encodeURIComponent(job.project_id)}&room=${encodeURIComponent(room)}`;

  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5">
        <span className={`h-2 w-2 flex-shrink-0 rounded-full ${toneFor(ev).dot}`} />
        <span className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-500">Working on</span>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Open options for ${ev.title}`}
            className="mt-0.5 flex max-w-full items-center gap-1 text-left text-sm font-semibold leading-snug text-slate-900 hover:text-amber-700 hover:underline"
          >
            <span className="truncate">{ev.title}</span>
            <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel className="truncate">{ev.title}</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link to={boardUrl}>
              <Factory className="mr-2 h-4 w-4 text-amber-600" />
              View Shop Production
            </Link>
          </DropdownMenuItem>
          {job.project_id && rooms.length > 0 && <DropdownMenuSeparator />}
          {job.project_id &&
            rooms.map((room) => (
              <DropdownMenuItem key={room} asChild>
                <Link to={roomUrl(room)}>
                  <DoorOpen className="mr-2 h-4 w-4 text-slate-500" />
                  <span className="truncate">{rooms.length > 1 ? `Room info · ${room}` : "View room info"}</span>
                </Link>
              </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {(ev.details || []).filter(Boolean).map((d, i) => (
        <p key={i} className="truncate text-[11px] text-slate-500">
          {d}
        </p>
      ))}
    </>
  );
}