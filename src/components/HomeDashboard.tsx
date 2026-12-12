import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  FolderOpen,
  GitCompare,
  HelpCircle,
  Layers,
  MessageSquare,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import React from 'react';
import { isDecisionConfirmed } from '../ai/questionAndDecisionEngine';
import { DEMO_REQUESTS } from '../data/demoRequests';
import { ProjectRecord, ProjectStatus, ProjectWorkspaceSection } from '../types/briefready';

interface HomeDashboardProps {
  userName: string;
  projects: ProjectRecord[];
  onCreateNew: () => void;
  onLoadDemoAndAnalyze: (demoId: string) => void;
  onOpenProject: (projectId: string, section?: ProjectWorkspaceSection) => void;
  onOpenProjectsList: (statusFilter?: string) => void;
}

const STATUS_BADGE: Record<ProjectStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'Clarification Needed':
    'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'Ready for Review':
    'bg-blue-100 text-[#155EEF] dark:bg-blue-900/40 dark:text-blue-300',
  Approved: 'bg-cyan-100 text-[#0891B2] dark:bg-cyan-900/40 dark:text-cyan-300',
};

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  userName,
  projects,
  onCreateNew,
  onLoadDemoAndAnalyze,
  onOpenProject,
  onOpenProjectsList,
}) => {
  const userProjects = projects.filter((p) => !p.isDemo);
  const savedCount = userProjects.filter((p) => !p.ephemeral).length;
  const draftCount = userProjects.filter((p) => p.ephemeral).length;
  const totalConfirmed = userProjects.reduce(
    (acc, p) => acc + (p.confirmedRequirements?.length ?? 0),
    0
  );
  const totalPendingDecisions = userProjects.reduce(
    (acc, p) =>
      acc +
      (p.missingDecisions ?? []).filter((m) => !isDecisionConfirmed(m.resolutionStatus)).length,
    0
  );
  const totalUnclearPending = userProjects.reduce(
    (acc, p) =>
      acc +
      (p.unclearRequirements ?? []).filter((u) => !isDecisionConfirmed(u.resolutionStatus)).length,
    0
  );
  const totalHighRisks = userProjects.reduce(
    (acc, p) => acc + (p.risks ?? []).filter((r) => r.severity === 'high').length,
    0
  );
  const readyForReviewCount = userProjects.filter(
    (p) => p.status === 'Ready for Review' || p.status === 'Approved'
  ).length;

  const pipelineCounts = {
    Draft: userProjects.filter((p) => p.status === 'Draft').length,
    'Clarification Needed': userProjects.filter((p) => p.status === 'Clarification Needed').length,
    'Ready for Review': userProjects.filter((p) => p.status === 'Ready for Review').length,
    Approved: userProjects.filter((p) => p.status === 'Approved').length,
  };

  const totalDeliverables = userProjects.reduce(
    (acc, p) =>
      acc +
      (p.deliverables ?? []).filter((d) => d.confirmationStatus === 'confirmed').length,
    0
  );
  const completedDeliverables = userProjects.reduce(
    (acc, p) =>
      acc +
      (p.deliverables ?? []).filter(
        (d) => d.confirmationStatus === 'confirmed' && d.completed
      ).length,
    0
  );

  const avgReadiness =
    userProjects.length > 0
      ? Math.round(
          userProjects.reduce((acc, p) => acc + (p.readiness?.overallScore ?? 0), 0) /
            userProjects.length
        )
      : null;

  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 6);

  const attentionQueue = userProjects
    .map((p) => {
      const p1Blockers = (p.missingDecisions ?? []).filter(
        (m) => m.priority === 'critical' && !isDecisionConfirmed(m.resolutionStatus)
      ).length;
      const openUnclear = (p.unclearRequirements ?? []).filter(
        (u) => !isDecisionConfirmed(u.resolutionStatus)
      ).length;
      const highRisks = (p.risks ?? []).filter((r) => r.severity === 'high').length;
      return { project: p, p1Blockers, openUnclear, highRisks };
    })
    .filter((item) => item.p1Blockers > 0 || item.openUnclear > 0 || item.highRisks > 0)
    .sort((a, b) => b.p1Blockers - a.p1Blockers || b.highRisks - a.highRisks)
    .slice(0, 4);

  const workspaceSubtitle =
    userProjects.length === 0
      ? 'Saved briefs in workspace'
      : savedCount > 0 && draftCount > 0
        ? `${savedCount} saved · ${draftCount} session`
        : draftCount > 0
          ? 'Session drafts (unsaved)'
          : 'Saved briefs in workspace';

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Electric Blue -> Violet -> Magenta -> Sunset Coral Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0638D8] via-[#6D28D9] to-[#E1386C] text-white p-5 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 shadow-md">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome back, {userName}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-white/90">
            Turn unclear project requests into clear, actionable project briefs in your private workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {userProjects.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenProjectsList('all')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4" />
              Manage Orders
            </button>
          )}
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 rounded-lg bg-white text-[#0638D8] text-sm font-semibold hover:bg-blue-50 transition-colors shadow-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#D91B73]" />
            Create New Brief
          </button>
        </div>
      </div>

      {/* Empty-state honest notice + responsive demo presets when no projects exist */}
      {userProjects.length === 0 && (
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No saved projects in your account yet
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Your personal workspace metrics start at zero until you analyse a client request. Load a sample request below or paste your own.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            {DEMO_REQUESTS.map((demo) => (
              <button
                key={demo.id}
                type="button"
                onClick={() => onLoadDemoAndAnalyze(demo.id)}
                className="p-3 rounded-lg border border-[#155EEF]/25 dark:border-blue-700/60 bg-[#F3F6FE] dark:bg-[#2D337D] hover:border-[#155EEF] dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-left transition-colors space-y-1"
              >
                <div className="text-xs font-semibold text-[#155EEF] dark:text-blue-300 leading-snug">
                  {demo.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {demo.highlights}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Dashboard Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Projects Analysed
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#155EEF] dark:text-blue-400">
            {userProjects.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {workspaceSubtitle}
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Confirmed Requirements
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#0891B2] dark:text-cyan-400">
            {totalConfirmed}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Evidence-linked items
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Open Clarifications
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#D97706] dark:text-amber-400">
            {totalPendingDecisions}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {totalUnclearPending > 0
              ? `+ ${totalUnclearPending} unclear terms`
              : 'Awaiting client input'}
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            High-Impact Risks
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#D91B73] dark:text-pink-400">
            {totalHighRisks}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Scope Creep Radar alerts
          </div>
        </div>

        <div className="col-span-2 sm:col-span-2 xl:col-span-1 p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ready &amp; Approved
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#7C3AED] dark:text-violet-400">
            {readyForReviewCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {avgReadiness !== null
              ? `Avg clarity ${avgReadiness}/100 · ${completedDeliverables}/${totalDeliverables} deliv.`
              : 'No clarity score yet'}
          </div>
        </div>
      </div>

      {/* Order & Brief Pipeline Overview */}
      {userProjects.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#155EEF] dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Brief &amp; Order Workflow Pipeline
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenProjectsList('all')}
              className="text-xs font-semibold text-[#155EEF] dark:text-blue-400 hover:underline self-start sm:self-auto"
            >
              Open Order Manager →
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {(
              [
                {
                  status: 'Clarification Needed',
                  count: pipelineCounts['Clarification Needed'],
                  desc: 'Open blockers or vague wording',
                  accent: 'border-amber-300/80 dark:border-amber-700/60 text-[#D97706] dark:text-amber-400',
                },
                {
                  status: 'Ready for Review',
                  count: pipelineCounts['Ready for Review'],
                  desc: 'Ready for team or client review',
                  accent: 'border-blue-300/80 dark:border-blue-700/60 text-[#155EEF] dark:text-blue-400',
                },
                {
                  status: 'Approved',
                  count: pipelineCounts.Approved,
                  desc: 'Client-approved scope baseline',
                  accent: 'border-cyan-300/80 dark:border-cyan-700/60 text-[#0891B2] dark:text-cyan-400',
                },
                {
                  status: 'Draft',
                  count: pipelineCounts.Draft,
                  desc: 'Initial drafts in preparation',
                  accent: 'border-slate-300/80 dark:border-slate-600/60 text-slate-700 dark:text-slate-300',
                },
              ] as const
            ).map((stage) => (
              <button
                key={stage.status}
                type="button"
                onClick={() => onOpenProjectsList(stage.status)}
                className={`p-3.5 rounded-xl border bg-[#F3F6FE]/70 dark:bg-[#1A1D4D]/70 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] text-left transition-colors ${stage.accent}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{stage.status}</span>
                  <span className="text-lg font-bold font-mono tabular-nums">{stage.count}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {stage.desc}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Split: Recent Projects + Quick Actions & Attention Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Briefs &amp; Client Requests
            </h2>
            <button
              type="button"
              onClick={() => onOpenProjectsList('all')}
              className="text-xs font-semibold text-[#155EEF] dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View All ({projects.length})
            </button>
          </div>

          {recentProjects.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No projects in your current workspace yet. Paste a client message or pick a sample request above to generate your first brief.
              </p>
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all"
              >
                Analyse First Request
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F5] dark:divide-[#3B4296]">
              {recentProjects.map((p) => {
                const pendingDecs = (p.missingDecisions ?? []).filter(
                  (m) => !isDecisionConfirmed(m.resolutionStatus)
                ).length;
                const confirmedDelivs = (p.deliverables ?? []).filter(
                  (d) => d.confirmationStatus === 'confirmed'
                );
                const doneDelivs = confirmedDelivs.filter((d) => d.completed).length;

                return (
                  <div
                    key={p.id}
                    className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F3F6FE]/60 dark:hover:bg-[#2E3480]/50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProject(p.id, 'review')}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {p.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${STATUS_BADGE[p.status]}`}
                        >
                          {p.status}
                        </span>
                        {p.ephemeral && (
                          <span className="text-[11px] font-medium text-[#D91B73] dark:text-pink-400">
                            Session Draft
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{p.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>v{p.currentVersion}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Updated {new Date(p.updatedAt).toLocaleDateString()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {pendingDecs} open decision{pendingDecs === 1 ? '' : 's'}
                        </span>
                        {confirmedDelivs.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              Deliverables {doneDelivs}/{confirmedDelivs.length}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="text-sm font-bold font-mono tabular-nums text-[#155EEF] dark:text-blue-400">
                          {p.readiness?.overallScore ?? 0}/100
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {p.readiness?.bandLabel || 'Needs clarification'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id, 'questions')}
                          title="Open clarification questions"
                          className="px-2.5 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#242868]"
                        >
                          Questions
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id, 'review')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#155EEF]/10 text-[#155EEF] dark:text-blue-300 text-xs font-semibold hover:bg-[#155EEF]/20"
                        >
                          Open
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-6">
          {attentionQueue.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#D91B73] dark:text-pink-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Attention Queue
                </h2>
              </div>
              <div className="space-y-2.5">
                {attentionQueue.map(({ project, p1Blockers, openUnclear, highRisks }) => (
                  <div
                    key={project.id}
                    className="p-3 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {project.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {p1Blockers > 0 && (
                        <span className="text-[#D91B73] dark:text-pink-400 font-semibold">
                          {p1Blockers} P1 Blocker{p1Blockers > 1 ? 's' : ''}
                        </span>
                      )}
                      {openUnclear > 0 && (
                        <span className="text-[#D97706] dark:text-amber-400 font-medium">
                          {openUnclear} Unclear
                        </span>
                      )}
                      {highRisks > 0 && (
                        <span className="text-rose-600 dark:text-rose-400 font-medium inline-flex items-center gap-0.5">
                          <ShieldAlert className="w-3 h-3" />
                          {highRisks} High Risk
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id, 'questions')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#155EEF]"
                      >
                        <MessageSquare className="w-3 h-3 text-[#155EEF]" />
                        Resolve Q&amp;A
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id, 'approval')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#0891B2]"
                      >
                        <FileCheck2 className="w-3 h-3 text-[#0891B2]" />
                        Approval
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Quick Actions
            </h2>
            <div className="space-y-2">
              <button
                type="button"
                onClick={onCreateNew}
                className="w-full px-4 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-[#D91B73] dark:text-pink-400" />
                  New Analysis
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onOpenProjectsList('all')}
                className="w-full px-4 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <FolderOpen className="w-4 h-4 text-[#155EEF] dark:text-blue-400" />
                  Manage Saved Projects
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (recentProjects[0]) onOpenProject(recentProjects[0].id, 'compare');
                  else onCreateNew();
                }}
                className="w-full px-4 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors text-left"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <GitCompare className="w-4 h-4 text-[#7C3AED] dark:text-violet-400 shrink-0" />
                  <span className="truncate">
                    {recentProjects[0] ? 'Compare Project Versions' : 'Compare Versions (Analyse First)'}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (recentProjects[0]) onOpenProject(recentProjects[0].id, 'questions');
                  else onCreateNew();
                }}
                className="w-full px-4 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors text-left"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <HelpCircle className="w-4 h-4 text-[#EA580C] dark:text-orange-400 shrink-0" />
                  <span className="truncate">
                    {recentProjects[0] ? 'Open Pending Questions' : 'Client Questions (Analyse First)'}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              How BriefReady Works
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              BriefReady never turns an assumption into a confirmed requirement. Every extracted item is verified against your original client message:
            </p>
            <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0891B2] shrink-0 mt-0.5" />
                <span>Confirmed items link verbatim to original phrases.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>Vague wording is isolated with targeted client questions.</span>
              </li>
              <li className="flex items-start gap-2">
                <HelpCircle className="w-4 h-4 text-[#D91B73] shrink-0 mt-0.5" />
                <span>Missing decisions are scored separately before build starts.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
