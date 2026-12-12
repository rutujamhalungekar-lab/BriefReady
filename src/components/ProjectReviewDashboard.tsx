import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  HelpCircle,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  applyDecisionStatusAndPropagate,
  CanonicalDecisionStatus,
  formatDecisionStatusLabel,
  isDecisionConfirmed,
  normalizeDecisionStatus,
} from '../ai/questionAndDecisionEngine';
import { calculateReadinessScore } from '../risk/readinessCalculator';
import {
  ConfirmedRequirement,
  MissingDecision,
  PriorityLevel,
  ProjectRecord,
  UnclearRequirement,
  WorkspaceFocusTarget,
} from '../types/briefready';
import { EvidenceModal, EvidenceTarget } from './EvidenceModal';

interface ProjectReviewDashboardProps {
  project: ProjectRecord;
  onUpdateProject: (updated: ProjectRecord) => void;
  onRegenerate: () => void;
  isRegenerating: boolean;
  focusTarget?: WorkspaceFocusTarget | null;
}

type ReviewTab = 'confirmed' | 'unclear' | 'missing';

function formatPriorityLabel(priority: PriorityLevel): string {
  switch (priority) {
    case 'critical':
      return 'P1 Blocking';
    case 'important':
      return 'P2 Important';
    case 'optional':
      return 'P3 Helpful';
  }
}

export const ProjectReviewDashboard: React.FC<ProjectReviewDashboardProps> = ({
  project,
  onUpdateProject,
  onRegenerate,
  isRegenerating,
  focusTarget,
}) => {
  const [activeTab, setActiveTab] = useState<ReviewTab>('confirmed');
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [classificationFilter, setClassificationFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [decisionStatusFilter, setDecisionStatusFilter] = useState<'all' | CanonicalDecisionStatus>('all');
  const [evidenceTarget, setEvidenceTarget] = useState<EvidenceTarget | null>(null);

  // Editing states
  const [editingReqId, setEditingReqId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');

  const [editingUnclearId, setEditingUnclearId] = useState<string | null>(null);
  const [editUnclearReason, setEditUnclearReason] = useState('');
  const [editUnclearClarification, setEditUnclearClarification] = useState('');
  const [editUnclearQuestion, setEditUnclearQuestion] = useState('');
  const [editUnclearImpact, setEditUnclearImpact] = useState('');
  const [answeringUnclearId, setAnsweringUnclearId] = useState<string | null>(null);
  const [editUnclearAnswer, setEditUnclearAnswer] = useState('');
  const [reopeningUnclearId, setReopeningUnclearId] = useState<string | null>(null);
  const [unclearReopenReasonInput, setUnclearReopenReasonInput] = useState('');
  const [unclearStatusFilter, setUnclearStatusFilter] = useState<'all' | CanonicalDecisionStatus>('all');
  const [unclearError, setUnclearError] = useState<string | null>(null);

  const [editingMissingId, setEditingMissingId] = useState<string | null>(null);
  const [editMissingAnswer, setEditMissingAnswer] = useState('');
  const [reopeningMissingId, setReopeningMissingId] = useState<string | null>(null);
  const [reopenReasonInput, setReopenReasonInput] = useState('');
  const [decisionError, setDecisionError] = useState<string | null>(null);

  // Unverified item verification editing
  const [editingUnverifiedId, setEditingUnverifiedId] = useState<string | null>(null);
  const [editUnverifiedPhrase, setEditUnverifiedPhrase] = useState('');
  const [unverifiedError, setUnverifiedError] = useState<string | null>(null);

  // Add manual confirmed requirement
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState('Features');
  const [newPhrase, setNewPhrase] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    if (!focusTarget || focusTarget.section !== 'review') return;
    if (focusTarget.reviewTab) {
      setActiveTab(focusTarget.reviewTab);
    }
    setCategoryFilter('all');
    setClassificationFilter('all');
    setUnclearStatusFilter('all');
    setDecisionStatusFilter('all');
    setPriorityFilter('all');

    if (focusTarget.itemId) {
      const targetId = focusTarget.itemId;
      setHighlightedItemId(targetId);
      const scrollTimer = window.setTimeout(() => {
        const el = document.getElementById(`item-${targetId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 90);
      const clearTimer = window.setTimeout(() => {
        setHighlightedItemId((curr) => (curr === targetId ? null : curr));
      }, 2600);
      return () => {
        window.clearTimeout(scrollTimer);
        window.clearTimeout(clearTimer);
      };
    }
  }, [focusTarget]);

  const unverifiedItems = project.unverifiedItems || [];

  const categories = Array.from(
    new Set(project.confirmedRequirements.map((r) => r.category))
  ).sort();

  const filteredConfirmed = project.confirmedRequirements.filter((r) => {
    if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
    if (classificationFilter !== 'all' && (r.classification || 'Confirmed') !== classificationFilter) {
      return false;
    }
    return true;
  });

  const unclearCounts = project.unclearRequirements.reduce(
    (acc, u) => {
      const st = normalizeDecisionStatus(u.resolutionStatus);
      acc[st] += 1;
      return acc;
    },
    { pending: 0, confirmed: 0, needs_review: 0, reopened: 0 }
  );

  const filteredUnclear = project.unclearRequirements.filter((u) => {
    if (
      unclearStatusFilter !== 'all' &&
      normalizeDecisionStatus(u.resolutionStatus) !== unclearStatusFilter
    ) {
      return false;
    }
    return true;
  });

  const decisionCounts = project.missingDecisions.reduce(
    (acc, m) => {
      const st = normalizeDecisionStatus(m.resolutionStatus);
      acc[st] += 1;
      return acc;
    },
    { pending: 0, confirmed: 0, needs_review: 0, reopened: 0 }
  );

  const filteredMissing = project.missingDecisions.filter((m) => {
    if (priorityFilter !== 'all' && m.priority !== priorityFilter) return false;
    if (
      decisionStatusFilter !== 'all' &&
      normalizeDecisionStatus(m.resolutionStatus) !== decisionStatusFilter
    ) {
      return false;
    }
    return true;
  });

  const recomputeAndSave = (next: Partial<ProjectRecord>) => {
    const confirmed = next.confirmedRequirements ?? project.confirmedRequirements;
    const unclear = next.unclearRequirements ?? project.unclearRequirements;
    const missing = next.missingDecisions ?? project.missingDecisions;
    const readiness = calculateReadinessScore({
      confirmed,
      unclear,
      missing,
      constraints: project.constraints,
      deliverables: project.deliverables,
      questions: next.clientQuestions ?? project.clientQuestions,
    });
    onUpdateProject({
      ...project,
      ...next,
      readiness,
      updatedAt: new Date().toISOString(),
    });
  };

  const startEditReq = (req: ConfirmedRequirement) => {
    setEditingReqId(req.id);
    setEditTitle(req.title);
    setEditDescription(req.description);
    setEditCategory(req.category);
  };

  const saveEditReq = (reqId: string) => {
    const updated = project.confirmedRequirements.map((r) =>
      r.id === reqId
        ? {
            ...r,
            title: editTitle.trim() || r.title,
            description: editDescription.trim() || r.description,
            category: editCategory.trim() || r.category,
            userEdited: true,
          }
        : r
    );
    recomputeAndSave({ confirmedRequirements: updated });
    setEditingReqId(null);
  };

  const startEditUnclear = (u: UnclearRequirement) => {
    setAnsweringUnclearId(null);
    setReopeningUnclearId(null);
    setUnclearError(null);
    setEditingUnclearId(u.id);
    setEditUnclearReason(u.reason);
    setEditUnclearClarification(u.clarificationNeeded);
    setEditUnclearQuestion(u.suggestedQuestion);
    setEditUnclearImpact(u.potentialImpact);
  };

  const saveEditUnclear = (id: string) => {
    const updated = project.unclearRequirements.map((u) =>
      u.id === id
        ? {
            ...u,
            reason: editUnclearReason.trim() || u.reason,
            clarificationNeeded: editUnclearClarification.trim() || u.clarificationNeeded,
            suggestedQuestion: editUnclearQuestion.trim() || u.suggestedQuestion,
            potentialImpact: editUnclearImpact.trim() || u.potentialImpact,
            userEdited: true,
          }
        : u
    );
    recomputeAndSave({ unclearRequirements: updated });
    setEditingUnclearId(null);
  };

  const openUnclearAnswerPanel = (u: UnclearRequirement) => {
    setEditingUnclearId(null);
    setReopeningUnclearId(null);
    setUnclearError(null);
    setAnsweringUnclearId(u.id);
    setEditUnclearAnswer(u.resolvedAnswer || '');
  };

  const saveUnclearResolution = (id: string, targetStatus: 'confirmed' | 'needs_review') => {
    setUnclearError(null);
    if (!editUnclearAnswer.trim()) {
      setUnclearError('Enter a client answer or clarification note before saving.');
      return;
    }
    const res = applyDecisionStatusAndPropagate({
      project,
      unclearId: id,
      targetStatus,
      answer: editUnclearAnswer.trim(),
    });
    if (res.error) {
      setUnclearError(res.error);
      return;
    }
    if (res.updatedProject) {
      onUpdateProject(res.updatedProject);
    }
    setAnsweringUnclearId(null);
  };

  const handleConfirmReopenUnclear = (id: string) => {
    setUnclearError(null);
    const res = applyDecisionStatusAndPropagate({
      project,
      unclearId: id,
      targetStatus: 'reopened',
      reopenReason: unclearReopenReasonInput.trim(),
    });
    if (res.error) {
      setUnclearError(res.error);
      return;
    }
    if (res.updatedProject) {
      onUpdateProject(res.updatedProject);
    }
    setReopeningUnclearId(null);
    setUnclearReopenReasonInput('');
  };

  const openAnswerPanel = (m: MissingDecision) => {
    setReopeningMissingId(null);
    setDecisionError(null);
    setEditingMissingId(m.id);
    setEditMissingAnswer(m.resolvedAnswer || '');
  };

  const saveMissingResolution = (id: string, targetStatus: 'confirmed' | 'needs_review') => {
    setDecisionError(null);
    if (!editMissingAnswer.trim()) {
      setDecisionError('Enter a client answer or review note before saving.');
      return;
    }
    const res = applyDecisionStatusAndPropagate({
      project,
      decisionId: id,
      targetStatus,
      answer: editMissingAnswer.trim(),
    });
    if (res.error) {
      setDecisionError(res.error);
      return;
    }
    if (res.updatedProject) {
      onUpdateProject(res.updatedProject);
    }
    setEditingMissingId(null);
  };

  const handleConfirmReopen = (id: string) => {
    setDecisionError(null);
    const res = applyDecisionStatusAndPropagate({
      project,
      decisionId: id,
      targetStatus: 'reopened',
      reopenReason: reopenReasonInput.trim(),
    });
    if (res.error) {
      setDecisionError(res.error);
      return;
    }
    if (res.updatedProject) {
      onUpdateProject(res.updatedProject);
    }
    setReopeningMissingId(null);
    setReopenReasonInput('');
  };

  const handleVerifyAndPromote = (item: ConfirmedRequirement) => {
    const phrase = editUnverifiedPhrase.trim();
    if (!phrase) {
      setUnverifiedError('Enter an exact phrase from the original request.');
      return;
    }
    const idx = project.originalRequest.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx < 0) {
      setUnverifiedError(
        'That phrase was not found verbatim in the original client request. Check spelling or copy directly from the source text.'
      );
      return;
    }
    const promoted: ConfirmedRequirement = {
      ...item,
      originalPhrase: project.originalRequest.slice(idx, idx + phrase.length),
      sourceStart: idx,
      sourceEnd: idx + phrase.length,
      verified: true,
      userEdited: true,
      evidenceExplanation: 'Verified against original client text by user.',
    };
    recomputeAndSave({
      confirmedRequirements: [...project.confirmedRequirements, promoted],
      unverifiedItems: unverifiedItems.filter((u) => u.id !== item.id),
    });
    setEditingUnverifiedId(null);
    setEditUnverifiedPhrase('');
    setUnverifiedError(null);
  };

  const handleDiscardUnverified = (id: string) => {
    recomputeAndSave({
      unverifiedItems: unverifiedItems.filter((u) => u.id !== id),
    });
    if (editingUnverifiedId === id) {
      setEditingUnverifiedId(null);
      setUnverifiedError(null);
    }
  };

  const handleAddConfirmed = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!newTitle.trim() || !newPhrase.trim()) return;
    const phrase = newPhrase.trim();
    const idx = project.originalRequest.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx < 0) {
      setAddError(
        'Traceability rule: the supporting phrase must exist verbatim in the original client request before an item can be marked Confirmed.'
      );
      return;
    }
    const item: ConfirmedRequirement = {
      id: `req-user-${Date.now().toString(36)}`,
      title: newTitle.trim(),
      description: newDesc.trim() || 'Added manually from original client wording.',
      category: newCategory,
      originalPhrase: project.originalRequest.slice(idx, idx + phrase.length),
      sourceStart: idx,
      sourceEnd: idx + phrase.length,
      confidence: 'explicit',
      evidenceExplanation: 'Manually added and verified against original client text.',
      verified: true,
      userEdited: true,
    };
    recomputeAndSave({
      confirmedRequirements: [...project.confirmedRequirements, item],
    });
    setShowAddModal(false);
    setNewTitle('');
    setNewDesc('');
    setNewPhrase('');
    setAddError(null);
  };

  return (
    <div className="space-y-6">
      {/* Persistent Fallibility, AI Engine Origin & Human Review Notice */}
      <div className="px-4 py-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-[#D9E2F5] dark:border-blue-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
        <div className="flex items-start sm:items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#155EEF] dark:text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {/offline|mock/i.test(project.aiProviderUsed)
                ? 'Offline Demonstration AI'
                : 'Live AI Draft'}
            </strong>{' '}
            ({project.aiProviderUsed}) — results may be incomplete. Review and edit before sharing.
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`text-[11px] font-semibold ${
              project.status === 'Approved'
                ? 'text-[#0891B2] dark:text-cyan-400'
                : 'text-[#D91B73] dark:text-pink-400'
            }`}
          >
            {project.status === 'Approved' ? 'Client-Approved' : 'Not Client-Approved'}
          </span>
          <span className="text-[11px] font-medium text-[#7C3AED] dark:text-violet-400">
            Human in control
          </span>
        </div>
      </div>

      {project.insufficientInformation && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
          <div className="font-semibold">Available information is insufficient</div>
          <p className="mt-1 text-xs">
            {project.insufficientReason ||
              'The supplied client request is too brief to establish reliable scope. Request additional details before planning.'}
          </p>
        </div>
      )}

      {/* Traceability Quarantine: Needs Review (Unverified Evidence) */}
      {unverifiedItems.length > 0 && (
        <div className="p-5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800/70 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                Needs Review — Unverified Evidence ({unverifiedItems.length})
              </h2>
            </div>
            <span className="text-xs text-amber-800 dark:text-amber-300">
              Removed from Confirmed because the phrase did not match the original text verbatim.
            </span>
          </div>

          <div className="space-y-2.5">
            {unverifiedItems.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-lg bg-white dark:bg-[#242868] border border-amber-200 dark:border-amber-800/60 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      Needs Review · {item.category}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{item.description}</p>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Unmatched phrase:{' '}
                      <span className="font-mono text-amber-800 dark:text-amber-300">
                        &ldquo;{item.originalPhrase || '(none supplied)'}&rdquo;
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setEvidenceTarget({
                          type: 'confirmed',
                          title: item.title,
                          classificationLabel: 'Needs Review (Unverified Citation)',
                          phrase: item.originalPhrase,
                          sourceStart: -1,
                          sourceEnd: -1,
                          verified: false,
                          explanation:
                            'This item was held back from Confirmed because its supporting phrase could not be verified verbatim in the original request.',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Check Text
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUnverifiedId(item.id);
                        setEditUnverifiedPhrase(item.originalPhrase);
                        setUnverifiedError(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Link Phrase &amp; Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDiscardUnverified(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-pink-200 dark:border-pink-900/60 text-xs font-medium text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/30 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Discard
                    </button>
                  </div>
                </div>

                {editingUnverifiedId === item.id && (
                  <div className="pt-2 border-t border-amber-100 dark:border-amber-900/40 space-y-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Paste exact verbatim phrase from the client request to confirm:
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={editUnverifiedPhrase}
                        onChange={(e) => {
                          setEditUnverifiedPhrase(e.target.value);
                          setUnverifiedError(null);
                        }}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-xs font-mono text-slate-900 dark:text-slate-100"
                        placeholder="Exact phrase from original request..."
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleVerifyAndPromote(item)}
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] whitespace-nowrap"
                        >
                          Verify &amp; Promote
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUnverifiedId(null);
                            setUnverifiedError(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#2E3480]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                    {unverifiedError && (
                      <p className="text-xs text-[#D91B73] dark:text-pink-400">{unverifiedError}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Bar + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('confirmed')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === 'confirmed'
                ? 'bg-gradient-to-r from-[#0891B2] to-[#155EEF] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <CheckCircle2 className={`w-3.5 h-3.5 ${activeTab === 'confirmed' ? 'text-white' : 'text-[#0891B2] dark:text-cyan-400'}`} />
            <span>Confirmed</span>
            <span className="font-mono tabular-nums">({project.confirmedRequirements.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('unclear')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === 'unclear'
                ? 'bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <AlertTriangle className={`w-3.5 h-3.5 ${activeTab === 'unclear' ? 'text-white' : 'text-[#D97706] dark:text-amber-400'}`} />
            <span>Unclear</span>
            <span className="font-mono tabular-nums">({project.unclearRequirements.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('missing')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === 'missing'
                ? 'bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <HelpCircle className={`w-3.5 h-3.5 ${activeTab === 'missing' ? 'text-white' : 'text-[#D91B73] dark:text-pink-400'}`} />
            <span>Missing Decisions</span>
            <span className="font-mono tabular-nums">({project.missingDecisions.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'confirmed' && (
            <>
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by classification"
                value={classificationFilter}
                onChange={(e) => setClassificationFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Classifications</option>
                <option value="Confirmed">Confirmed Fact</option>
                <option value="Developer Proposed">Developer Proposed</option>
                <option value="Contradictory">Contradictory</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setAddError(null);
                  setShowAddModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Item
              </button>
            </>
          )}

          {activeTab === 'unclear' && (
            <select
              aria-label="Filter unclear requirements by status"
              value={unclearStatusFilter}
              onChange={(e) =>
                setUnclearStatusFilter(e.target.value as 'all' | CanonicalDecisionStatus)
              }
              className="w-full sm:w-auto px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending ({unclearCounts.pending})</option>
              <option value="confirmed">Confirmed ({unclearCounts.confirmed})</option>
              <option value="needs_review">Needs Review ({unclearCounts.needs_review})</option>
              <option value="reopened">Reopened ({unclearCounts.reopened})</option>
            </select>
          )}

          {activeTab === 'missing' && (
            <>
              <select
                aria-label="Filter by status"
                value={decisionStatusFilter}
                onChange={(e) =>
                  setDecisionStatusFilter(e.target.value as 'all' | CanonicalDecisionStatus)
                }
                className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending ({decisionCounts.pending})</option>
                <option value="confirmed">Confirmed ({decisionCounts.confirmed})</option>
                <option value="needs_review">Needs Review ({decisionCounts.needs_review})</option>
                <option value="reopened">Reopened ({decisionCounts.reopened})</option>
              </select>
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityLevel)}
                className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Priorities</option>
                <option value="critical">P1 Blocking</option>
                <option value="important">P2 Important</option>
                <option value="optional">P3 Helpful</option>
              </select>
            </>
          )}

          <button
            type="button"
            onClick={onRegenerate}
            disabled={isRegenerating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
            Re-run AI (Preserve Edits)
          </button>
        </div>
      </div>

      {/* TAB A: CONFIRMED */}
      {activeTab === 'confirmed' && (
        <div className="space-y-3">
          {filteredConfirmed.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-center text-sm text-slate-500 dark:text-slate-400">
              No confirmed requirements match the current filter.
            </div>
          ) : (
            filteredConfirmed.map((req) => (
              <div
                key={req.id}
                id={`item-${req.id}`}
                className={`p-5 rounded-xl bg-white dark:bg-[#242868] border space-y-3 transition-all duration-300 ${
                  highlightedItemId === req.id
                    ? 'border-[#155EEF] ring-2 ring-[#155EEF]/40 shadow-md'
                    : 'border-[#D9E2F5] dark:border-[#3B4296]'
                }`}
              >
                {editingReqId === req.id ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveEditReq(req.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9]"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingReqId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#2E3480]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0891B2] dark:text-cyan-400" />
                          {req.classification === 'Developer Proposed' || req.confidence === 'developer_proposed' ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                              Developer Proposed · Unapproved
                            </span>
                          ) : req.classification === 'Contradictory' ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                              Contradictory Statement
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300">
                              Confirmed Fact
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{req.category}</span>
                          {req.userEdited && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#155EEF] dark:text-blue-400">
                                User edited
                              </span>
                            </>
                          )}
                          {(req.sourceDecisionId || req.sourceUnclearId) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#7C3AED] dark:text-violet-400">
                                Synced from clarification
                              </span>
                            </>
                          )}
                          {!req.verified && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-600 dark:text-amber-400">
                                Citation unverified
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {req.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          {req.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEvidenceTarget({
                              type: 'confirmed',
                              title: req.title,
                              classificationLabel: 'Confirmed Requirement',
                              phrase: req.originalPhrase,
                              sourceStart: req.sourceStart,
                              sourceEnd: req.sourceEnd,
                              verified: req.verified,
                              explanation: req.evidenceExplanation,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Evidence
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditReq(req)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#D9E2F5]/70 dark:border-[#3B4296]/70 text-xs text-slate-500 dark:text-slate-400">
                      Original phrase:{' '}
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        &ldquo;{req.originalPhrase}&rdquo;
                      </span>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB B: UNCLEAR */}
      {activeTab === 'unclear' && (
        <div className="space-y-3">
          <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] flex flex-wrap items-center gap-4 text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Pending: <strong className="font-mono text-[#D97706] dark:text-amber-400">{unclearCounts.pending}</strong>
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              Confirmed: <strong className="font-mono text-[#0891B2] dark:text-cyan-400">{unclearCounts.confirmed}</strong>
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              Needs Review: <strong className="font-mono text-[#D97706] dark:text-amber-400">{unclearCounts.needs_review}</strong>
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              Reopened: <strong className="font-mono text-[#7C3AED] dark:text-violet-400">{unclearCounts.reopened}</strong>
            </span>
          </div>

          {filteredUnclear.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-center text-sm text-slate-500 dark:text-slate-400">
              {project.unclearRequirements.length === 0
                ? 'No vague or ambiguous phrases detected in this request.'
                : 'No unclear requirements match this filter.'}
            </div>
          ) : (
            filteredUnclear.map((u) => {
              const uStatus = normalizeDecisionStatus(u.resolutionStatus);
              const uConfirmed = isDecisionConfirmed(u.resolutionStatus);
              const uStatusColor =
                uStatus === 'confirmed'
                  ? 'text-[#0891B2] dark:text-cyan-400'
                  : uStatus === 'needs_review'
                    ? 'text-[#D97706] dark:text-amber-400'
                    : uStatus === 'reopened'
                      ? 'text-[#7C3AED] dark:text-violet-400'
                      : 'text-[#D97706] dark:text-amber-400';

              return (
                <div
                  key={u.id}
                  id={`item-${u.id}`}
                  className={`p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border space-y-3 transition-all duration-300 ${
                    highlightedItemId === u.id
                      ? 'border-[#155EEF] ring-2 ring-[#155EEF]/40 shadow-md'
                      : 'border-[#D9E2F5] dark:border-[#3B4296]'
                  }`}
                >
                  {editingUnclearId === u.id ? (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Why it is unclear
                        </label>
                        <textarea
                          rows={2}
                          value={editUnclearReason}
                          onChange={(e) => setEditUnclearReason(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            What is needed
                          </label>
                          <input
                            type="text"
                            value={editUnclearClarification}
                            onChange={(e) => setEditUnclearClarification(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Potential impact
                          </label>
                          <input
                            type="text"
                            value={editUnclearImpact}
                            onChange={(e) => setEditUnclearImpact(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Suggested question
                        </label>
                        <input
                          type="text"
                          value={editUnclearQuestion}
                          onChange={(e) => setEditUnclearQuestion(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEditUnclear(u.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9]"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUnclearId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <AlertTriangle className={`w-3.5 h-3.5 ${uStatusColor}`} />
                            <span className={`font-semibold ${uStatusColor}`}>
                              {formatDecisionStatusLabel(uStatus)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              Unclear Wording
                            </span>
                            {u.userEdited && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#155EEF] dark:text-blue-400">
                                  User edited
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 font-mono break-words">
                            &ldquo;{u.phrase}&rdquo;
                          </h3>
                          <p className="text-sm text-slate-700 dark:text-slate-300">{u.reason}</p>
                          {u.resolvedAnswer && (
                            <p className="text-xs text-[#0891B2] dark:text-cyan-400 pt-1">
                              Recorded answer: <strong className="font-medium">{u.resolvedAnswer}</strong>
                            </p>
                          )}
                          {uStatus === 'reopened' && u.reopenReason && (
                            <p className="text-xs text-[#7C3AED] dark:text-violet-400 pt-0.5">
                              Reopen reason: {u.reopenReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEvidenceTarget({
                                type: 'unclear',
                                title: `Ambiguous Phrase: "${u.phrase}"`,
                                classificationLabel: 'Unclear / Ambiguous Wording',
                                phrase: u.phrase,
                                sourceStart: u.sourceStart,
                                sourceEnd: u.sourceEnd,
                                verified: u.verified,
                                explanation: u.reason,
                                extraDetail: `Clarification needed: ${u.clarificationNeeded}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Evidence
                          </button>
                          <button
                            type="button"
                            onClick={() => openUnclearAnswerPanel(u)}
                            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] whitespace-nowrap"
                          >
                            {uConfirmed ? 'Update Answer' : 'Record Answer'}
                          </button>
                          {uConfirmed && (
                            <button
                              type="button"
                              onClick={() => {
                                setAnsweringUnclearId(null);
                                setEditingUnclearId(null);
                                setUnclearError(null);
                                setReopeningUnclearId(u.id);
                                setUnclearReopenReasonInput('');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                            >
                              Reopen
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditUnclear(u)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        </div>
                      </div>

                      {answeringUnclearId === u.id && (
                        <div className="p-3 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
                          <input
                            type="text"
                            value={editUnclearAnswer}
                            onChange={(e) => {
                              setEditUnclearAnswer(e.target.value);
                              setUnclearError(null);
                            }}
                            placeholder="Enter client's clarification or concrete specification..."
                            className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-sm text-slate-900 dark:text-slate-100"
                          />
                          {unclearError && (
                            <p className="text-xs text-[#D91B73] dark:text-pink-400">{unclearError}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => saveUnclearResolution(u.id, 'confirmed')}
                              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9]"
                            >
                              Save &amp; Confirm Clarification
                            </button>
                            <button
                              type="button"
                              onClick={() => saveUnclearResolution(u.id, 'needs_review')}
                              className="px-3.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-medium"
                            >
                              Save as Needs Review
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAnsweringUnclearId(null);
                                setUnclearError(null);
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {reopeningUnclearId === u.id && (
                        <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2">
                          <label className="block text-xs font-medium text-amber-900 dark:text-amber-200">
                            Reason required to reopen confirmed clarification:
                          </label>
                          <input
                            type="text"
                            value={unclearReopenReasonInput}
                            onChange={(e) => {
                              setUnclearReopenReasonInput(e.target.value);
                              setUnclearError(null);
                            }}
                            placeholder="e.g., Client changed design direction..."
                            className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#242868] text-sm text-slate-900 dark:text-slate-100"
                          />
                          {unclearError && (
                            <p className="text-xs text-[#D91B73] dark:text-pink-400">{unclearError}</p>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmReopenUnclear(u.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#D91B73] text-white text-xs font-medium"
                            >
                              Confirm Reopen
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReopeningUnclearId(null);
                                setUnclearError(null);
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#D9E2F5]/70 dark:border-[#3B4296]/70 text-xs">
                        <div>
                          <div className="font-medium text-slate-500 dark:text-slate-400">
                            What is needed
                          </div>
                          <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                            {u.clarificationNeeded}
                          </div>
                        </div>
                        <div>
                          <div className="font-medium text-slate-500 dark:text-slate-400">
                            Suggested question
                          </div>
                          <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                            {u.suggestedQuestion}
                          </div>
                        </div>
                        <div>
                          <div className="font-medium text-slate-500 dark:text-slate-400">
                            Potential impact
                          </div>
                          <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                            {u.potentialImpact}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB C: MISSING DECISIONS */}
      {activeTab === 'missing' && (
        <div className="space-y-3">
          <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] flex flex-wrap items-center gap-4 text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Pending: <strong className="font-mono text-[#D91B73] dark:text-pink-400">{decisionCounts.pending}</strong>
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              Confirmed: <strong className="font-mono text-[#0891B2] dark:text-cyan-400">{decisionCounts.confirmed}</strong>
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              Needs Review: <strong className="font-mono text-[#D97706] dark:text-amber-400">{decisionCounts.needs_review}</strong>
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              Reopened: <strong className="font-mono text-[#7C3AED] dark:text-violet-400">{decisionCounts.reopened}</strong>
            </span>
          </div>

          {filteredMissing.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-center text-sm text-slate-500 dark:text-slate-400">
              No missing decisions match this filter.
            </div>
          ) : (
            filteredMissing.map((m) => {
              const status = normalizeDecisionStatus(m.resolutionStatus);
              const isConfirmed = isDecisionConfirmed(m.resolutionStatus);
              const statusColor =
                status === 'confirmed'
                  ? 'text-[#0891B2] dark:text-cyan-400'
                  : status === 'needs_review'
                    ? 'text-[#D97706] dark:text-amber-400'
                    : status === 'reopened'
                      ? 'text-[#7C3AED] dark:text-violet-400'
                      : 'text-[#D91B73] dark:text-pink-400';

              return (
                <div
                  key={m.id}
                  id={`item-${m.id}`}
                  className={`p-5 rounded-xl bg-white dark:bg-[#242868] border space-y-3 transition-all duration-300 ${
                    highlightedItemId === m.id
                      ? 'border-[#155EEF] ring-2 ring-[#155EEF]/40 shadow-md'
                      : 'border-[#D9E2F5] dark:border-[#3B4296]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <HelpCircle className={`w-3.5 h-3.5 ${statusColor}`} />
                        <span className={`font-semibold ${statusColor}`}>
                          {formatDecisionStatusLabel(status)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatPriorityLabel(m.priority)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                          {m.decisionKey || m.id}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {m.field}
                      </h3>
                      <p className="text-sm text-slate-700 dark:text-slate-300">{m.reason}</p>
                      {m.resolvedAnswer && (
                        <p className="text-xs text-[#0891B2] dark:text-cyan-400 pt-1">
                          Recorded answer: <strong className="font-medium">{m.resolvedAnswer}</strong>
                        </p>
                      )}
                      {status === 'reopened' && m.reopenReason && (
                        <p className="text-xs text-[#7C3AED] dark:text-violet-400 pt-0.5">
                          Reopen reason: {m.reopenReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setEvidenceTarget({
                            type: 'missing',
                            title: m.field,
                            classificationLabel: 'Missing Decision (Not Specified)',
                            phrase: '',
                            sourceStart: -1,
                            sourceEnd: -1,
                            verified: false,
                            explanation: m.reason,
                            extraDetail: `Potential impact: ${m.potentialImpact}`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Check Request
                      </button>
                      <button
                        type="button"
                        onClick={() => openAnswerPanel(m)}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] whitespace-nowrap"
                      >
                        {isConfirmed ? 'Update Answer' : 'Record Answer'}
                      </button>
                      {isConfirmed && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMissingId(null);
                            setDecisionError(null);
                            setReopeningMissingId(m.id);
                            setReopenReasonInput('');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>

                  {editingMissingId === m.id && (
                    <div className="p-3 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
                      <input
                        type="text"
                        value={editMissingAnswer}
                        onChange={(e) => {
                          setEditMissingAnswer(e.target.value);
                          setDecisionError(null);
                        }}
                        placeholder="Enter client's answer or clarification note..."
                        className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-sm text-slate-900 dark:text-slate-100"
                      />
                      {decisionError && (
                        <p className="text-xs text-[#D91B73] dark:text-pink-400">{decisionError}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveMissingResolution(m.id, 'confirmed')}
                          className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9]"
                        >
                          Save &amp; Confirm Decision
                        </button>
                        <button
                          type="button"
                          onClick={() => saveMissingResolution(m.id, 'needs_review')}
                          className="px-3.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-medium"
                        >
                          Save as Needs Review
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMissingId(null);
                            setDecisionError(null);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {reopeningMissingId === m.id && (
                    <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2">
                      <label className="block text-xs font-medium text-amber-900 dark:text-amber-200">
                        Reason required to reopen confirmed decision:
                      </label>
                      <input
                        type="text"
                        value={reopenReasonInput}
                        onChange={(e) => {
                          setReopenReasonInput(e.target.value);
                          setDecisionError(null);
                        }}
                        placeholder="e.g., Client asked to revisit payment provider options..."
                        className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#242868] text-sm text-slate-900 dark:text-slate-100"
                      />
                      {decisionError && (
                        <p className="text-xs text-[#D91B73] dark:text-pink-400">{decisionError}</p>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleConfirmReopen(m.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#D91B73] text-white text-xs font-medium"
                        >
                          Confirm Reopen
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReopeningMissingId(null);
                            setDecisionError(null);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#D9E2F5]/70 dark:border-[#3B4296]/70 text-xs">
                    <div>
                      <div className="font-medium text-slate-500 dark:text-slate-400">
                        Suggested client question
                      </div>
                      <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                        {m.suggestedQuestion}
                      </div>
                    </div>
                    <div>
                      <div className="font-medium text-slate-500 dark:text-slate-400">
                        Potential impact
                      </div>
                      <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                        {m.potentialImpact}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Extracted Constraints Table */}
      <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Extracted Constraints & Explicitly Stated Limits
          </h2>
        </div>
        <div className="divide-y divide-[#D9E2F5] dark:divide-[#3B4296]">
          {project.constraints.map((c) => (
            <div
              key={c.id}
              className="px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
            >
              <span className="font-medium text-slate-700 dark:text-slate-300">{c.label}</span>
              <span
                className={
                  /to be confirmed/i.test(c.value)
                    ? 'text-slate-500 dark:text-slate-400 italic'
                    : 'text-slate-900 dark:text-slate-100 font-medium'
                }
              >
                {c.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Add Manual Confirmed Requirement Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B6B]/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddConfirmed}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] rounded-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Add Confirmed Requirement
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#2E3480]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Requirement Title
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                >
                  <option>Pages</option>
                  <option>Features</option>
                  <option>Functional requirements</option>
                  <option>Design requirements</option>
                  <option>Technical constraints</option>
                  <option>Platform requirements</option>
                  <option>Deadlines</option>
                  <option>Budget</option>
                  <option>Client responsibilities</option>
                  <option>Deliverables</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exact Supporting Phrase from Client Request
                </label>
                <input
                  type="text"
                  required
                  value={newPhrase}
                  onChange={(e) => {
                    setNewPhrase(e.target.value);
                    setAddError(null);
                  }}
                  placeholder="Quote exact phrase from request..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm font-mono text-slate-900 dark:text-slate-100"
                />
                {addError && (
                  <p className="mt-1.5 text-xs text-[#D91B73] dark:text-pink-400">{addError}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-xs font-medium hover:from-[#BE1563] hover:to-[#DC491B]"
              >
                Add Requirement
              </button>
            </div>
          </form>
        </div>
      )}

      <EvidenceModal
        originalRequest={project.originalRequest}
        target={evidenceTarget}
        onClose={() => setEvidenceTarget(null)}
      />
    </div>
  );
};
