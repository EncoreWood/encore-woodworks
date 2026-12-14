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
import EvaluationAnswersView from "@/components/evaluation/EvaluationAnswersView";
import ChoiceGrid from "@/components/forms/ChoiceGrid";
import FormsSubTab from "@/components/admin/evaluation/FormsSubTab";
import ReviewQuestionCard from "@/components/admin/evaluation/ReviewQuestionCard";
import {
  draftFromQuestion,
  emptyReviewQuestion,
} from "@/components/admin/evaluation/reviewQuestionDraft";
import FormBuilder from "@/components/forms/FormBuilder";
import FormFillView from "@/components/forms/FormFillView";
import {
  calls,
  entityWrites,
  stubActiveEmployee,
  stubForms,
  stubGenericForm,
  stubOldResponse,
  stubReviewQuestions,
  stubTemplate,
} from "./evalRenderStub";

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
client.setQueryData(["reviewQuestions"], stubReviewQuestions);

const wrap = (node) => <QueryClientProvider client={client}>{node}</QueryClientProvider>;

const ratingField = stubTemplate.fields.find((field) => field.type === "rating_matrix");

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
  rowLabels: (ratingField?.rows || []).map((row) => row.label),
  // The real grid, answered on one row, so selection and grouping can be read.
  gridMarkup: renderToStaticMarkup(
    <ChoiceGrid
      rows={ratingField.rows}
      columns={ratingField.choices}
      value={{ job_knowledge: "Meets Expectations" }}
      onChange={() => {}}
      namePrefix="self_ratings"
      label="Rate your self in following areas"
    />
  ),
  // Generic form surfaces: legacy dropdown, multiple-choice grid, unknown type.
  genericBuilder: renderToStaticMarkup(
    <FormBuilder initialForm={stubGenericForm} onSave={async () => {}} onCancel={() => {}} />
  ),
  genericFill: renderToStaticMarkup(
    <FormFillView
      title={stubGenericForm.name}
      description={stubGenericForm.description}
      fields={stubGenericForm.fields}
      values={{}}
      onChange={() => {}}
      onSubmit={() => {}}
      onCancel={() => {}}
      submitLabel="Submit form"
    />
  ),
  genericPreview: renderToStaticMarkup(
    <FormFillView
      title={stubGenericForm.name}
      fields={stubGenericForm.fields}
      values={{}}
      disabled
      note="Preview only"
    />
  ),
  oldAnswers: renderToStaticMarkup(<EvaluationAnswersView response={stubOldResponse} />),
  // Admin > Evaluation question designer: the list, the edit card and a new card.
  reviewDesigner: renderToStaticMarkup(wrap(<FormsSubTab />)),
  reviewCardEdit: renderToStaticMarkup(
    <ReviewQuestionCard
      cardId={stubReviewQuestions[0].id}
      question={stubReviewQuestions[0]}
      draft={draftFromQuestion(stubReviewQuestions[0])}
      editing
    />
  ),
  reviewCardMulti: renderToStaticMarkup(
    <ReviewQuestionCard
      cardId="new-multi"
      draft={{ ...emptyReviewQuestion(), question_type: "Multiple Choice" }}
      editing
    />
  ),
  reviewCardNew: renderToStaticMarkup(
    <ReviewQuestionCard cardId="new" draft={emptyReviewQuestion()} editing />
  ),
  reviewCardInactive: renderToStaticMarkup(
    <ReviewQuestionCard cardId={stubReviewQuestions[2].id} question={stubReviewQuestions[2]} />
  ),
  entityWrites: entityWrites.length,
  invokes: calls.map((call) => call.action),
};

export default out;