import {
  Check,
  CheckSquare,
  Copy,
  Edit3,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import React, { useState } from 'react';
import {
  applyDecisionStatusAndPropagate,
  buildClientMessageDraft,
  buildFinalClarificationChecklist,
  formatDecisionStatusLabel,
  isDecisionConfirmed,
  normalizeDecisionStatus,
} from '../ai/questionAndDecisionEngine';
import { calculateReadinessScore } from '../risk/readinessCalculator';
import {
  ClientQuestion,
  DeliverableItem,
  PriorityLevel,
  ProjectRecord,
} from '../types/briefready';
import { copyTextToClipboard } from '../utils/exportHelpers';

export const SmartQuestionsView: React.FC<{
  project: ProjectRecord;
  onUpdateProject: (updated: ProjectRecord) => void;
  onRegenerateQuestions: () => void;
  isRegenerating: boolean;
}> = ({ project, onUpdateProject, onRegenerateQuestions, isRegenerating }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [reopenReasonText, setReopenReasonText] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionPriority, setNewQuestionPriority] = useState<PriorityLevel>('important');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const updateQuestions = (nextQs: ClientQuestion[]) => {
    const now = new Date().toISOString();
    const readiness = calculateReadinessScore({
      confirmed: project.confirmedRequirements,
      unclear: project.unclearRequirements,
      missing: project.missingDecisions,
      constraints: project.constraints,
      deliverables: project.deliverables,
      questions: nextQs,
    });
    onUpdateProject({
      ...project,
      clientQuestions: nextQs,
      clientMessageDraft: buildClientMessageDraft(nextQs),
      brief: {
        ...project.brief,
        finalClarificationChecklist: buildFinalClarificationChecklist(
          project.missingDecisions,
          nextQs
        ),
        lastEditedAt: now,
      },
      readiness,
      updatedAt: now,
    });
  };

  const handleRecordAnswer = (q: ClientQuestion, status: 'confirmed' | 'needs_review') => {
    setActionError(null);
    if (!answerText.trim()) {
      setActionError('Enter the client response or clarification note before saving.');
      return;
    }
    const res = applyDecisionStatusAndPropagate({
      project,
      questionId: q.id,
      decisionId: q.decisionId,
      targetStatus: status,
      answer: answerText.trim(),
    });
    if (res.error) {
      setActionError(res.error);
      return;
    }
    if (res.updatedProject) {
      onUpdateProject(res.updatedProject);
    }
    setAnsweringId(null);
    setAnswerText('');
  };

  const handleConfirmReopenQuestion = (q: ClientQuestion) => {
    setActionError(null);
    const res = applyDecisionStatusAndPropagate({
      project,
      questionId: q.id,
      decisionId: q.decisionId,
      targetStatus: 'reopened',
      reopenReason: reopenReasonText.trim(),
    });
    if (res.error) {
      setActionError(res.error);
      return;
    }
    if (res.updatedProject) {
      onUpdateProject(res.updatedProject);
    }
    setReopeningId(null);
    setReopenReasonText('');
  };

  const handleToggleSelect = (id: string) => {
    updateQuestions(
      project.clientQuestions.map((q) => (q.id === id ? { ...q, selected: !q.selected } : q))
    );
  };

  const handleSaveEdit = (id: string) => {
    if (!editText.trim()) return;
    updateQuestions(
      project.clientQuestions.map((q) =>
        q.id === id ? { ...q, question: editText.trim(), editedByUser: true } : q
      )
    );
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    updateQuestions(project.clientQuestions.filter((q) => q.id !== id));
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText.trim()) return;
    const item: ClientQuestion = {
      id: `q-custom-${Date.now().toString(36)}`,
      question: newQuestionText.trim(),
      priority: newQuestionPriority,
      reason: 'Custom clarification added by project owner.',
      relatedRequirementOrDecision: 'Custom',
      potentialImpact: 'Clarifies specific delivery expectations.',
      selected: true,
      editedByUser: true,
    };
    updateQuestions([...project.clientQuestions, item]);
    setNewQuestionText('');
  };

  const handleCopy = async (key: string, text: string) => {
    await copyTextToClipboard(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const priorityLabel = (p: PriorityLevel) =>
    p === 'critical' ? 'P1 Blocking' : p === 'important' ? 'P2 Important' : 'P3 Helpful';

  const priorityColor = (p: PriorityLevel) =>
    p === 'critical'
      ? 'text-[#D91B73] dark:text-pink-400'
      : p === 'important'
        ? 'text-[#D97706] dark:text-amber-400'
        : 'text-[#155EEF] dark:text-blue-400';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#155EEF] dark:text-blue-400">
            <MessageSquare className="w-4 h-4" />
            <span>Smart Client Question Generator · AI Draft</span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
            Prioritized Clarification Questions
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Every question connects to an unclear phrase or missing decision. Select, edit, or add custom questions—nothing is sent to the client automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              handleCopy(
                'all-questions',
                project.clientQuestions
                  .map((q, i) => `${i + 1}. [${priorityLabel(q.priority)}] ${q.question}`)
                  .join('\n')
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
          >
            {copiedId === 'all-questions' ? (
              <Check className="w-3.5 h-3.5 text-[#0891B2]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            Copy All Questions
          </button>
          <button
            type="button"
            onClick={onRegenerateQuestions}
            disabled={isRegenerating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
            Regenerate
          </button>
        </div>
      </div>

      {/* Add Custom Question */}
      <form
        onSubmit={handleAddCustom}
        className="p-4 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={newQuestionText}
          onChange={(e) => setNewQuestionText(e.target.value)}
          placeholder="Add a custom clarification question for the client..."
          className="flex-1 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
        />
        <select
          aria-label="Custom question priority"
          value={newQuestionPriority}
          onChange={(e) => setNewQuestionPriority(e.target.value as PriorityLevel)}
          className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#1A1D4D] text-xs font-medium"
        >
          <option value="critical">P1 Blocking</option>
          <option value="important">P2 Important</option>
          <option value="optional">P3 Helpful</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Question
        </button>
      </form>

      {/* Questions List */}
      <div className="space-y-3">
        {project.clientQuestions.map((q) => {
          const qStatus = normalizeDecisionStatus(q.status);
          const qConfirmed = isDecisionConfirmed(q.status);
          const statusColor =
            qStatus === 'confirmed'
              ? 'text-[#0891B2] dark:text-cyan-400'
              : qStatus === 'needs_review'
                ? 'text-[#D97706] dark:text-amber-400'
                : qStatus === 'reopened'
                  ? 'text-[#7C3AED] dark:text-violet-400'
                  : 'text-slate-500 dark:text-slate-400';

          return (
            <div
              key={q.id}
              className="p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2.5"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleToggleSelect(q.id)}
                    aria-label={q.selected ? 'Deselect question' : 'Select question'}
                    className="mt-0.5 text-[#155EEF] dark:text-blue-400 shrink-0"
                  >
                    {q.selected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold uppercase ${priorityColor(q.priority)}`}>
                        {priorityLabel(q.priority)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${statusColor}`}>
                        {formatDecisionStatusLabel(qStatus)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Related: {q.relatedRequirementOrDecision}</span>
                      {q.decisionId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                            {q.decisionId}
                          </span>
                        </>
                      )}
                      {q.groupedTopics && q.groupedTopics.length > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[11px] text-[#7C3AED] dark:text-violet-400">
                            Merged topics: {q.groupedTopics.join(', ')}
                          </span>
                        </>
                      )}
                    </div>

                    {editingId === q.id ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(q.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium"
                          >
                            <Save className="w-3 h-3" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs text-slate-500"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                        {q.question}
                      </p>
                    )}

                    {q.clientAnswer && (
                      <p className="mt-1.5 text-xs text-[#0891B2] dark:text-cyan-400">
                        Client answer: <strong className="font-medium">{q.clientAnswer}</strong>
                      </p>
                    )}
                    {qStatus === 'reopened' && q.reopenReason && (
                      <p className="mt-1 text-xs text-[#7C3AED] dark:text-violet-400">
                        Reopen reason: {q.reopenReason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReopeningId(null);
                      setActionError(null);
                      setAnsweringId(q.id);
                      setAnswerText(q.clientAnswer || '');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] whitespace-nowrap"
                  >
                    {qConfirmed ? 'Update Answer' : 'Record Answer'}
                  </button>
                  {qConfirmed && (
                    <button
                      type="button"
                      onClick={() => {
                        setAnsweringId(null);
                        setActionError(null);
                        setReopeningId(q.id);
                        setReopenReasonText('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                    >
                      Reopen
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(q.id, q.question)}
                    aria-label="Copy question"
                    className="p-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
                  >
                    {copiedId === q.id ? (
                      <Check className="w-3.5 h-3.5 text-[#0891B2]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(q.id);
                      setEditText(q.question);
                    }}
                    aria-label="Edit question"
                    className="p-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(q.id)}
                    aria-label="Delete question"
                    className="p-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {answeringId === q.id && (
                <div className="sm:ml-7 p-3 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
                  <input
                    type="text"
                    value={answerText}
                    onChange={(e) => {
                      setAnswerText(e.target.value);
                      setActionError(null);
                    }}
                    placeholder="Record client's answer (propagates to decisions, brief, and readiness)..."
                    className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-sm text-slate-900 dark:text-slate-100"
                  />
                  {actionError && (
                    <p className="text-xs text-[#D91B73] dark:text-pink-400">{actionError}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleRecordAnswer(q, 'confirmed')}
                      className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium"
                    >
                      Save &amp; Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRecordAnswer(q, 'needs_review')}
                      className="px-3.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-medium"
                    >
                      Save as Needs Review
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAnsweringId(null);
                        setActionError(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-500"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {reopeningId === q.id && (
                <div className="sm:ml-7 p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2">
                  <label className="block text-xs font-medium text-amber-900 dark:text-amber-200">
                    Reason required to reopen confirmed question:
                  </label>
                  <input
                    type="text"
                    value={reopenReasonText}
                    onChange={(e) => {
                      setReopenReasonText(e.target.value);
                      setActionError(null);
                    }}
                    placeholder="Explain why this confirmed item needs revisiting..."
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#242868] text-sm text-slate-900 dark:text-slate-100"
                  />
                  {actionError && (
                    <p className="text-xs text-[#D91B73] dark:text-pink-400">{actionError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleConfirmReopenQuestion(q)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#D91B73] text-white text-xs font-medium"
                    >
                      Confirm Reopen
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReopeningId(null);
                        setActionError(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-500"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="sm:pl-7 text-xs text-slate-500 dark:text-slate-400">
                <span>Why ask: {q.reason}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Professional Client Message Composer */}
      <div className="p-4 sm:p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Client Clarification Message (Editable Draft)
          </h3>
          <button
            type="button"
            onClick={() => handleCopy('message-draft', project.clientMessageDraft)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9]"
          >
            {copiedId === 'message-draft' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedId === 'message-draft' ? 'Copied Message' : 'Copy Client Message'}
          </button>
        </div>
        <textarea
          rows={9}
          value={project.clientMessageDraft}
          onChange={(e) =>
            onUpdateProject({
              ...project,
              clientMessageDraft: e.target.value,
              updatedAt: new Date().toISOString(),
            })
          }
          className="w-full px-4 py-3 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 leading-relaxed"
        />
      </div>
    </div>
  );
};

export const DeliverablesChecklistView: React.FC<{
  project: ProjectRecord;
  onUpdateProject: (updated: ProjectRecord) => void;
}> = ({ project, onUpdateProject }) => {
  const [newTitle, setNewTitle] = useState('');
  const [newStatus, setNewStatus] = useState<'confirmed' | 'pending_confirmation'>('confirmed');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [copied, setCopied] = useState(false);

  const confirmedList = project.deliverables.filter((d) => d.confirmationStatus === 'confirmed');
  const pendingList = project.deliverables.filter(
    (d) => d.confirmationStatus === 'pending_confirmation'
  );
  const completedConfirmed = confirmedList.filter((d) => d.completed).length;
  const pct =
    confirmedList.length > 0 ? Math.round((completedConfirmed / confirmedList.length) * 100) : 0;

  const updateList = (next: DeliverableItem[]) => {
    onUpdateProject({
      ...project,
      deliverables: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const item: DeliverableItem = {
      id: `del-${Date.now().toString(36)}`,
      title: newTitle.trim(),
      completed: false,
      confirmationStatus: newStatus,
      userEdited: true,
    };
    updateList([...project.deliverables, item]);
    setNewTitle('');
  };

  const handleToggle = (id: string) => {
    updateList(
      project.deliverables.map((d) => (d.id === id ? { ...d, completed: !d.completed } : d))
    );
  };

  const handleSaveEdit = (id: string) => {
    if (!editText.trim()) return;
    updateList(
      project.deliverables.map((d) =>
        d.id === id ? { ...d, title: editText.trim(), userEdited: true } : d
      )
    );
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    updateList(project.deliverables.filter((d) => d.id !== id));
  };

  const handleCopyChecklist = async () => {
    const text = [
      `${project.name} — Deliverables Checklist`,
      '',
      'READY TO PLAN (FROM CONFIRMED ITEMS):',
      ...confirmedList.map((d) => `[${d.completed ? 'x' : ' '}] ${d.title}`),
      '',
      'PENDING CLARIFICATION (NOT SCHEDULED UNTIL ANSWERED):',
      ...pendingList.map((d) => `[${d.completed ? 'x' : ' '}] ${d.title}`),
    ].join('\n');
    await copyTextToClipboard(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderRow = (d: DeliverableItem) => (
    <div
      key={d.id}
      className="px-5 py-3.5 flex items-center justify-between gap-3 border-b last:border-b-0 border-[#D9E2F5]/70 dark:border-[#3B4296]/80"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => handleToggle(d.id)}
          aria-label={d.completed ? 'Mark incomplete' : 'Mark complete'}
          className="text-[#155EEF] dark:text-blue-400 shrink-0"
        >
          {d.completed ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
        </button>

        {editingId === d.id ? (
          <div className="flex items-center gap-2 flex-1">
            <input
              type="text"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm"
            />
            <button
              type="button"
              onClick={() => handleSaveEdit(d.id)}
              className="px-2.5 py-1.5 rounded bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs"
            >
              Save
            </button>
          </div>
        ) : (
          <span
            className={`text-sm break-words ${
              d.completed
                ? 'line-through text-slate-400 dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {d.title}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setEditingId(d.id);
            setEditText(d.title);
          }}
          aria-label="Edit deliverable"
          className="p-1.5 rounded text-slate-500 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
        >
          <Edit3 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleDelete(d.id)}
          aria-label="Delete deliverable"
          className="p-1.5 rounded text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Deliverables Checklist
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Actionable tasks from confirmed requirements; unresolved items remain listed separately and are not scheduled.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyChecklist}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#0891B2]" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Checklist Copied' : 'Copy Checklist'}
        </button>
      </div>

      {/* Completion Progress */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
        <div className="flex items-center justify-between text-xs font-medium">
          <span className="text-slate-700 dark:text-slate-300">
            Ready-to-Plan Deliverable Progress
          </span>
          <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {completedConfirmed} / {confirmedList.length} ({pct}%)
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-[#2E3480] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#0891B2] via-[#155EEF] to-[#7C3AED] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Add Deliverable */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add deliverable item..."
          className="flex-1 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm"
        />
        <select
          aria-label="Deliverable status"
          value={newStatus}
          onChange={(e) =>
            setNewStatus(e.target.value as 'confirmed' | 'pending_confirmation')
          }
          className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#1A1D4D] text-xs font-medium"
        >
          <option value="confirmed">Ready to Plan (Confirmed)</option>
          <option value="pending_confirmation">Pending Clarification</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Item
        </button>
      </form>

      {/* Two Separate Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between">
            <span className="text-sm font-semibold text-[#0891B2] dark:text-cyan-400">
              Ready to Plan ({confirmedList.length})
            </span>
          </div>
          {confirmedList.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
              No confirmed deliverables yet.
            </div>
          ) : (
            confirmedList.map(renderRow)
          )}
        </div>

        <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between">
            <span className="text-sm font-semibold text-[#D97706] dark:text-amber-400">
              Pending Clarification ({pendingList.length})
            </span>
          </div>
          {pendingList.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
              No pending clarification items.
            </div>
          ) : (
            pendingList.map(renderRow)
          )}
        </div>
      </div>
    </div>
  );
};
