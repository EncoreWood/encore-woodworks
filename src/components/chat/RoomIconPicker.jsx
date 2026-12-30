import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CHAT_ROOM_ICONS } from "@/lib/chatRoomIcons";

// Picks the icon that sits beside a chat room's name. Picking one saves it
// straight away; "No icon" clears it and brings back the plain colored dot.
export default function RoomIconPicker({ open, onOpenChange, roomName, currentIcon, onSelect }) {
  const choose = (icon) => {
    onSelect(icon);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Room Icon{roomName ? ` — ${roomName}` : ""}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-7 gap-1.5 max-h-[50vh] overflow-y-auto pr-1">
          {CHAT_ROOM_ICONS.map(({ name, Icon }) => (
            <button
              key={name}
              type="button"
              onClick={() => choose(name)}
              title={name}
              className={`aspect-square flex items-center justify-center rounded-lg border transition-colors ${
                currentIcon === name
                  ? "border-amber-500 bg-amber-50 text-amber-700"
                  : "border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-5 h-5" />
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => choose("")}>
            No icon
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}