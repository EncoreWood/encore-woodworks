import { useEffect, useMemo, useRef, useState } from "react";
import { ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import {
  planBounds,
  itemSegment,
  objectCorners,
  floorPolygon,
  objectColor,
  prettyCategory,
} from "@/lib/roomScanPlan";
import { formatFeetInches } from "@/lib/roomScanModel";
import { MARKER_TYPES, markerPoint, markerType } from "@/lib/roomScanMarkers";
import MarkerGlyph from "./MarkerGlyph";

const WALL = "#0f172a";
const DOOR = "#f59e0b";
const WINDOW = "#0ea5e9";
const OPENING = "#94a3b8";
const HIGHLIGHT = "#f97316";

function Legend({ showFurniture = true, markerKeys = [], variant = "float" }) {
  const rows = [
    { label: "Wall", color: WALL },
    { label: "Door", color: DOOR },
    { label: "Window", color: WINDOW },
    { label: "Opening", color: OPENING },
  ];
  if (showFurniture) rows.push({ label: "Fixture", color: "#a16207" });
  // "bar" is a row under the plan (phones), "float" a card over its corner
  const bar = variant === "bar";
  return (
    <div
      className={
        bar
          ? "pointer-events-none flex-shrink-0 border-t border-slate-200 bg-white px-2 py-1.5"
          : "pointer-events-none absolute bottom-2 left-2 rounded-lg bg-white/90 border border-slate-200 px-2 py-1.5 backdrop-blur-sm"
      }
    >
      <div className={`flex flex-wrap gap-x-3 gap-y-1 ${bar ? "" : "max-w-[220px]"}`}>
        {rows.map((row) => (
          <span key={row.label} className="flex items-center gap-1 text-[10px] text-slate-600">
            <span className="w-3 h-[3px] rounded-full" style={{ backgroundColor: row.color }} />
            {row.label}
          </span>
        ))}
        {markerKeys.map((key) => (
          <span key={key} className="flex items-center gap-1 text-[10px] text-slate-600">
            <svg viewBox="-8 -8 16 16" className="w-3 h-3 flex-shrink-0">
              <MarkerGlyph type={key} />
            </svg>
            {markerType(key).label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Interactive 2D top-down floor plan of a RoomScan. Drawn from the scan's own
 * wall / opening / object positions, with drag-to-pan, wheel-or-button zoom, and
 * a dimension label on every wall. Clicking anything reports its key so the
 * measurements list can highlight the same item.
 */
export default function FloorPlanViewer({
  scan,
  selectedKey,
  onSelect,
  showFurniture = true,
  markers = [],
  showMarkers = true,
  addingMarker = false,
  onPlaceMarker,
  onMarkerTap,
  activeMarkerId,
}) {
  const wrapRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A different scan always opens fitted to the screen
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [scan?.id]);

  const bounds = useMemo(() => planBounds(scan), [scan]);
  const fitScale = size.w > 0 && size.h > 0
    ? Math.min((size.w - 48) / bounds.width, (size.h - 48) / bounds.height)
    : 24;
  const scale = Math.max(fitScale * zoom, 0.05);

  const zoomBy = (factor, anchor) => {
    const next = Math.min(8, Math.max(0.4, zoom * factor));
    if (!anchor) {
      setZoom(next);
      return;
    }
    const nextScale = fitScale * next;
    const worldX = bounds.cx + (anchor.x - size.w / 2 - pan.x) / scale;
    const worldZ = bounds.cz + (anchor.y - size.h / 2 - pan.y) / scale;
    setPan({
      x: anchor.x - size.w / 2 - (worldX - bounds.cx) * nextScale,
      y: anchor.y - size.h / 2 - (worldZ - bounds.cz) * nextScale,
    });
    setZoom(next);
  };

  // Wheel zoom has to be a non-passive native listener to stop the page scrolling
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomBy(event.deltaY < 0 ? 1.12 : 1 / 1.12, {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const startDrag = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    drag.current = { sx: event.clientX, sy: event.clientY, px: pan.x, py: pan.y, moved: 0 };
  };

  const moveDrag = (event) => {
    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.sx;
    const dy = event.clientY - state.sy;
    state.moved = Math.max(state.moved, Math.abs(dx) + Math.abs(dy));
    setPan({ x: state.px + dx, y: state.py + dy });
  };

  const endDrag = () => {
    if (drag.current && drag.current.moved > 5) {
      suppressClick.current = true;
      setTimeout(() => { suppressClick.current = false; }, 0);
    }
    drag.current = null;
  };

  const pick = (key) => (event) => {
    // While placing a marker the tap belongs to the plan, not to the item under it
    if (addingMarker) return;
    event.stopPropagation();
    if (suppressClick.current) return;
    onSelect?.(key === selectedKey ? null : key);
  };

  const hairline = 1 / scale;
  const stroke = (px) => px / scale;
  const fontSize = (px) => px / scale;
  const isSelected = (key) => key === selectedKey;

  const floor = useMemo(() => floorPolygon(scan), [scan]);
  const objects = scan?.objects || [];
  const walls = scan?.walls || [];

  // Only the marker kinds this scan actually has, in a stable legend order
  const markerKeys = useMemo(() => {
    const present = new Set((markers || []).map((marker) => marker.type));
    return MARKER_TYPES.filter((type) => present.has(type.key)).map((type) => type.key);
  }, [markers]);

  // A tap in add mode lands on the floor plane, then snaps onto the nearest wall
  const handlePlanClick = (event) => {
    if (!addingMarker || suppressClick.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left - size.w / 2 - pan.x) / scale + bounds.cx;
    const z = (event.clientY - rect.top - size.h / 2 - pan.y) / scale + bounds.cz;
    onPlaceMarker?.({ x, z });
  };

  const markerPick = (marker) => (event) => {
    event.stopPropagation();
    if (suppressClick.current) return;
    onMarkerTap?.(marker);
  };

  // A recognizable little symbol per marker, drawn at a constant on-screen size
  const renderMarker = (marker) => {
    const point = markerPoint(scan, marker);
    if (!point) return null;
    const active = String(marker.id) === String(activeMarkerId);
    const size = stroke(16);
    return (
      <g key={marker.id} className="cursor-pointer" onClick={markerPick(marker)}>
        {active && (
          <circle cx={point.x} cy={point.z} r={stroke(11)} fill={HIGHLIGHT} fillOpacity={0.3} />
        )}
        <g transform={`translate(${point.x} ${point.z}) scale(${size / 16})`}>
          <MarkerGlyph type={marker.type} marker={marker} />
        </g>
        {/* Invisible, generous tap target around the icon */}
        <circle cx={point.x} cy={point.z} r={stroke(10)} fill="#ffffff" fillOpacity={0} />
      </g>
    );
  };

  const renderLineItem = (kind, item, index) => {
    const key = `${kind}:${item.id}`;
    const seg = itemSegment(item);
    const selected = isSelected(key);
    const color = kind === "doors" ? DOOR : kind === "windows" ? WINDOW : OPENING;
    const gapWidth = stroke(kind === "doors" ? 7 : 6);

    return (
      <g key={key} onClick={pick(key)} className="cursor-pointer">
        {selected && (
          <line
            x1={seg.x1}
            y1={seg.z1}
            x2={seg.x2}
            y2={seg.z2}
            stroke={HIGHLIGHT}
            strokeWidth={stroke(10)}
            strokeOpacity={0.45}
            strokeLinecap="round"
          />
        )}
        {/* Cuts the wall's own line so the opening reads as a gap */}
        <line x1={seg.x1} y1={seg.z1} x2={seg.x2} y2={seg.z2}
          stroke="#eef2f6" strokeWidth={gapWidth} strokeLinecap="butt" />
        <line
          x1={seg.x1}
          y1={seg.z1}
          x2={seg.x2}
          y2={seg.z2}
          stroke={color}
          strokeWidth={stroke(kind === "windows" ? 3.5 : 2.5)}
          strokeDasharray={kind === "openings" ? `${stroke(4)} ${stroke(3)}` : undefined}
          strokeLinecap="round"
        />
        {kind === "doors" && (() => {
          const perp = { x: seg.dir.z, z: -seg.dir.x };
          const width = Number(item.widthMeters) || 0;
          const leaf = { x: seg.x1 + perp.x * width, z: seg.z1 + perp.z * width };
          return (
            <>
              <line x1={seg.x1} y1={seg.z1} x2={leaf.x} y2={leaf.z} stroke={DOOR} strokeWidth={stroke(1.6)} />
              <path
                d={`M ${seg.x2} ${seg.z2} A ${width} ${width} 0 0 1 ${leaf.x} ${leaf.z}`}
                fill="none"
                stroke={DOOR}
                strokeWidth={hairline}
                strokeOpacity={0.7}
              />
            </>
          );
        })()}
        {selected && (
          <circle cx={seg.cx} cy={seg.cz} r={stroke(4)} fill={HIGHLIGHT} />
        )}
      </g>
    );
  };

  const renderObject = (item) => {
    const key = `objects:${item.id}`;
    const corners = objectCorners(item);
    const selected = isSelected(key);
    const color = objectColor(item.category);
    const points = corners.map((p) => `${p.x},${p.z}`).join(" ");
    const center = item.position || { x: 0, z: 0 };

    return (
      <g key={key} onClick={pick(key)} className="cursor-pointer">
        <polygon
          points={points}
          fill={color}
          fillOpacity={selected ? 0.45 : 0.26}
          stroke={selected ? HIGHLIGHT : color}
          strokeWidth={stroke(selected ? 2.5 : 1.5)}
        />
        {scale > 16 && (
          <text
            x={center.x}
            y={center.z}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={fontSize(8)}
            fill="#334155"
            style={{ pointerEvents: "none" }}
          >
            {prettyCategory(item.category)}
          </text>
        )}
      </g>
    );
  };

  return (
    <div className="flex h-full w-full flex-col bg-slate-50">
    <div
      ref={wrapRef}
      className="relative flex-1 min-h-0 w-full overflow-hidden bg-slate-50 touch-none select-none"
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onPointerCancel={endDrag}
    >
      {size.w > 0 && size.h > 0 && (
        <svg
          width={size.w}
          height={size.h}
          onClick={handlePlanClick}
          className={addingMarker ? "block cursor-crosshair" : "block"}
        >
          <g
            transform={`translate(${size.w / 2 + pan.x}, ${size.h / 2 + pan.y}) scale(${scale}) translate(${-bounds.cx}, ${-bounds.cz})`}
          >
            {floor.length >= 3 && (
              <polygon
                points={floor.map((p) => `${p.x},${p.z}`).join(" ")}
                fill="#eef2f6"
                stroke="none"
              />
            )}

            {walls.map((wall, index) => {
              const key = `walls:${wall.id}`;
              const seg = itemSegment(wall);
              const selected = isSelected(key);
              const midX = (seg.x1 + seg.x2) / 2;
              const midZ = (seg.z1 + seg.z2) / 2;
              // Push the label just off the wall face so it never sits on the line
              const offset = 0.22;
              const labelX = midX - seg.dir.z * offset;
              const labelZ = midZ + seg.dir.x * offset;

              return (
                <g key={key} onClick={pick(key)} className="cursor-pointer">
                  {selected && (
                    <line
                      x1={seg.x1} y1={seg.z1} x2={seg.x2} y2={seg.z2}
                      stroke={HIGHLIGHT} strokeWidth={stroke(10)} strokeOpacity={0.4} strokeLinecap="round"
                    />
                  )}
                  <line
                    x1={seg.x1}
                    y1={seg.z1}
                    x2={seg.x2}
                    y2={seg.z2}
                    stroke={selected ? HIGHLIGHT : WALL}
                    strokeWidth={stroke(3.5)}
                    strokeLinecap="round"
                  />
                  <text
                    x={labelX}
                    y={labelZ}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={fontSize(10.5)}
                    fill={selected ? "#b45309" : "#475569"}
                    stroke="#f8fafc"
                    strokeWidth={stroke(3)}
                    paintOrder="stroke"
                    style={{ pointerEvents: "none", fontWeight: 600 }}
                  >
                    {wall.widthFeetInches || formatFeetInches(wall.widthInches)}
                  </text>
                  <circle cx={seg.x1} cy={seg.z1} r={stroke(2)} fill={WALL} />
                  <circle cx={seg.x2} cy={seg.z2} r={stroke(2)} fill={WALL} />
                </g>
              );
            })}

            {showFurniture && objects.map(renderObject)}
            {(scan?.doors || []).map((item, i) => renderLineItem("doors", item, i))}
            {(scan?.windows || []).map((item, i) => renderLineItem("windows", item, i))}
            {(scan?.openings || []).map((item, i) => renderLineItem("openings", item, i))}

            {/* Markers sit on the wall itself, so they draw last and stay visible
                even when the furniture is hidden */}
            {showMarkers && (markers || []).map(renderMarker)}
          </g>
        </svg>
      )}

      <div className="absolute top-2 right-2 flex flex-col gap-1">
        {[
          { icon: ZoomIn, label: "Zoom in", onClick: () => zoomBy(1.25) },
          { icon: ZoomOut, label: "Zoom out", onClick: () => zoomBy(1 / 1.25) },
          {
            icon: Maximize2,
            label: "Fit to screen",
            onClick: () => { setZoom(1); setPan({ x: 0, y: 0 }); },
          },
        ].map(({ icon: Icon, label, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            title={label}
            aria-label={label}
            className="flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-600 shadow-sm hover:bg-slate-100 hover:text-slate-900"
          >
            <Icon className="w-4 h-4" />
          </button>
        ))}
      </div>

        {/* Phones show the legend under the plan, so it can never cover it */}
        <div className="hidden md:block">
          <Legend showFurniture={showFurniture} markerKeys={showMarkers ? markerKeys : []} />
        </div>
      </div>
      <div className="md:hidden">
        <Legend variant="bar" showFurniture={showFurniture} markerKeys={showMarkers ? markerKeys : []} />
      </div>
    </div>
  );
}