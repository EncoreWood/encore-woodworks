import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Plus } from "lucide-react";
import ReviewQuestionCard from "./ReviewQuestionCard";
import { draftFromQuestion, emptyReviewQuestion, reviewQuestionPayload } from "./reviewQuestionDraft";

/**
 * Admin > Evaluation > Questions. The designer for the questions a review asks,
 * grouped by category exactly as they are stored. Creating and editing use the
 * same card, and every save sends only the four fields ReviewQuestion declares.
 */
export default function FormsSubTab() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [draft, setDraft] = useState(null);

  const { data: questions = [] } = useQuery({
    queryKey: ["reviewQuestions"],
    queryFn: () => base44.entities.ReviewQuestion.list(),
  });

  const close = () => setDraft(null);

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.ReviewQuestion.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviewQuestions"] });
      close();
    },
    onError: () =>
      toast({
        title: "Could not save the question",
        description: "Nothing was changed. Try again.",
        variant: "destructive",
      }),
  });

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.ReviewQuestion.update(data.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviewQuestions"] });
      close();
    },
    onError: () =>
      toast({
        title: "Could not save the question",
        description: "Nothing was changed. Try again.",
        variant: "destructive",
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ReviewQuestion.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reviewQuestions"] }),
    onError: () =>
      toast({ title: "Could not delete the question", description: "Try again.", variant: "destructive" }),
  });

  const handleSave = () => {
    if (!draft || !String(draft.question_text || "").trim()) return;
    const payload = reviewQuestionPayload(draft);
    if (draft.id) updateMutation.mutate({ id: draft.id, ...payload });
    else createMutation.mutate(payload);
  };

  const handleDelete = (question) => {
    if (confirm("Delete this question?")) deleteMutation.mutate(question.id);
  };

  // Grouped by category, in the order the questions come back.
  const grouped = {};
  questions.forEach((question) => {
    if (!grouped[question.category]) grouped[question.category] = [];
    grouped[question.category].push(question);
  });

  return (
    <div className="space-y-6">
      {Object.entries(grouped).map(([category, groupQuestions]) => (
        <Card key={category}>
          <CardHeader>
            <CardTitle className="text-lg">{category}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {groupQuestions.map((question) => {
              const isEditing = draft?.id === question.id;
              return (
                <ReviewQuestionCard
                  key={question.id}
                  cardId={question.id}
                  question={question}
                  draft={isEditing ? draft : undefined}
                  editing={isEditing}
                  onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
                  onStartEdit={() => setDraft({ id: question.id, ...draftFromQuestion(question) })}
                  onCancel={close}
                  onSave={handleSave}
                  onDelete={() => handleDelete(question)}
                  saving={updateMutation.isPending}
                />
              );
            })}
          </CardContent>
        </Card>
      ))}

      {draft ? (
        draft.id ? null : (
          <ReviewQuestionCard
            cardId="new"
            draft={draft}
            editing
            onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
            onCancel={close}
            onSave={handleSave}
            saving={createMutation.isPending}
          />
        )
      ) : (
        <Button
          variant="outline"
          className="w-full gap-1"
          onClick={() => setDraft(emptyReviewQuestion())}
        >
          <Plus className="w-4 h-4" /> Add question
        </Button>
      )}
    </div>
  );
}