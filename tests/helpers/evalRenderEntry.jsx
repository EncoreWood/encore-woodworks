// Renders the evaluation surfaces with the stubbed client and prints the markup,
// so a blank screen or a missing field is caught without touching live records.
import "./evalRenderDom";
import React from "react";
import { createRequire } from "node:module";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EvaluationManager from "@/components/evaluation/EvaluationManager";
import EmployeeEvaluationsSection from "@/components/evaluation/EmployeeEvaluationsSection";
import EvaluationField from "@/components/evaluation/EvaluationField";
import SendEvaluationDialog from "@/components/evaluation/SendEvaluationDialog";
import EmployeeEvaluation from "@/pages/EmployeeEvaluation";
import Forms from "@/pages/Forms";
import EvaluationTemplatePreview from "@/components/evaluation/EvaluationTemplatePreview";
import EvaluationTemplateEditor from "@/components/evaluation/EvaluationTemplateEditor";
import EvaluationTemplateActions from "@/components/evaluation/EvaluationTemplateActions";
import { calls, stubActiveEmployee, stubForms, stubTemplate } from "./evalRenderStub";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server");

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } },
});
client.setQueryData(["forms"], stubForms);
client.setQueryData(["employees"], [stubActiveEmployee]);
client.setQueryData(["evaluationRecent"], { assignments: [], responses: [] });
client.setQueryData(["evaluationTemplate"], stubTemplate);
client.setQueryData(["employeeEvaluations", stubActiveEmployee.id], { assignments: [], responses: [] });

const wrap = (node) => <QueryClientProvider client={client}>{node}</QueryClientProvider>;

const out = {
  formsPage: renderToStaticMarkup(wrap(<Forms />)),
  manager: renderToStaticMarkup(wrap(<EvaluationManager canManage onBack={() => {}} />)),
  preview: renderToStaticMarkup(wrap(<EvaluationTemplatePreview onClose={() => {}} />)),
  editor: renderToStaticMarkup(wrap(<EvaluationTemplateEditor onClose={() => {}} />)),
  actionsAdmin: renderToStaticMarkup(
    <EvaluationTemplateActions canManage onPreview={() => {}} onEdit={() => {}} />
  ),
  actionsUser: renderToStaticMarkup(
    <EvaluationTemplateActions canManage={false} onPreview={() => {}} onEdit={() => {}} />
  ),
  section: renderToStaticMarkup(wrap(<EmployeeEvaluationsSection employee={stubActiveEmployee} />)),
  page: renderToStaticMarkup(<EmployeeEvaluation />),
  dialog: renderToStaticMarkup(
    <SendEvaluationDialog open onOpenChange={() => {}} employee={stubActiveEmployee} />
  ),
  fields: stubTemplate.fields.map((field) =>
    renderToStaticMarkup(
      <EvaluationField field={field} cycleLabel="2026" value={undefined} onChange={() => {}} />
    )
  ),
  fieldKeys: stubTemplate.fields.map((field) => field.key),
  rowLabels: (stubTemplate.fields.find((field) => field.type === "rating_matrix")?.rows || []).map(
    (row) => row.label
  ),
  invokes: calls.map((call) => call.action),
};

export default out;