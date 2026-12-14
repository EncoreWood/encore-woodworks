import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, FileText, BarChart3, Edit2 } from "lucide-react";
import FormBuilder from "@/components/forms/FormBuilder";
import FormFillView from "@/components/forms/FormFillView";
import FormResponsesTable from "@/components/forms/FormResponsesTable";
import { isAnswered } from "@/components/forms/formDraft";
import EvaluationManager from "@/components/evaluation/EvaluationManager";
import EvaluationTemplatePreview from "@/components/evaluation/EvaluationTemplatePreview";
import EvaluationTemplateEditor from "@/components/evaluation/EvaluationTemplateEditor";
import EvaluationTemplateActions from "@/components/evaluation/EvaluationTemplateActions";

// The Employee Evaluation template runs through its own workflow — assignments,
// identity-validated links and confidential answers — instead of generic fields.
const isEvaluationForm = (form) => (form?.name || "").trim().toLowerCase() === "employee evaluation";

export default function Forms() {
  const [selectedForm, setSelectedForm] = useState(null);
  const [viewMode, setViewMode] = useState("list"); // list, builder, fill, responses
  const [fillError, setFillError] = useState("");
  const [showNewFormDialog, setShowNewFormDialog] = useState(false);
  const [newFormName, setNewFormName] = useState("");
  const [newFormDescription, setNewFormDescription] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [formData, setFormData] = useState({});
  const [currentUser, setCurrentUser] = useState(null);

  const queryClient = useQueryClient();

  React.useEffect(() => {
    const fetchUser = async () => {
      const user = await base44.auth.me();
      setCurrentUser(user);
    };
    fetchUser();
  }, []);

  const { data: forms = [] } = useQuery({
    queryKey: ["forms"],
    queryFn: () => base44.entities.Form.list("-created_date")
  });

  const { data: responses = [] } = useQuery({
    queryKey: ["formResponses", selectedForm?.id],
    queryFn: () => {
      if (!selectedForm) return [];
      return base44.entities.FormResponse.filter({ form_id: selectedForm.id }, "-created_date");
    },
    enabled: !!selectedForm
  });

  const createFormMutation = useMutation({
    mutationFn: (data) => base44.entities.Form.create(data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["forms"] });
      setShowNewFormDialog(false);
      setNewFormName("");
      setNewFormDescription("");
      setSelectedTemplate("");
      // A new form opens straight in the builder, the way Google Forms does.
      if (created?.id) {
        setSelectedForm(created);
        setViewMode("builder");
      }
    }
  });

  const updateFormMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Form.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["forms"] });
      setViewMode("list");
    }
  });

  const deleteFormMutation = useMutation({
    mutationFn: (id) => base44.entities.Form.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["forms"] });
      setSelectedForm(null);
      setViewMode("list");
    }
  });

  const submitResponseMutation = useMutation({
    mutationFn: (data) => base44.entities.FormResponse.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["formResponses"] });
      setFormData({});
      setViewMode("list");
      alert("Form submitted successfully!");
    }
  });

  const handleCreateForm = () => {
    if (!newFormName.trim()) return;
    
    let fields = [];
    if (selectedTemplate) {
      const template = forms.find(f => f.id === selectedTemplate);
      if (template) {
        fields = template.fields || [];
      }
    }
    
    createFormMutation.mutate({
      name: newFormName,
      description: newFormDescription,
      fields: fields,
      active: true
    });
  };

  const handleEditForm = (form) => {
    setSelectedForm(form);
    setViewMode("builder");
  };

  const handleFillForm = (form) => {
    setSelectedForm(form);
    setFormData({});
    setFillError("");
    setViewMode("fill");
  };

  const handleSubmitForm = () => {
    const form = selectedForm;
    const missingFields = (form.fields || []).filter(
      (field) => field.required && !isAnswered(field, formData[field.id])
    );

    if (missingFields.length > 0) {
      setFillError(
        `Please answer: ${missingFields.map((field) => field.label || "an untitled question").join(", ")}`
      );
      return;
    }
    setFillError("");

    submitResponseMutation.mutate({
      form_id: form.id,
      form_name: form.name,
      responses: formData,
      submitted_by: currentUser?.full_name || currentUser?.email || "Unknown"
    });
  };

  const handleViewResponses = (form) => {
    setSelectedForm(form);
    setViewMode("responses");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-gray-50 to-slate-200 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">Forms</h1>
          <p className="text-slate-600">Create and manage forms</p>
        </div>

        {viewMode === "list" && (
          <>
            <div className="flex justify-end mb-6">
              <Button onClick={() => setShowNewFormDialog(true)} className="bg-amber-600 hover:bg-amber-700">
                <Plus className="w-4 h-4 mr-2" />
                New Form
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {forms.map((form) => (
                <Card key={form.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span className="truncate">{form.name}</span>
                      {!form.active && (
                        <span className="text-xs bg-slate-200 text-slate-600 px-2 py-1 rounded">Inactive</span>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {form.description && (
                      <p className="text-sm text-slate-600">{form.description}</p>
                    )}
                    <p className="text-xs text-slate-500">
                      {isEvaluationForm(form)
                        ? "Managed template · confidential assignments"
                        : `${form.fields?.length || 0} field${form.fields?.length !== 1 ? "s" : ""}`}
                    </p>
                    {isEvaluationForm(form) ? (
                      <div className="space-y-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedForm(form);
                            setViewMode("evaluations");
                          }}
                          className="w-full border-amber-300 text-amber-700 hover:bg-amber-50"
                        >
                          <FileText className="w-3 h-3 mr-1" />
                          Open evaluations
                        </Button>
                        <EvaluationTemplateActions
                          canManage={currentUser?.role === "admin"}
                          onPreview={() => {
                            setSelectedForm(form);
                            setViewMode("template_preview");
                          }}
                          onEdit={() => {
                            setSelectedForm(form);
                            setViewMode("template_edit");
                          }}
                        />
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleEditForm(form)}
                          className="flex-1"
                        >
                          <Edit2 className="w-3 h-3 mr-1" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleFillForm(form)}
                          className="flex-1"
                        >
                          <FileText className="w-3 h-3 mr-1" />
                          Fill
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleViewResponses(form)}
                          className="flex-1"
                        >
                          <BarChart3 className="w-3 h-3 mr-1" />
                          Responses
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}

        {viewMode === "evaluations" && (
          <EvaluationManager
            canManage={currentUser?.role === "admin"}
            onBack={() => {
              setSelectedForm(null);
              setViewMode("list");
            }}
          />
        )}

        {viewMode === "template_preview" && (
          <EvaluationTemplatePreview
            onClose={() => {
              setSelectedForm(null);
              setViewMode("list");
            }}
          />
        )}

        {viewMode === "template_edit" && (
          <EvaluationTemplateEditor
            onClose={() => {
              setSelectedForm(null);
              setViewMode("list");
            }}
          />
        )}

        {viewMode === "builder" && selectedForm && (
          <FormBuilder
            initialForm={selectedForm}
            onSave={(draft) =>
              updateFormMutation.mutateAsync({
                id: selectedForm.id,
                data: { ...selectedForm, ...draft }
              })
            }
            onCancel={() => setViewMode("list")}
            onDelete={() => {
              if (confirm("Delete this form?")) {
                deleteFormMutation.mutate(selectedForm.id);
              }
            }}
          />
        )}

        {viewMode === "fill" && selectedForm && (
          <FormFillView
            title={selectedForm.name}
            description={selectedForm.description}
            fields={selectedForm.fields || []}
            values={formData}
            onChange={(fieldId, value) => setFormData((prev) => ({ ...prev, [fieldId]: value }))}
            onSubmit={handleSubmitForm}
            onCancel={() => setViewMode("list")}
            submitting={submitResponseMutation.isPending}
            submitLabel="Submit form"
            error={fillError}
          />
        )}

        {viewMode === "responses" && selectedForm && (
          <FormResponsesTable
            form={selectedForm}
            responses={responses}
            onBack={() => setViewMode("list")}
          />
        )}

        {/* New Form Dialog */}
        <Dialog open={showNewFormDialog} onOpenChange={setShowNewFormDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Form</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Use Template (optional)</Label>
                <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Start from blank or choose template" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={null}>Blank Form</SelectItem>
                    {forms.map((form) => (
                      <SelectItem key={form.id} value={form.id}>
                        {form.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Form Name</Label>
                <Input
                  value={newFormName}
                  onChange={(e) => setNewFormName(e.target.value)}
                  placeholder="Enter form name"
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Description (optional)</Label>
                <Textarea
                  value={newFormDescription}
                  onChange={(e) => setNewFormDescription(e.target.value)}
                  placeholder="Describe the purpose of this form"
                  className="mt-1"
                  rows={3}
                />
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setShowNewFormDialog(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleCreateForm}
                  disabled={!newFormName.trim() || createFormMutation.isPending}
                  className="bg-amber-600 hover:bg-amber-700"
                >
                  Create Form
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}