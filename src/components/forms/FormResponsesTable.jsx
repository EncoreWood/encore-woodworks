import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "date-fns";
import { formatAnswer } from "./formDraft";

/** Read-only responses table for one form. Grid answers read row by row. */
export default function FormResponsesTable({ form, responses = [], onBack }) {
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{form.name} - Responses</h2>
          <p className="text-slate-600">
            {responses.length} response{responses.length !== 1 ? "s" : ""}
          </p>
        </div>
        {onBack ? (
          <Button variant="outline" onClick={onBack}>
            Back to Forms
          </Button>
        ) : null}
      </div>

      {responses.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-slate-500">No responses yet</p>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <Card>
            <CardContent className="p-0">
              <table className="w-full">
                <thead className="border-b bg-slate-50">
                  <tr>
                    <th className="p-4 text-left font-semibold text-slate-900">Submitted By</th>
                    <th className="p-4 text-left font-semibold text-slate-900">Date</th>
                    {(form.fields || []).map((field) => (
                      <th key={field.id} className="p-4 text-left font-semibold text-slate-900">
                        {field.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {responses.map((response) => (
                    <tr key={response.id} className="border-b hover:bg-slate-50">
                      <td className="p-4 text-slate-900">{response.submitted_by}</td>
                      <td className="p-4 text-sm text-slate-600">
                        {format(new Date(response.created_date), "MMM d, yyyy HH:mm")}
                      </td>
                      {(form.fields || []).map((field) => (
                        <td key={field.id} className="max-w-[280px] p-4 align-top text-slate-700">
                          {formatAnswer(field, response.responses?.[field.id])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}