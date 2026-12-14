import React from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ChoiceGrid from "./ChoiceGrid";
import { readGrid } from "./formDraft";

/**
 * One generic form question rendered by its stored type. A stored type this app
 * no longer lists still gets an answer box, and its field is never rewritten.
 */
export default function FormFieldAnswer({ field, value, onChange, disabled = false }) {
  const grid = readGrid(field);
  if (grid) {
    const picked = value && typeof value === "object" ? value : {};
    return (
      <ChoiceGrid
        rows={grid.rows}
        columns={grid.columns}
        value={picked}
        onChange={(rowKey, column) => onChange({ ...picked, [rowKey]: column })}
        disabled={disabled}
        namePrefix={field.id || field.label || "grid"}
        label={field.label}
      />
    );
  }

  if (field.type === "textarea") {
    return (
      <Textarea
        rows={4}
        value={value || ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Your answer"
        aria-label={field.label}
      />
    );
  }

  if (field.type === "select") {
    return (
      <Select value={value || ""} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger aria-label={field.label}>
          <SelectValue placeholder="Choose an option" />
        </SelectTrigger>
        <SelectContent>
          {(field.options || []).map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.type === "checkbox") {
    const id = `checkbox-${field.id || field.label}`;
    return (
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          checked={value === true}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(checked === true)}
        />
        <Label htmlFor={id} className="cursor-pointer font-normal">
          Yes
        </Label>
      </div>
    );
  }

  const inputType =
    field.type === "number" ? "number" : field.type === "email" ? "email" : field.type === "date" ? "date" : "text";

  return (
    <Input
      type={inputType}
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Your answer"
      aria-label={field.label}
    />
  );
}