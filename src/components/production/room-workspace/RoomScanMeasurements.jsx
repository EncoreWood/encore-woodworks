import { useEffect, useRef, useState } from "react";
import { Lock, LockOpen, Pencil, Check, X, Ruler } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  formatFeetInches,
  itemDimensions,
  itemTitle,
  parseLengthToInches,
} from "@/lib/roomScanModel";
import { METERS_TO_INCHES } from "@/lib/roomScanPlan";

const GROUPS = [
  { key: "walls", label: "Walls" },
  { key: "doors", label: "Doors" },
  { key: "windows", label: "Windows" },
  { key: "openings", label: "Openings" },
  { key: "objects", label: "Fixtures & Cabinets" },
];

const CONFIDENCE = {
  high: "bg-green-500",
  medium: "bg-amber-500",
  low: "bg-slate-400",
};

function inchesToMeters(inches) {
  return inches === null ? undefined : inches / METERS_TO_INCHES;
}

/** Every dimension the row edits, converted back to inches, meters and a label. */
function buildPatch(kind, draft) {
  const patch = { notes: draft.notes || "" };
  const width = parseLengthToInches(draft.width);
  const height = parseLengthToInches(draft.height);
  if (width !== null) {
    patch.widthInches = width;
    patch.widthMeters = inchesToMeters(width);
    patch.widthFeetInches = formatFeetInches(width);
  }
  if (height !== null) {
    patch.heightInches = height;
    patch.heightMeters = inchesToMeters(height);
    patch.heightFeetInches = formatFeetInches(height);
  }
  if (kind === "objects") {
    const depth = parseLengthToInches(draft.depth);
    if (depth !== null) {
      patch.depthInches = depth;
      patch.depthMeters = inchesToMeters(depth);
      patch.depthFeetInches = formatFeetInches(depth);
    }
  }
  return patch;
}

function ItemEditor({ kind, item, onSave, onCancel }) {
  const [draft, setDraft] = useState({
    width: item.widthFeetInches || (item.widthInches ? formatFeetInches(item.widthInches) : ""),
    height: item.heightFeetInches || (item.heightInches ? formatFeetInches(item.heightInches) : ""),
    depth: item.depthFeetInches || (item.depthInches ? formatFeetInches(item.depthInches) : ""),
    notes: item.notes || "",
  });
  const set = (key) => (event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }));

  return (
    <div className="mt-1 rounded-lg border border-amber-200 bg-amber-50/60 p-2 space-y-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Width</span>
          <Input value={draft.width} onChange={set("width")} placeholder={`12' 4"`} className="h-8 text-xs" />
        </label>
        {kind === "objects" && (
          <label className="block">
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Depth</span>
            <Input value={draft.depth} onChange={set("depth")} placeholder={`2' 0"`} className="h-8 text-xs" />
          </label>
        )}
        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Height</span>
          <Input value={draft.height} onChange={set("height")} placeholder={`8' 0"`} className="h-8 text-xs" />
        </label>
      </div>
      <p className="text-[10px] text-slate-400">
        Type feet and inches (12' 4 1/2") or plain inches (148.5).
      </p>
      <Textarea
        value={draft.notes}
        onChange={set("notes")}
        placeholder="Shop note for this item"
        className="text-xs min-h-[52px]"
      />
      <div className="flex justify-end gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-1 h-7 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-600"
        >
          <X className="w-3 h-3" /> Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave(buildPatch(kind, draft))}
          className="flex items-center gap-1 h-7 px-2 rounded-md bg-amber-600 text-white text-[11px] font-semibold hover:bg-amber-700"
        >
          <Check className="w-3 h-3" /> Save
        </button>
      </div>
    </div>
  );
}

/**
 * The scanned measurements, grouped. Clicking a row highlights that item on the
 * floor plan; each row's dimensions can be overridden, verified (locked) and
 * annotated without touching the original scan data.
 */
export default function RoomScanMeasurements({ scan, selectedKey, onSelect, onUpdateItem }) {
  const [editingKey, setEditingKey] = useState(null);
  const rowRefs = useRef({});

  // Picking an item on the plan scrolls its row into view here
  useEffect(() => {
    if (!selectedKey) return;
    rowRefs.current[selectedKey]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedKey]);

  const groups = GROUPS.map((group) => ({
    ...group,
    items: (scan?.[group.key] || []).map((item, index) => ({
      item,
      index,
      key: `${group.key}:${item.id}`,
      title: itemTitle(group.key, item, index),
    })),
  })).filter((group) => group.items.length > 0);

  if (groups.length === 0) {
    return (
      <p className="px-3 py-6 text-center text-xs text-slate-400">
        This scan did not detect any walls, openings or fixtures.
      </p>
    );
  }

  return (
    <div className="divide-y divide-slate-100">
      {groups.map((group) => (
        <section key={group.key} className="py-2">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {group.label} ({group.items.length})
          </p>
          <div className="space-y-0.5">
            {group.items.map(({ item, key, title }) => {
              const selected = key === selectedKey;
              const editing = key === editingKey;
              return (
                <div
                  key={key}
                  ref={(node) => { rowRefs.current[key] = node; }}
                  className={selected ? "bg-amber-50" : ""}
                >
                  <div className="flex items-start gap-1 px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => onSelect?.(selected ? null : key)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${CONFIDENCE[item.confidence] || "bg-slate-300"}`}
                          title={`${item.confidence || "unknown"} confidence`}
                        />
                        <span className={`text-xs font-semibold truncate ${selected ? "text-amber-900" : "text-slate-800"}`}>
                          {title}
                        </span>
                        {item.locked && <Lock className="w-3 h-3 text-green-600 flex-shrink-0" />}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                        <Ruler className="w-3 h-3 flex-shrink-0 text-slate-400" />
                        <span className="truncate">{itemDimensions(group.key, item)}</span>
                      </span>
                      {item.notes && (
                        <span className="mt-0.5 block text-[11px] text-slate-500 italic truncate">{item.notes}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateItem(group.key, item.id, { locked: !item.locked })}
                      title={item.locked ? "Unlock dimension" : "Lock verified dimension"}
                      aria-label={item.locked ? "Unlock dimension" : "Lock verified dimension"}
                      className={`flex items-center justify-center w-7 h-7 rounded-md flex-shrink-0 ${
                        item.locked ? "text-green-600 hover:bg-green-50" : "text-slate-400 hover:bg-slate-100"
                      }`}
                    >
                      {item.locked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingKey(editing ? null : key)}
                      title="Adjust dimensions"
                      aria-label="Adjust dimensions"
                      className="flex items-center justify-center w-7 h-7 rounded-md text-slate-400 hover:bg-slate-100 flex-shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {editing && (
                    <div className="px-2 pb-2">
                      <ItemEditor
                        kind={group.key}
                        item={item}
                        onCancel={() => setEditingKey(null)}
                        onSave={(patch) => {
                          onUpdateItem(group.key, item.id, patch);
                          setEditingKey(null);
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}