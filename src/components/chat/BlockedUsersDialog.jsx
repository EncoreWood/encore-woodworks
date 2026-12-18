import { Ban, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/** Everyone this user has blocked, with a way to let them back in. */
export default function BlockedUsersDialog({ open, onOpenChange, blocks = [], onUnblock, unblocking }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Blocked people</DialogTitle>
          <DialogDescription>
            Their messages are hidden from your chat. Unblock to see them again.
          </DialogDescription>
        </DialogHeader>

        {blocks.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">You haven't blocked anyone.</p>
        ) : (
          <div className="space-y-2">
            {blocks.map((block) => (
              <div
                key={block.id}
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2"
              >
                <Ban className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span className="flex-1 truncate text-sm font-medium text-slate-800">
                  {block.blocked_name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onUnblock(block.id)}
                  disabled={unblocking}
                  className="h-7 px-2 text-xs text-amber-700 hover:bg-amber-50"
                >
                  <X className="w-3 h-3 mr-1" />Unblock
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}