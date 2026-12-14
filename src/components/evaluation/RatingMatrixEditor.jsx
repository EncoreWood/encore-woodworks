import React from "react";
import GridEditor from "@/components/forms/GridEditor";

const MAX_ROWS = 30;
const MAX_CHOICES = 8;

/** Rating rows and the answer choices every row offers, edited as a grid. */
export default function RatingMatrixEditor({ field, onChange }) {
  const rows = Array.isArray(field.rows) ? field.rows : [];
  const choices = Array.isArray(field.choices) ? field.choices : [];

  return (
    <GridEditor
      rows={rows}
      columns={choices}
      summary={`Rating rows (${rows.length}) · Answer choices (${choices.length})`}
      rowPlaceholder="e.g. Teamwork"
      columnPlaceholder="e.g. Meets"
      rowAriaLabel={(index) => `Rating row ${index + 1}`}
      columnAriaLabel={(index) => `Answer choice ${index + 1}`}
      maxRows={MAX_ROWS}
      maxColumns={MAX_CHOICES}
      onChange={({ rows: nextRows, columns: nextChoices }) =>
        onChange({ rows: nextRows, choices: nextChoices })
      }
    />
  );
}