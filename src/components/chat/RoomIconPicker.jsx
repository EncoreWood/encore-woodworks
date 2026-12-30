import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CHAT_ROOM_ICONS, ROOM_ICON_COLORS } from "@/lib/chatRoomIcons";

// Picks the icon that sits beside a chat room's name, and its color.
// Picking an icon saves it and closes; a color applies straight away so a few
// can be tried without reopening. "No icon" clears it back to the plain dot.
export default function RoomIconPicker({ open, onOpenChange, roomName, currentIcon, currentColor, onSelect, onSelectColor }) {
  const chooseIcon = (icon) => {
    onSelect(icon);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Room Icon{roomName ? ` — ${roomName}` : ""}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Icon</p>
            <div className="grid grid-cols-7 gap-1.5 max-h-[42vh] overflow-y-auto pr-1">
              {CHAT_ROOM_ICONS.map(({ name, Icon }) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => chooseIcon(name)}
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
          </div>

          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Color</p>
            <div className="flex flex-wrap gap-1.5">
              {ROOM_ICON_COLORS.map(({ name, value }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onSelectColor(value)}
                  title={name}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    currentColor === value ? "ring-2 ring-offset-2 ring-slate-500" : "hover:scale-110"
                  }`}
                  style={{ backgroundColor: value }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => chooseIcon("")}>
            No icon
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}