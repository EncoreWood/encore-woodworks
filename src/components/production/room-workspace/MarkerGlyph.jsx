import { markerColor } from "@/lib/roomScanMarkers";

/**
 * Small, recognizable top-down symbol for a wall marker, drawn in a fixed
 * 16 × 16 box centred on 0,0 so the same shape serves both the floor plan
 * (scaled to a constant on-screen size) and the legend.
 */
export default function MarkerGlyph({ type, marker }) {
  const color = markerColor(type);

  if (type === "outlet") {
    return (
      <>
        <rect x={-4} y={-5.6} width={8} height={11.2} rx={1.2} fill="#ffffff" stroke={color} strokeWidth={1.3} />
        <rect x={-2.2} y={-3.4} width={1.5} height={3.2} rx={0.6} fill={color} />
        <rect x={0.7} y={-3.4} width={1.5} height={3.2} rx={0.6} fill={color} />
        <circle cx={0} cy={1.1} r={1} fill={color} />
      </>
    );
  }

  if (type === "switch") {
    return (
      <>
        <rect x={-4} y={-5.6} width={8} height={11.2} rx={1.2} fill="#ffffff" stroke={color} strokeWidth={1.3} />
        <rect x={-2.3} y={-4} width={4.6} height={8} rx={0.8} fill="none" stroke={color} strokeWidth={1.1} />
        <rect x={-1.4} y={-3.2} width={2.8} height={6.4} rx={0.6} fill={color} />
      </>
    );
  }

  if (type === "water") {
    const single = marker?.valves === "single";
    const positions = single ? [0] : [-3.4, 3.4];
    return (
      <>
        {positions.map((x) => (
          <g key={x}>
            <line x1={x} y1={-2.8} x2={x} y2={0.4} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
            <circle cx={x} cy={1.3} r={2} fill="#ffffff" stroke={color} strokeWidth={1.3} />
            <circle cx={x} cy={1.3} r={0.85} fill={color} />
          </g>
        ))}
      </>
    );
  }

  if (type === "drain") {
    return (
      <>
        <circle cx={0} cy={0} r={4.4} fill="#ffffff" stroke={color} strokeWidth={1.7} />
        <circle cx={0} cy={0} r={2.3} fill="none" stroke={color} strokeWidth={1.2} strokeOpacity={0.65} />
      </>
    );
  }

  if (type === "gas") {
    return (
      <>
        <line x1={-4} y1={-3} x2={4} y2={3} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
        <circle cx={0} cy={0} r={2.7} fill="#ffffff" stroke={color} strokeWidth={1.4} />
        <circle cx={0} cy={0} r={1.1} fill={color} />
      </>
    );
  }

  if (type === "light") {
    return (
      <>
        <circle cx={0} cy={0} r={4.4} fill="#ffffff" stroke={color} strokeWidth={1.5} />
        <circle cx={0} cy={0} r={1.9} fill={color} />
      </>
    );
  }

  return (
    <rect x={-3.2} y={-3.2} width={6.4} height={6.4} rx={1.3} fill="#ffffff" stroke={color} strokeWidth={1.5} />
  );
}