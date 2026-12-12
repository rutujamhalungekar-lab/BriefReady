import {
  Check,
  Copy,
  Download,
  Edit3,
  FileCheck2,
  GitCompare,
  History,
  RefreshCw,
  Save,
  Share2,
} from 'lucide-react';
import React, { useState } from 'react';
import { compareProjectRequests } from '../ai/aiService';
import {
  formatDecisionStatusLabel,
  isDecisionConfirmed,
} from '../ai/questionAndDecisionEngine';
import {
  AppSettings,
  ProjectBriefDocument,
  ProjectRecord,
  ScopeComparisonResult,
} from '../types/briefready';
import {
  copyTextToClipboard,
  exportProjectBriefPdf,
  formatBriefAsPlainText,
  shareDocument,
} from '../utils/exportHelpers';

export const ProjectBriefEditorView: React.FC<{
  project: ProjectRecord;
  settings: AppSettings;
  onUpdateProject: (updated: ProjectRecord) => void;
  onRegenerateBrief: () => void;
  isRegenerating: boolean;
}> = ({ project, settings, onUpdateProject, onRegenerateBrief, isRegenerating }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ProjectBriefDocument>(project.brief);
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  React.useEffect(() => {
    if (!isEditing) {
      setDraft(project.brief);
    }
  }, [project.id, project.brief, isEditing]);

  const handleSave = () => {
    onUpdateProject({
      ...project,
      name: draft.projectTitle || project.name,
      brief: {
        ...draft,
        lastEditedAt: new Date().toISOString(),
        hasUserEdits: true,
      },
      updatedAt: new Date().toISOString(),
    });
    setIsEditing(false);
  };

  const handleCopy = async () => {
    await copyTextToClipboard(
      formatBriefAsPlainText(project, settings.includeDisclaimerInExports)
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    const res = await shareDocument(
      draft.projectTitle,
      formatBriefAsPlainText(project, settings.includeDisclaimerInExports)
    );
    setShareNote(
      res === 'shared'
        ? 'Shared via system dialog.'
        : res === 'copied'
          ? 'Brief copied for sharing.'
          : 'Unable to share.'
    );
    setTimeout(() => setShareNote(null), 2500);
  };

  const handleRegenerateClick = () => {
    if (project.brief.hasUserEdits) {
      setConfirmOverwrite(true);
    } else {
      onRegenerateBrief();
    }
  };

  const renderListField = (label: string, key: keyof ProjectBriefDocument) => {
    const list = (draft[key] as string[]) || [];
    return (
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
        {isEditing ? (
          <textarea
            rows={Math.max(2, list.length)}
            value={list.join('\n')}
            onChange={(e) =>
              setDraft({
                ...draft,
                [key]: e.target.value.split('\n').filter((line) => line.trim() !== ''),
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm"
          />
        ) : list.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 italic">To be confirmed.</p>
        ) : (
          <ul className="list-disc pl-5 space-y-1 text-sm text-slate-800 dark:text-slate-200">
            {list.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const renderTextField = (label: string, key: keyof ProjectBriefDocument, multiline = false) => {
    const val = String(draft[key] || '');
    return (
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
        {isEditing ? (
          multiline ? (
            <textarea
              rows={3}
              value={val}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm"
            />
          ) : (
            <input
              type="text"
              value={val}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm"
            />
          )
        ) : (
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{val}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="text-[#D91B73] dark:text-pink-400">
              {project.status === 'Approved'
                ? 'CLIENT-APPROVED BRIEF'
                : 'DRAFT, NEEDS HUMAN REVIEW (NOT CLIENT-APPROVED)'}
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-[#155EEF] dark:text-blue-400">
              {project.aiProviderUsed}
            </span>
          </div>
          <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-slate-100">
            Editable Project Brief (23 Sections)
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Includes only confirmed requirements in agreed scope. Unconfirmed items remain marked &ldquo;To be confirmed.&rdquo;
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isEditing ? (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9]"
            >
              <Save className="w-3.5 h-3.5" />
              Save Brief
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#0891B2]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() =>
              exportProjectBriefPdf(project, {
                includeEvidence: settings.includeEvidenceInPdf,
                includeDisclaimer: settings.includeDisclaimerInExports,
                mode: 'brief',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>
          <button
            type="button"
            onClick={handleRegenerateClick}
            disabled={isRegenerating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
            Regenerate Draft
          </button>
        </div>
      </div>

      {shareNote && (
        <div className="text-xs text-[#0891B2] dark:text-cyan-400">{shareNote}</div>
      )}

      {confirmOverwrite && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <span>
            You have manual edits in this brief. Regenerating will replace the brief sections with a fresh AI draft. Continue?
          </span>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setConfirmOverwrite(false);
                onRegenerateBrief();
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-medium"
            >
              Overwrite Brief Draft
            </button>
            <button
              type="button"
              onClick={() => setConfirmOverwrite(false)}
              className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 font-medium"
            >
              Keep My Edits
            </button>
          </div>
        </div>
      )}

      <div className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {renderTextField('01. Project Title', 'projectTitle')}
          {renderTextField('05. Target Audience', 'targetAudience')}
        </div>
        {renderTextField('02. Project Overview', 'projectOverview', true)}
        {renderTextField('03. Problem Statement', 'problemStatement', true)}
        {renderTextField('04. Project Objectives', 'projectObjective', true)}

        <div className="pt-4 border-t border-[#D9E2F5] dark:border-[#3B4296] grid grid-cols-1 md:grid-cols-2 gap-6">
          {renderListField('06. Scope Included (Confirmed Scope)', 'confirmedScope')}
          {renderListField('07. Confirmed Functional Requirements', 'functionalRequirements')}
          {renderListField('08. Non-Functional Requirements', 'nonFunctionalRequirements')}
          {renderListField('09. Design Requirements', 'designRequirements')}
          {renderListField('10. Technical Requirements', 'technicalRequirements')}
          {renderListField('11. Deliverables', 'deliverables')}
        </div>

        <div className="pt-4 border-t border-[#D9E2F5] dark:border-[#3B4296] grid grid-cols-1 md:grid-cols-3 gap-6">
          {renderTextField('12. Content Responsibilities', 'contentResponsibilities', true)}
          {renderTextField('13. Client Responsibilities', 'clientResponsibilities', true)}
          {renderTextField('14. Developer Responsibilities', 'developerResponsibilities', true)}
        </div>

        <div className="pt-4 border-t border-[#D9E2F5] dark:border-[#3B4296] grid grid-cols-1 md:grid-cols-2 gap-6">
          {renderListField('15. Project Constraints', 'projectConstraints')}
          <div className="space-y-4">
            {renderTextField('16. Deadline', 'deadline')}
            {renderTextField('17. Budget', 'budget')}
          </div>
        </div>

        <div className="pt-4 border-t border-[#D9E2F5] dark:border-[#3B4296] grid grid-cols-1 md:grid-cols-2 gap-6">
          {renderListField('18. Scope Excluded', 'exclusions')}
          {renderListField('19. Pending Decisions', 'pendingDecisions')}
          {renderListField('20. Assumptions Requiring Approval', 'assumptionsRequiringApproval')}
          {renderListField('21. Risks & Dependencies', 'risksAndDependencies')}
          {renderListField('22. Acceptance Criteria (Definition of Done)', 'definitionOfDone')}
          {renderListField('23. Final Clarification Checklist', 'finalClarificationChecklist')}
        </div>
      </div>
    </div>
  );
};

export const ScopeChangeDetectorView: React.FC<{
  project: ProjectRecord;
  settings: AppSettings;
  onAcceptUpdatedRequest: (updatedRequest: string, comparison: ScopeComparisonResult) => Promise<void> | void;
  isRegenerating?: boolean;
}> = ({ project, settings, onAcceptUpdatedRequest, isRegenerating = false }) => {
  const [selectedBaseVersionNum, setSelectedBaseVersionNum] = useState<number>(project.currentVersion);
  const [updatedText, setUpdatedText] = useState(project.originalRequest);
  const [comparison, setComparison] = useState<ScopeComparisonResult | null>(
    project.lastComparison || null
  );
  const [isComparing, setIsComparing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [inspectingVersionNum, setInspectingVersionNum] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    setSelectedBaseVersionNum(project.currentVersion);
    setUpdatedText(project.originalRequest);
    setComparison(project.lastComparison || null);
    setInspectingVersionNum(null);
    setIsApplying(false);
    setError(null);
  }, [project.id, project.currentVersion, project.lastComparison]);

  const selectedBaseVersion = project.versions.find(
    (v) => v.versionNumber === selectedBaseVersionNum
  );
  const baseRequestText = selectedBaseVersion?.requestSnapshot || project.originalRequest;

  const handleCompare = async (
    overrideProvider?: AppSettings['aiProvider'],
    overrideBaseText?: string,
    overrideTargetText?: string
  ) => {
    const sourceText = overrideBaseText ?? baseRequestText;
    const targetText = overrideTargetText ?? updatedText;
    if (!targetText.trim()) {
      setError('Updated request text cannot be empty.');
      return;
    }
    setError(null);
    setIsComparing(true);
    try {
      const res = await compareProjectRequests({
        originalRequest: sourceText,
        updatedRequest: targetText,
        provider: overrideProvider ?? settings.aiProvider,
        openaiModel: settings.openaiModel,
        geminiModel: settings.geminiModel,
      });
      setComparison(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Comparison failed.');
    } finally {
      setIsComparing(false);
    }
  };

  const handleAccept = async () => {
    if (!comparison || isApplying || isRegenerating) return;
    setIsApplying(true);
    try {
      await onAcceptUpdatedRequest(updatedText, comparison);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div className="flex items-center gap-2 text-xs font-medium text-[#7C3AED] dark:text-violet-400">
          <GitCompare className="w-4 h-4" />
          <span>Scope Change Detector &amp; Version History</span>
        </div>
        <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
          Compare Updated Request or Saved Versions
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Distinguishes explicit scope changes from potential consequences. Saved versions remain preserved and briefs are never modified silently without your confirmation.
        </p>
      </div>

      {/* Side-by-side input */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="baseline-version-select"
              className="text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Baseline Snapshot
            </label>
            <select
              id="baseline-version-select"
              value={selectedBaseVersionNum}
              onChange={(e) => setSelectedBaseVersionNum(Number(e.target.value))}
              className="px-2.5 py-1 rounded-md border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-xs font-mono text-slate-800 dark:text-slate-100"
            >
              {project.versions.map((v) => (
                <option key={v.versionId} value={v.versionNumber}>
                  Version {v.versionNumber}
                  {v.versionNumber === project.currentVersion ? ' (Current)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="p-3.5 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap min-h-[160px]">
            {baseRequestText}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="updated-request-input"
              className="text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Updated / Target Client Request
            </label>
            <button
              type="button"
              onClick={() =>
                setUpdatedText(
                  `${project.originalRequest}\nAlso add user accounts, order history, and a loyalty points dashboard.`
                )
              }
              className="text-xs text-[#155EEF] dark:text-blue-400 hover:underline"
            >
              Try Sample Scope Expansion
            </button>
          </div>
          <textarea
            id="updated-request-input"
            rows={7}
            value={updatedText}
            onChange={(e) => setUpdatedText(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 space-y-2 text-xs text-pink-700 dark:text-pink-300"
        >
          <div>{error}</div>
          {settings.aiProvider !== 'mock' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isComparing}
                onClick={() => handleCompare('gemini')}
                className="px-3 py-1 rounded-md bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white font-medium hover:opacity-95"
              >
                Retry with Gemini Flash
              </button>
              <button
                type="button"
                disabled={isComparing}
                onClick={() => handleCompare('mock')}
                className="px-3 py-1 rounded-md border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-slate-800 dark:text-slate-100 font-medium hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
              >
                Compare with Offline Demonstration AI
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => handleCompare()}
          disabled={isComparing || isApplying || isRegenerating}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-sm font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] disabled:opacity-50"
        >
          <GitCompare className="w-4 h-4" />
          {isComparing ? 'Comparing Versions...' : 'Analyse Scope Differences'}
        </button>

        {comparison && !comparison.accepted && (
          <button
            type="button"
            disabled={isApplying || isRegenerating || isComparing}
            onClick={handleAccept}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-medium hover:from-[#BE1563] hover:to-[#DC491B] disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {isApplying || isRegenerating
              ? `Creating Version ${project.currentVersion + 1}...`
              : `Accept Changes & Create Version ${project.currentVersion + 1}`}
          </button>
        )}
      </div>

      {comparison && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#D9E2F5] dark:border-[#3B4296]">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Comparison Summary: {comparison.summary}
            </h3>
            <span className="text-xs font-mono text-slate-500">
              {new Date(comparison.comparedAt).toLocaleTimeString()}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs font-semibold text-[#0891B2] dark:text-cyan-400 mb-1.5">
                Newly Added Requirements
              </div>
              {comparison.newlyAdded.length === 0 ? (
                <p className="text-xs text-slate-500">None detected.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800 dark:text-slate-200">
                  {comparison.newlyAdded.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="text-xs font-semibold text-[#D91B73] dark:text-pink-400 mb-1.5">
                Removed Requirements
              </div>
              {comparison.removed.length === 0 ? (
                <p className="text-xs text-slate-500">None detected.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800 dark:text-slate-200">
                  {comparison.removed.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="text-xs font-semibold text-[#D97706] dark:text-amber-400 mb-1.5">
                Modified Requirements
              </div>
              {comparison.modified.length === 0 ? (
                <p className="text-xs text-slate-500">None detected.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800 dark:text-slate-200">
                  {comparison.modified.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[#D9E2F5]/70 dark:border-[#3B4296] text-xs">
            <div>
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Deadline Change:{' '}
              </span>
              <span className="text-slate-800 dark:text-slate-200">
                {comparison.changedDeadline}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Budget Change:{' '}
              </span>
              <span className="text-slate-800 dark:text-slate-200">
                {comparison.changedBudget}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Responsibilities:{' '}
              </span>
              <span className="text-slate-800 dark:text-slate-200">
                {comparison.changedResponsibilities}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#D9E2F5]/70 dark:border-[#3B4296] text-xs">
            <div>
              <div className="font-semibold text-[#D97706] dark:text-amber-400 mb-1">
                Newly Introduced Ambiguities & Missing Decisions
              </div>
              {[...comparison.newAmbiguities, ...comparison.newMissingDecisions].length === 0 ? (
                <p className="text-slate-500">None detected.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {[...comparison.newAmbiguities, ...comparison.newMissingDecisions].map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <div className="font-semibold text-[#155EEF] dark:text-blue-400 mb-1">
                Potential Impact (Requires Review)
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                {comparison.potentialImpacts.map((imp, i) => (
                  <li key={i}>{imp}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Version History */}
      <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Version History ({project.versions.length})
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select any snapshot to inspect or compare against current
          </span>
        </div>
        <div className="divide-y divide-[#D9E2F5] dark:divide-[#3B4296]">
          {[...project.versions].reverse().map((v) => {
            const isExpanded = inspectingVersionNum === v.versionNumber;
            return (
              <div key={v.versionId} className="px-6 py-3.5 space-y-2.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      Version {v.versionNumber}
                      {v.versionNumber === project.currentVersion ? ' (Current)' : ''}
                    </span>
                    <span className="mx-2 text-slate-400">·</span>
                    <span className="text-slate-700 dark:text-slate-300">{v.changeSummary}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Readiness {v.readinessScore}/100 · {new Date(v.createdAt).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setInspectingVersionNum(isExpanded ? null : v.versionNumber)
                      }
                      className="px-2.5 py-1 rounded border border-[#D9E2F5] dark:border-[#3B4296] text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
                    >
                      {isExpanded ? 'Hide Snapshot' : 'View Snapshot'}
                    </button>
                    {v.versionNumber !== project.currentVersion && (
                      <button
                        type="button"
                        disabled={isComparing}
                        onClick={() => {
                          setSelectedBaseVersionNum(v.versionNumber);
                          setUpdatedText(project.originalRequest);
                          handleCompare(undefined, v.requestSnapshot, project.originalRequest);
                        }}
                        className="px-2.5 py-1 rounded bg-[#155EEF]/10 text-[#155EEF] dark:text-blue-300 font-medium hover:bg-[#155EEF]/20"
                      >
                        Compare with Current
                      </button>
                    )}
                  </div>
                </div>
                {isExpanded && (
                  <div className="p-3.5 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
                    {(v.confirmedCount !== undefined || v.pendingCount !== undefined) && (
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Confirmed items: {v.confirmedCount ?? '-'} · Pending decisions: {v.pendingCount ?? '-'}
                      </div>
                    )}
                    <div className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                      {v.requestSnapshot}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const ClientApprovalPreviewView: React.FC<{
  project: ProjectRecord;
  settings: AppSettings;
  onEditBrief: () => void;
  onUpdateProject: (updated: ProjectRecord) => void;
}> = ({ project, settings, onEditBrief, onUpdateProject }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await copyTextToClipboard(formatBriefAsPlainText(project, true));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleApproval = () => {
    const nextStatus =
      project.status === 'Approved'
        ? project.readiness.overallScore >= 60
          ? 'Ready for Review'
          : 'Clarification Needed'
        : 'Approved';
    onUpdateProject({
      ...project,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296] no-print">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#155EEF] dark:text-blue-400">
            <FileCheck2 className="w-4 h-4" />
            <span>Client Approval Preview</span>
            <span className="text-slate-400">·</span>
            <span>{project.aiProviderUsed}</span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
            Client-Facing Scope &amp; Clarification Summary
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleApproval}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
              project.status === 'Approved'
                ? 'border border-[#0891B2] text-[#0891B2] dark:text-cyan-400 bg-cyan-50/50 dark:bg-cyan-950/30'
                : 'bg-gradient-to-r from-[#0891B2] to-[#155EEF] text-white'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            {project.status === 'Approved' ? 'Client-Approved (Click to Revert)' : 'Mark as Client-Approved'}
          </button>
          <button
            type="button"
            onClick={onEditBrief}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Edit Brief
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#0891B2]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() =>
              exportProjectBriefPdf(project, {
                includeEvidence: settings.includeEvidenceInPdf,
                includeDisclaimer: true,
                mode: 'approval',
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9]"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() =>
              shareDocument(
                `${project.brief.projectTitle} — Review Document`,
                formatBriefAsPlainText(project, true)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>
        </div>
      </div>

      {/* Document Sheet */}
      <div className="p-4 sm:p-8 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-5 border-b border-[#D9E2F5] dark:border-[#3B4296]">
          <div>
            <div
              className={`text-xs font-semibold ${
                project.status === 'Approved'
                  ? 'text-[#0891B2] dark:text-cyan-400'
                  : 'text-[#D91B73] dark:text-pink-400'
              }`}
            >
              {project.status === 'Approved'
                ? `CLIENT-APPROVED · VERSION ${project.currentVersion}`
                : `DRAFT, NEEDS HUMAN REVIEW (NOT CLIENT-APPROVED) · VERSION ${project.currentVersion}`}
            </div>
            <h3 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {project.brief.projectTitle}
            </h3>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Clarity Score: {project.readiness.overallScore}/100 ({project.readiness.bandLabel})
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Project Overview
            </h4>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {project.brief.projectOverview}
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Problem Statement
            </h4>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {project.brief.problemStatement || 'To be confirmed.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-[#0891B2] dark:text-cyan-400">
              Confirmed Deliverables &amp; Scope
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-sm text-slate-800 dark:text-slate-200">
              {project.confirmedRequirements.map((r) => (
                <li key={r.id}>{r.title}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-[#D97706] dark:text-amber-400">
              Clarification &amp; Decision Status
            </h4>
            {project.missingDecisions.length === 0 ? (
              <p className="text-sm text-slate-500">None.</p>
            ) : (
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-800 dark:text-slate-200">
                {project.missingDecisions.map((m) => (
                  <li key={m.id}>
                    {m.field} ({formatDecisionStatusLabel(m.resolutionStatus)}
                    {isDecisionConfirmed(m.resolutionStatus) && m.resolvedAnswer
                      ? `: ${m.resolvedAnswer}`
                      : ''}
                    )
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#D9E2F5] dark:border-[#3B4296] text-sm">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Client Responsibilities
            </div>
            <p className="mt-1 text-slate-800 dark:text-slate-200">
              {project.brief.clientResponsibilities}
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Developer Responsibilities
            </div>
            <p className="mt-1 text-slate-800 dark:text-slate-200">
              {project.brief.developerResponsibilities}
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Project Timeline
            </div>
            <p className="mt-1 text-slate-800 dark:text-slate-200">{project.brief.deadline}</p>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Budget
            </div>
            <p className="mt-1 text-slate-800 dark:text-slate-200">{project.brief.budget}</p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#D9E2F5] dark:border-[#3B4296] text-xs text-slate-500 dark:text-slate-400">
          Disclaimer: This preview summarizes confirmed requests and open items for discussion prior to formal commitment. Client approval is only recorded when explicitly marked above after client sign-off.
        </div>
      </div>
    </div>
  );
};
