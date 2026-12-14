// Contract tests for the Admin > Evaluation question designer (ReviewQuestion).
//
//   node --import ./tests/helpers/register.mjs --test tests/reviewQuestion.test.js
//
// Pure functions plus the entity schema: no network, no records, no live questions.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  REVIEW_QUESTION_CATEGORIES,
  REVIEW_QUESTION_TYPES,
  draftFromQuestion,
  emptyReviewQuestion,
  reviewQuestionPayload,
} from "../src/components/admin/evaluation/reviewQuestionDraft.js";

const schema = JSON.parse(
  readFileSync(new URL("../base44/entities/ReviewQuestion.jsonc", import.meta.url), "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n")
);

const declaredKeys = Object.keys(schema.properties).sort();

test("the designer offers exactly the question types the entity can store", () => {
  assert.deepEqual(REVIEW_QUESTION_TYPES, schema.properties.question_type.enum);
});

test("the designer offers exactly the categories the entity can store", () => {
  assert.deepEqual(REVIEW_QUESTION_CATEGORIES, schema.properties.category.enum);
});

test("a saved question carries only the four declared fields", () => {
  const draft = { ...emptyReviewQuestion(), question_text: "How is your week?" };
  const payload = reviewQuestionPayload(draft);

  assert.deepEqual(Object.keys(payload).sort(), declaredKeys);
  assert.equal("id" in payload, false, "an edit sends the id separately");
  Object.keys(payload).forEach((key) =>
    assert.ok(schema.properties[key], `${key} is not declared by the ReviewQuestion schema`)
  );
});

test("a draft can never smuggle an undeclared field into a save", () => {
  const payload = reviewQuestionPayload({
    ...emptyReviewQuestion(),
    id: "q-1",
    question_text: "Anything",
    options: ["A", "B"],
    order: 3,
    required: true,
  });

  assert.deepEqual(Object.keys(payload).sort(), declaredKeys);
});

test("editing keeps every stored value, including a type the designer does not offer", () => {
  const stored = {
    id: "q-9",
    question_text: "Rate the spray booth",
    question_type: "Slider",
    category: "Growth",
    is_active: false,
  };

  const payload = reviewQuestionPayload({ id: stored.id, ...draftFromQuestion(stored) });
  assert.deepEqual(payload, {
    question_text: "Rate the spray booth",
    question_type: "Slider",
    category: "Growth",
    is_active: false,
  });
});

test("an inactive question stays inactive unless it is turned back on", () => {
  assert.equal(reviewQuestionPayload(draftFromQuestion({ question_text: "x", is_active: false })).is_active, false);
  assert.equal(reviewQuestionPayload(emptyReviewQuestion()).is_active, true);
  assert.equal(reviewQuestionPayload({ question_text: "x" }).is_active, true, "missing means active");
});

test("a new question starts on the entity's defaults", () => {
  assert.deepEqual(emptyReviewQuestion(), {
    question_text: "",
    question_type: "Rating 1-5",
    category: "Performance",
    is_active: true,
  });
  assert.equal(schema.properties.question_type.default, "Rating 1-5");
  assert.equal(schema.properties.category.default, "Performance");
});