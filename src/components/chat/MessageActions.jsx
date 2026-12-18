import { MoreHorizontal, Flag, Ban } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * The small menu on a message from someone else: report that message, or block
 * its author so their messages stop appearing in this chat.
 */
export default function MessageActions({ authorName, onReport, onBlock }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="self-center opacity-0 group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100 transition-opacity p-1.5 hover:bg-slate-200 rounded-full"
          title="More"
        >
          <MoreHorizontal className="w-3.5 h-3.5 text-slate-500" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={() => onReport()} className="text-xs">
          <Flag className="w-3.5 h-3.5 mr-2" />
          Report message
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onBlock()} className="text-xs text-red-600 focus:text-red-600">
          <Ban className="w-3.5 h-3.5 mr-2" />
          Block {authorName}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}