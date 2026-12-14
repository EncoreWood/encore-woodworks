// Contract helpers for the Admin > Evaluation question designer.
//
// ReviewQuestion stores exactly four editable fields —
// { question_text, question_type, category, is_active } — as declared in
// base44/entities/ReviewQuestion.jsonc. Nothing else is ever sent, so a save can
// never be stripped by the platform or rejected for an undeclared field, and a
// stored value the designer does not offer is never rewritten.

export const REVIEW_QUESTION_TYPES = ["Rating 1-5", "Rating 1-10", "Yes/No", "Text", "Multiple Choice"];

export const REVIEW_QUESTION_CATEGORIES = [
  "Performance",
  "Communication",
  "Teamwork",
  "Reliability",
  "Growth",
  "Other",
];

export const emptyReviewQuestion = () => ({
  question_text: "",
  question_type: "Rating 1-5",
  category: "Performance",
  is_active: true,
});

/** The editable draft for one stored question. */
export const draftFromQuestion = (question = {}) => ({
  question_text: question.question_text || "",
  question_type: question.question_type || "Rating 1-5",
  category: question.category || "Performance",
  is_active: question.is_active !== false,
});

/** Exactly the four declared fields, with the stored value kept as it was. */
export const reviewQuestionPayload = (draft = {}) => ({
  question_text: String(draft.question_text ?? ""),
  question_type:
    typeof draft.question_type === "string" && draft.question_type ? draft.question_type : "Rating 1-5",
  category: typeof draft.category === "string" && draft.category ? draft.category : "Performance",
  is_active: draft.is_active !== false,
});