import React from "react";

// Rows arrive either as { key, label } (Employee Evaluation) or as plain
// strings (generic Forms, keyed by their own label).
const normalizeRows = (rows) =>
  (Array.isArray(rows) ? rows : []).map((row, index) =>
    typeof row === "string"
      ? { key: row, label: row }
      : { key: String(row?.key ?? index), label: String(row?.label ?? "") }
  );

const normalizeColumns = (columns) =>
  (Array.isArray(columns) ? columns : []).filter((column) => String(column || "").trim());

/**
 * Google-Forms-style multiple-choice grid: one shared header row of answer
 * choices, then one row per statement with a single small radio each, one
 * selection per row. The table scrolls inside its own container on narrow
 * screens (row labels stay pinned), so the page itself never overflows.
 */
export default function ChoiceGrid({
  rows,
  columns,
  value,
  onChange,
  disabled = false,
  namePrefix = "grid",
  label,
}) {
  const safeRows = normalizeRows(rows);
  const safeColumns = normalizeColumns(columns);
  const picked = value && typeof value === "object" ? value : {};

  if (!safeRows.length || !safeColumns.length) return null;

  return (
    <div
      className="overflow-x-auto rounded-xl border border-slate-200"
      role="group"
      aria-label={label || "Multiple choice grid"}
    >
      <table className="w-full min-w-[520px] border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100">
            <th
              scope="col"
              className="sticky left-0 z-10 w-[34%] border-b border-slate-200 bg-slate-100 px-3 py-2 text-left font-medium text-slate-500"
            >
              <span className="sr-only">Statement</span>
            </th>
            {safeColumns.map((column) => (
              <th
                key={column}
                scope="col"
                className="min-w-[96px] border-b border-l border-slate-200 px-1.5 py-2 text-center align-bottom font-semibold leading-tight text-slate-600"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {safeRows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className={`${rowIndex % 2 ? "bg-slate-50" : "bg-white"} border-t border-slate-200 first:border-t-0`}
            >
              <th
                scope="row"
                className="sticky left-0 z-10 bg-inherit px-3 py-1.5 text-left align-middle font-medium text-slate-700"
              >
                {row.label}
              </th>
              {safeColumns.map((column) => (
                <td key={column} className="border-l border-slate-100 p-0 text-center align-middle">
                  <label
                    className={`flex min-h-[44px] min-w-[44px] items-center justify-center ${
                      disabled ? "cursor-default" : "cursor-pointer"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${namePrefix}-${row.key}`}
                      value={column}
                      checked={picked[row.key] === column}
                      disabled={disabled}
                      onChange={() => onChange?.(row.key, column)}
                      aria-label={`${row.label}: ${column}`}
                      className="h-4 w-4 accent-amber-600"
                    />
                  </label>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}