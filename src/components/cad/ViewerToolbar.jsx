import { Filter, Move, MousePointer2, RotateCcw, Tag, X, ZoomIn } from "lucide-react";

/**
 * The 3D viewer's mode toolbar. On a phone it is a compact bar docked to the
 * bottom edge (all six controls share the width, clear of the home indicator);
 * on tablet and desktop it stays the floating pill it always was.
 */
export default function ViewerToolbar({ mode, onMode, isPhone, bottomOffset = 32, showVisibility, onToggleVisibility, showNamesControl, showNames, onToggleNames, onClose }) {
  const iconSize = isPhone ? 16 : 20;

  const modeBtn = (key, Icon, label) => (
    <button
      key={key}
      onPointerDown={(e) => { e.stopPropagation(); onMode(key); }}
      className={`flex flex-col items-center justify-center select-none touch-manipulation transition-all ${
        isPhone ? "flex-1 min-w-0 gap-0.5 rounded-lg px-1 py-1.5 text-[10px]" : "gap-1 rounded-xl px-4 py-3 text-sm"
      } font-medium ${
        mode === key
          ? "bg-slate-800 text-white shadow-md"
          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 active:bg-slate-100"
      }`}
    >
      <Icon size={iconSize} />
      {label}
    </button>
  );

  const toolStyle = isPhone
    ? { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, padding: "6px 2px", borderRadius: 8, fontSize: 10, fontWeight: 600, cursor: "pointer", touchAction: "manipulation" }
    : { display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", borderRadius: 12, fontSize: 14, fontWeight: 500, cursor: "pointer", touchAction: "manipulation" };

  const wrapStyle = isPhone
    ? {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        display: "flex",
        alignItems: "stretch",
        gap: 4,
        padding: "6px 8px",
        paddingBottom: "calc(6px + env(safe-area-inset-bottom))",
        background: "rgba(255,255,255,0.97)",
        backdropFilter: "blur(8px)",
        borderTop: "1px solid #e2e8f0",
        boxShadow: "0 -4px 16px rgba(0,0,0,0.12)",
        zIndex: 30,
      }
    : {
        position: "absolute",
        bottom: bottomOffset,
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "rgba(255,255,255,0.95)",
        backdropFilter: "blur(8px)",
        borderRadius: 20,
        padding: "12px 16px",
        border: "1px solid #e2e8f0",
        boxShadow: "0 8px 32px rgba(0,0,0,0.15)",
        zIndex: 10,
      };

  return (
    <div style={wrapStyle}>
      {modeBtn("orbit", RotateCcw, "Orbit")}
      {modeBtn("pan", Move, "Pan")}
      {modeBtn("zoom", ZoomIn, "Zoom")}
      {modeBtn("pick", MousePointer2, "Pick")}
      {showNamesControl && (
        <button
          onPointerDown={(e) => { e.stopPropagation(); onToggleNames(); }}
          title={showNames ? "Hide cabinet names" : "Show cabinet names"}
          style={{
            ...toolStyle,
            border: `1px solid ${showNames ? "#ddd6fe" : "#cbd5e1"}`,
            background: showNames ? "#f5f3ff" : "#f8fafc",
            color: showNames ? "#7c3aed" : "#64748b",
          }}
        >
          <Tag size={iconSize} />
          Names
        </button>
      )}
      {!isPhone && <div style={{ width: 1, height: 48, background: "#e2e8f0", margin: "0 4px" }} />}
      <button
        onPointerDown={() => onToggleVisibility()}
        style={{
          ...toolStyle,
          border: `1px solid ${showVisibility ? "#bfdbfe" : "#cbd5e1"}`,
          background: showVisibility ? "#eff6ff" : "#f8fafc",
          color: showVisibility ? "#3b82f6" : "#64748b",
        }}
      >
        <Filter size={iconSize} />
        Filter
      </button>
      <button
        onPointerDown={onClose}
        style={{ ...toolStyle, border: "1px solid #fecaca", background: "#fff1f2", color: "#ef4444" }}
      >
        <X size={iconSize} />
        Exit
      </button>
    </div>
  );
}