import React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";

/**
 * Compact grid editor: statements down the side, one shared set of choices
 * across the top — the way Google Forms edits a multiple-choice grid.
 *
 * `rows` are objects ({ key, label }) so a stored row key is never lost;
 * `columns` are plain strings. Both are handed back through onChange.
 */
export default function GridEditor({
  rows = [],
  columns = [],
  onChange,
  summary,
  rowPlaceholder = "Row",
  columnPlaceholder = "Choice",
  rowAriaLabel = (index) => `Row ${index + 1}`,
  columnAriaLabel = (index) => `Choice ${index + 1}`,
  maxRows = 30,
  maxColumns = 8,
}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeColumns = Array.isArray(columns) ? columns : [];

  const setRow = (index, label) =>
    onChange({ rows: safeRows.map((row, i) => (i === index ? { ...row, label } : row)), columns: safeColumns });
  const addRow = () => onChange({ rows: [...safeRows, { key: "", label: "" }], columns: safeColumns });
  const removeRow = (index) =>
    onChange({ rows: safeRows.filter((_, i) => i !== index), columns: safeColumns });

  const setColumn = (index, value) =>
    onChange({ rows: safeRows, columns: safeColumns.map((column, i) => (i === index ? value : column)) });
  const addColumn = () => onChange({ rows: safeRows, columns: [...safeColumns, ""] });
  const removeColumn = (index) =>
    onChange({ rows: safeRows, columns: safeColumns.filter((_, i) => i !== index) });

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">{summary}</p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 text-xs text-amber-700"
          onClick={addColumn}
          disabled={safeColumns.length >= maxColumns}
        >
          <Plus className="w-3 h-3 mr-1" /> Add choice
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[380px] border-collapse">
          <thead>
            <tr>
              <th className="w-[38%] px-0.5 pb-1 text-left">
                <span className="sr-only">Statement</span>
              </th>
              {safeColumns.map((column, index) => (
                <th key={index} className="px-0.5 pb-1 align-bottom">
                  <div className="flex items-center gap-1">
                    <Input
                      value={column || ""}
                      maxLength={80}
                      aria-label={columnAriaLabel(index)}
                      placeholder={columnPlaceholder}
                      onChange={(event) => setColumn(index, event.target.value)}
                      className="h-8 min-w-[84px] bg-white text-xs"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 flex-shrink-0 text-slate-500"
                      aria-label={`Remove ${columnAriaLabel(index).toLowerCase()}`}
                      onClick={() => removeColumn(index)}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {safeRows.map((row, index) => (
              <tr key={index}>
                <th scope="row" className="px-0.5 py-0.5 text-left align-middle">
                  <div className="flex items-center gap-1">
                    <Input
                      value={row?.label || ""}
                      maxLength={300}
                      aria-label={rowAriaLabel(index)}
                      placeholder={rowPlaceholder}
                      onChange={(event) => setRow(index, event.target.value)}
                      className="h-8 bg-white text-xs"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 flex-shrink-0 text-slate-500"
                      aria-label={`Remove ${rowAriaLabel(index).toLowerCase()}`}
                      onClick={() => removeRow(index)}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </th>
                {safeColumns.map((_, columnIndex) => (
                  <td key={columnIndex} className="px-0.5 py-0.5 text-center align-middle">
                    <span aria-hidden="true" className="text-slate-300">
                      ◯
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 text-xs text-amber-700"
        onClick={addRow}
        disabled={safeRows.length >= maxRows}
      >
        <Plus className="w-3 h-3 mr-1" /> Add row
      </Button>
    </div>
  );
}