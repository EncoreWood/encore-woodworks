import { useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ClipboardList, Factory, X } from "lucide-react";
import { HOTSPOT_SAVE_BLOCKED_NOTICE } from "@/lib/onsiteHotspots";
import OnsiteHotspotPickupForm from "./OnsiteHotspotPickupForm";
import OnsiteHotspotCardPicker from "./OnsiteHotspotCardPicker";

/**
 * The chooser a staff member sees after marking a spot or an area on an onsite
 * photo: create a Pickup card from it, or link an existing Production card.
 *
 * Nothing here writes. The photo's stored markup can only keep pen/arrow/box
 * marks, so a link has nowhere to live until the shared photo schema gains the
 * fields for it; the notice says so plainly instead of creating a record whose
 * mark would be lost.
 */
export default function OnsiteHotspotChooser({ hotspot, project, roomName, photoLabel = "", onClose }) {
  const [step, setStep] = useState("choose");
  const area = hotspot?.tool === "region" ? "area" : "spot";

  return createPortal(
    <div className="fixed inset-0 z-[140] bg-slate-950/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Link a card to this mark"
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white overflow-hidden"
      >
        <div className="flex items-center gap-1 px-2 py-2 border-b border-slate-200 flex-shrink-0">
          {step !== "choose" && (
            <button
              type="button"
              onClick={() => setStep("choose")}
              className="flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:bg-slate-100"
              title="Back"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="min-w-0 flex-1 px-1">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {step === "pickup" ? "Create a Pickup card" : step === "production" ? "Link a Production card" : `Marked ${area}`}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {[project?.project_name, roomName, photoLabel].filter(Boolean).join(" · ")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center w-10 h-10 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title="Close"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3">
          {step === "choose" ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setStep("pickup")}
                className="w-full min-h-[68px] flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-amber-400 hover:bg-amber-50/60"
              >
                <ClipboardList className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">Create Pickup Card</span>
                  <span className="block text-[11px] text-slate-500">
                    A new item in this room's Pickup / Missing list, from this {area}.
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setStep("production")}
                className="w-full min-h-[68px] flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-blue-400 hover:bg-blue-50/60"
              >
                <Factory className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">Link Production Card</span>
                  <span className="block text-[11px] text-slate-500">
                    Point this {area} at a card already in this job and room.
                  </span>
                </span>
              </button>
              <p className="text-[11px] text-slate-500 pt-1">{HOTSPOT_SAVE_BLOCKED_NOTICE}</p>
            </div>
          ) : step === "pickup" ? (
            <OnsiteHotspotPickupForm project={project} roomName={roomName} onClose={onClose} />
          ) : (
            <OnsiteHotspotCardPicker projectId={project?.id} roomName={roomName} onClose={onClose} />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}