import { cn } from "@/lib/utils";

/**
 * Scaled diagram of one sheet, drawn straight from the plan in inches.
 * Parts are numbered; the adjacent list carries the exact fractions and IDs.
 */
export default function SheetDiagram({ plan, sheet, className }) {
  const { sheetWidth: W, sheetLength: L, trim, kerf, usableWidth, usableLength, grain } = plan.settings;
  const id = `sheet-${sheet.index}`;

  return (
    <svg
      viewBox={`-7 0 ${W + 7} ${L}`}
      preserveAspectRatio="xMidYMid meet"
      className={cn("h-auto max-h-[520px] w-full", className)}
      role="img"
      aria-label={`Sheet ${sheet.index} layout with ${sheet.placements.length} parts`}
    >
      <defs>
        <marker id={`${id}-grain`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569" />
        </marker>
        <pattern id={`${id}-trim`} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="3" fill="#e2e8f0" />
          <line x1="0" y1="0" x2="0" y2="3" stroke="#cbd5e1" strokeWidth="1" />
        </pattern>
      </defs>

      {/* stock + trim band */}
      <rect x={0} y={0} width={W} height={L} fill={`url(#${id}-trim)`} stroke="#94a3b8" strokeWidth={0.18} />
      <rect
        x={trim}
        y={trim}
        width={usableWidth}
        height={usableLength}
        fill="#ffffff"
        stroke="#94a3b8"
        strokeWidth={0.12}
        strokeDasharray="1 0.8"
      />

      {/* leftover offcuts */}
      {sheet.offcuts.map((offcut, index) => (
        <g key={`offcut-${index}`}>
          <rect x={offcut.x} y={offcut.y} width={offcut.w} height={offcut.h} fill="#e2e8f0" stroke="#cbd5e1" strokeWidth={0.08} />
          {offcut.w > 12 && offcut.h > 7 && (
            <text
              x={offcut.x + offcut.w / 2}
              y={offcut.y + offcut.h / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={2}
              fontWeight="600"
              fill="#64748b"
            >
              OFFCUT
            </text>
          )}
        </g>
      ))}

      {/* parts, with the kerf strips they consume */}
      {sheet.placements.map((part) => {
        const showDims = part.w > 9 && part.h > 6;
        return (
          <g key={`part-${part.number}`}>
            {part.kerfRight && (
              <rect x={part.x + part.w} y={part.y} width={kerf} height={part.h} fill="#f59e0b" opacity={0.55} />
            )}
            {part.kerfBottom && (
              <rect
                x={part.x}
                y={part.y + part.h}
                width={part.w + (part.kerfRight ? kerf : 0)}
                height={kerf}
                fill="#f59e0b"
                opacity={0.55}
              />
            )}
            <rect x={part.x} y={part.y} width={part.w} height={part.h} fill="#fffbeb" stroke="#b45309" strokeWidth={0.18} />
            <text
              x={part.x + part.w / 2}
              y={part.y + (showDims ? part.h / 2 - 1.6 : part.h / 2)}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={2.6}
              fontWeight="700"
              fill="#7c2d12"
            >
              {part.number}
            </text>
            {showDims && (
              <text
                x={part.x + part.w / 2}
                y={part.y + part.h / 2 + 2.2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={1.9}
                fill="#92400e"
              >
                {part.widthLabel} × {part.lengthLabel}
                {part.rotated ? " ↻" : ""}
              </text>
            )}
          </g>
        );
      })}

      {/* grain direction */}
      <line
        x1={-4}
        y1={2}
        x2={-4}
        y2={L - 2}
        stroke="#475569"
        strokeWidth={0.35}
        markerEnd={`url(#${id}-grain)`}
      />
      <text
        x={-5.6}
        y={L / 2}
        fontSize={2.2}
        fill="#475569"
        textAnchor="middle"
        transform={`rotate(-90 -5.6 ${L / 2})`}
      >
        {grain === "none" ? "no grain" : "grain"}
      </text>
    </svg>
  );
}