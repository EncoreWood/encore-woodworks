import React from "react";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { CheckCircle2, Clock, AlertTriangle, Send } from "lucide-react";

const STYLES = {
  sent: { label: "Sent", className: "bg-blue-100 text-blue-700", Icon: Send },
  pending: { label: "Sending", className: "bg-slate-100 text-slate-600", Icon: Clock },
  submitted: { label: "Submitted", className: "bg-green-100 text-green-700", Icon: CheckCircle2 },
  delivery_failed: { label: "Delivery failed", className: "bg-red-100 text-red-700", Icon: AlertTriangle },
};

export default function EvaluationStatusBadge({ status }) {
  const style = STYLES[status] || STYLES.pending;
  const Icon = style.Icon;
  return (
    <Badge className={`border-0 gap-1 ${style.className}`}>
      <Icon className="w-3 h-3" />
      {style.label}
    </Badge>
  );
}

export function formatMoment(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return format(date, "MMM d, yyyy h:mm a");
}