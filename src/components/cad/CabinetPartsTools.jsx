import { Boxes, DoorOpen, Maximize2, Minimize2 } from "lucide-react";

const BTN = "flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium";
const IDLE = "border-slate-200 bg-white text-slate-600 hover:bg-slate-100";
const ACTIVE = "border-violet-300 bg-violet-50 text-violet-700";

/**
 * Cabinet-only view controls: look at one cabinet on its own, take its doors off
 * and pull its parts apart.
 */
export default function CabinetPartsTools({
  isolate,
  onToggleIsolate,
  doorCount,
  doorsHidden,
  onToggleDoors,
  partCount,
  explode,
  onExplodeChange,
}) {
  return (
    <div className="flex-shrink-0 space-y-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onToggleIsolate}
          className={`${BTN} flex-1 ${isolate ? ACTIVE : IDLE}`}
        >
          {isolate ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {isolate ? "Back to room" : "Cabinet only"}
        </button>
        {doorCount > 0 && (
          <button
            type="button"
            onClick={onToggleDoors}
            className={`${BTN} flex-1 ${doorsHidden ? ACTIVE : IDLE}`}
          >
            <DoorOpen className="h-3.5 w-3.5" />
            {doorsHidden ? "Show doors" : `Remove doors (${doorCount})`}
          </button>
        )}
      </div>

      {partCount > 1 && (
        <div className="flex items-center gap-2">
          <Boxes className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
          <span className="text-[11px] font-medium text-slate-600">Explode</span>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(explode * 100)}
            onChange={(e) => onExplodeChange(Number(e.target.value) / 100)}
            className="h-1.5 flex-1 accent-violet-600"
          />
          {explode > 0 && (
            <button
              type="button"
              onClick={() => onExplodeChange(0)}
              className="text-[11px] text-slate-400 hover:text-slate-700"
            >
              Reset
            </button>
          )}
        </div>
      )}
    </div>
  );
}