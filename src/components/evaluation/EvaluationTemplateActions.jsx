import React from "react";
import { Button } from "@/components/ui/button";
import { Edit2, Eye } from "lucide-react";

/**
 * Admin-only template actions. Rendered on the Employee Evaluation card on the
 * Forms page and in the Evaluation Desk; renders nothing for anyone else.
 */
export default function EvaluationTemplateActions({ canManage, onPreview, onEdit }) {
  if (!canManage) return null;

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onPreview}
        className="flex-1 sm:flex-none"
      >
        <Eye className="w-3 h-3 mr-1" />
        Preview template
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onEdit}
        className="flex-1 sm:flex-none border-amber-300 text-amber-700 hover:bg-amber-50"
      >
        <Edit2 className="w-3 h-3 mr-1" />
        Edit template
      </Button>
    </div>
  );
}