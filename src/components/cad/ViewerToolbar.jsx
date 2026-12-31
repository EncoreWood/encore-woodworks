import { Filter, Move, MousePointer2, Tag, X, ZoomIn } from "lucide-react";

/**
 * The 3D viewer's mode toolbar. It is always docked to the bottom edge of the
 * viewer, so the room panel can never cover it: on a phone the six controls
 * share the full width, on tablet and desktop they sit centred in the space the
 * room panel leaves free.
 */
export default function ViewerToolbar({ mode, onMode, isPhone, rightInset = 0, showVisibility, onToggleVisibility, showNamesControl, showNames, onToggleNames, onClose }) {
  const iconSize = isPhone ? 16 : 20;

  const modeBtn = (key, Icon, label) => (
    <button
      key={key}
      onPointerDown={(e) => { e.stopPropagation(); onMode(mode === key ? "orbit" : key); }}
      className={`flex flex-col items-center justify-center select-none touch-manipulation transition-all ${
        isPhone ? "flex-1 min-w-0 gap-0.5 rounded-lg px-1 py-1.5 text-[10px]" : "gap-0.5 rounded-xl px-3 py-2 text-xs whitespace-nowrap"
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
    : { flex: "0 1 auto", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "8px 10px", borderRadius: 12, fontSize: 12, fontWeight: 500, whiteSpace: "nowrap", cursor: "pointer", touchAction: "manipulation" };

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
        left: 0,
        right: rightInset,
        bottom: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        padding: "8px 12px",
        paddingBottom: "calc(8px + env(safe-area-inset-bottom))",
        background: "rgba(255,255,255,0.97)",
        backdropFilter: "blur(8px)",
        borderTop: "1px solid #e2e8f0",
        boxShadow: "0 -4px 16px rgba(0,0,0,0.12)",
        overflow: "hidden",
        zIndex: 30,
      };

  return (
    <div style={wrapStyle}>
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
      {!isPhone && <div style={{ width: 1, alignSelf: "stretch", background: "#e2e8f0", margin: "0 2px" }} />}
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