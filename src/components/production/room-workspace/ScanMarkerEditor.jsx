import { useState } from "react";
import { Check, Trash2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { MARKER_TYPES, defaultMarkerHeight, markerWallLabel } from "@/lib/roomScanMarkers";

/** A one-line choice of the marker's own options (gang, valves, pipe size). */
function OptionRow({ label, value, onChange, options }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          onClick={() => onChange(option.value)}
          className={`h-6 px-1.5 rounded-full border text-[10px] font-semibold transition-colors ${
            String(value) === String(option.value)
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The small form that opens after tapping a wall (or an existing marker) on the
 * scan's floor plan: what it is, how far along the wall, how high off the floor,
 * and an optional note. Saved straight onto the scan's markers.
 */
export default function ScanMarkerEditor({ marker, scan, onSave, onDelete, onCancel }) {
  const [type, setType] = useState(marker.type || "outlet");
  const [offset, setOffset] = useState(String(marker.offset_in ?? 0));
  const [height, setHeight] = useState(
    String(marker.height_in ?? defaultMarkerHeight(marker.type || "outlet"))
  );
  const [note, setNote] = useState(marker.note || "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Per-type options: how many gangs, one valve or a hot/cold pair, pipe size
  const [gang, setGang] = useState([1, 2, 3].includes(Number(marker.gang)) ? Number(marker.gang) : 1);
  const [valves, setValves] = useState(marker.valves === "single" ? "single" : "pair");
  const [pipeSize, setPipeSize] = useState(Number(marker.pipe_size_in) === 2 ? 2 : 1.5);

  const chooseType = (key) => {
    setType(key);
    setHeight(String(defaultMarkerHeight(key)));
  };

  const commit = () => {
    const options =
      type === "switch" ? { gang } : type === "water" ? { valves } : type === "drain" ? { pipe_size_in: pipeSize } : {};
    onSave({
      ...marker,
      type,
      ...options,
      offset_in: Number(offset) || 0,
      height_in: Number(height) || 0,
      note: note.trim(),
    });
  };

  return (
    <div className="absolute bottom-2 left-1/2 z-20 w-[min(340px,calc(100%-1rem))] -translate-x-1/2 rounded-xl border border-slate-200 bg-white/95 p-2.5 shadow-lg backdrop-blur-sm">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-bold text-slate-900">
          {marker.id ? "Edit marker" : "New marker"}
        </p>
        <span className="text-[10px] text-slate-500 truncate">{markerWallLabel(scan, marker)}</span>
      </div>

      <div className="mt-1.5 flex flex-wrap gap-1">
        {MARKER_TYPES.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => chooseType(option.key)}
            className={`flex items-center gap-1 h-6 px-1.5 rounded-full border text-[10px] font-semibold transition-colors ${
              type === option.key
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: option.color }} />
            {option.label}
          </button>
        ))}
      </div>

      {type === "switch" && (
        <OptionRow
          label="Gang"
          value={gang}
          onChange={setGang}
          options={[
            { value: 1, label: "1" },
            { value: 2, label: "2" },
            { value: 3, label: "3" },
          ]}
        />
      )}
      {type === "water" && (
        <OptionRow
          label="Valves"
          value={valves}
          onChange={setValves}
          options={[
            { value: "single", label: "Single" },
            { value: "pair", label: "Pair (hot/cold)" },
          ]}
        />
      )}
      {type === "drain" && (
        <OptionRow
          label="Pipe"
          value={pipeSize}
          onChange={setPipeSize}
          options={[
            { value: 1.5, label: '1½"' },
            { value: 2, label: '2"' },
          ]}
        />
      )}

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <label className="block">
          <span className="text-[10px] font-semibold text-slate-500">From left end (in)</span>
          <Input
            value={offset}
            onChange={(event) => setOffset(event.target.value)}
            inputMode="decimal"
            className="h-7 mt-0.5 text-xs"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-semibold text-slate-500">Height (in)</span>
          <Input
            value={height}
            onChange={(event) => setHeight(event.target.value)}
            inputMode="decimal"
            className="h-7 mt-0.5 text-xs"
          />
        </label>
      </div>

      <Input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Note (optional)"
        className="h-7 mt-1.5 text-xs"
      />

      <div className="mt-2 flex gap-1.5">
        <button
          type="button"
          onClick={commit}
          className="flex items-center justify-center gap-1 flex-1 h-7 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800"
        >
          <Check className="w-3.5 h-3.5" />
          Save
        </button>
        {marker.id && (
          <button
            type="button"
            onClick={() => {
              if (!confirmDelete) {
                setConfirmDelete(true);
                return;
              }
              onDelete(marker.id);
            }}
            className={`flex items-center justify-center gap-1 h-7 px-2 rounded-lg border text-[11px] font-semibold ${
              confirmDelete
                ? "border-red-300 bg-red-600 text-white hover:bg-red-700"
                : "border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600"
            }`}
            title={confirmDelete ? "Tap again to delete this marker" : "Delete this marker"}
          >
            <Trash2 className="w-3.5 h-3.5" />
            {confirmDelete ? "Confirm" : ""}
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center justify-center h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
          title="Cancel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}