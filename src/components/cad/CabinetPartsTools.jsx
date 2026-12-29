import { useState } from "react";
import { Boxes, Check, ChevronDown, ChevronRight, Maximize2, Minimize2 } from "lucide-react";

const BTN = "flex min-h-[36px] items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium";
const IDLE = "border-slate-200 bg-white text-slate-600 hover:bg-slate-100";
const ACTIVE = "border-violet-300 bg-violet-50 text-violet-700";

/**
 * Cabinet-only view controls: look at one cabinet on its own, pull its parts apart,
 * and switch whole layers of the cabinet on and off.
 */
export default function CabinetPartsTools({
  isolate,
  onToggleIsolate,
  partCount,
  explode,
  onExplodeChange,
  layers = [],
  hiddenLayers = [],
  onToggleLayer,
}) {
  const [layersOpen, setLayersOpen] = useState(false);

  return (
    <div className="flex-shrink-0 space-y-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
      <button
        type="button"
        onClick={onToggleIsolate}
        className={`${BTN} w-full ${isolate ? ACTIVE : IDLE}`}
      >
        {isolate ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        {isolate ? "Back to room" : "Cabinet only"}
      </button>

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

      {layers.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setLayersOpen((v) => !v)}
            className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left hover:bg-slate-100"
          >
            {layersOpen
              ? <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
              : <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />}
            <span className="flex-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Product Layers
            </span>
            <span className="text-[10px] text-slate-400">
              {layers.length - layers.filter((l) => hiddenLayers.includes(l.key)).length}/{layers.length}
            </span>
          </button>

          {layersOpen && (
            <div className="mt-1 max-h-56 overflow-y-auto overscroll-contain rounded-md border border-slate-200 bg-white">
              {layers.map((layer) => {
                const shown = !hiddenLayers.includes(layer.key);
                return (
                  <button
                    key={layer.key}
                    type="button"
                    onClick={() => onToggleLayer(layer.key)}
                    className="flex w-full items-center gap-2 border-b border-slate-100 px-2 py-1.5 text-left last:border-0 hover:bg-slate-50"
                  >
                    <span
                      className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border ${
                        shown ? "border-violet-500 bg-violet-600 text-white" : "border-slate-300 bg-white"
                      }`}
                    >
                      {shown && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate text-[12px] ${
                        shown ? "text-slate-800" : "text-slate-400 line-through"
                      }`}
                    >
                      {layer.label}
                    </span>
                    <span className="flex-shrink-0 text-[10px] text-slate-400">{layer.count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}