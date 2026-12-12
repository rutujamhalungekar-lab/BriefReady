import {
  Activity,
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  FileCheck2,
  FileText,
  FolderOpen,
  Gauge,
  GitCompare,
  Home,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldAlert,
  Sparkles,
  Sun,
  UserCog,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeClientRequest,
  mergeRegeneratedProjectPreservingEdits,
  regenerateProjectQuestions,
} from './ai/aiService';
import { isDecisionConfirmed } from './ai/questionAndDecisionEngine';
import { AccountSettingsView } from './components/AccountSettingsView';
import { AuthViews } from './components/AuthViews';
import {
  ClientApprovalPreviewView,
  ProjectBriefEditorView,
  ScopeChangeDetectorView,
} from './components/BriefAndApproval';
import { BriefReadyLogo } from './components/BriefReadyLogo';
import { HomeDashboard } from './components/HomeDashboard';
import {
  ImpactAnalyzerView,
  ReadinessScoreView,
  ScopeCreepRadarView,
} from './components/IntelligencePanels';
import { OnboardingFlow } from './components/OnboardingFlow';
import { ProjectReviewDashboard } from './components/ProjectReviewDashboard';
import { ProjectsManager } from './components/ProjectsManager';
import {
  DeliverablesChecklistView,
  SmartQuestionsView,
} from './components/QuestionsAndDeliverables';
import { RequestAnalyser } from './components/RequestAnalyser';
import { SettingsPanel } from './components/SettingsPanel';
import { useAuth } from './contexts/AuthContext';
import { DEMO_REQUESTS } from './data/demoRequests';
import {
  createUserProject,
  deleteAllUserProjects,
  deleteUserProject,
  subscribeUserProjects,
  updateUserProject,
} from './storage/firestoreProjects';
import {
  clearInputDraft,
  clearUserProjectsCache,
  loadSettings,
  loadUserProjectsCache,
  saveSettings,
  saveUserProjectsCache,
} from './storage/projectStore';
import {
  AIProviderType,
  AppSettings,
  PrimaryNavTab,
  ProjectRecord,
  ProjectWorkspaceSection,
  ScopeComparisonResult,
  WorkspaceFocusTarget,
} from './types/briefready';

export default function App() {
  const { user, profile, authReady, logout, completeOnboarding, resetOnboarding } = useAuth();
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [savedProjects, setSavedProjects] = useState<ProjectRecord[]>([]);
  const [sessionDrafts, setSessionDrafts] = useState<ProjectRecord[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsStatusFilter, setProjectsStatusFilter] = useState<string>('all');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveErrorProject, setSaveErrorProject] = useState<ProjectRecord | null>(null);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const dirtyProjectIdsRef = useRef<Set<string>>(new Set());
  const writeQueueRef = useRef<Map<string, Promise<void>>>(new Map());

  const [activeNav, setActiveNav] = useState<PrimaryNavTab>('home');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [workspaceSection, setWorkspaceSection] = useState<ProjectWorkspaceSection>('review');
  const [focusTarget, setFocusTarget] = useState<WorkspaceFocusTarget | null>(null);

  const handleNavigateToTarget = (target: Omit<WorkspaceFocusTarget, 'nonce'>) => {
    setWorkspaceSection(target.section);
    setFocusTarget({ ...target, nonce: Date.now() });
  };

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStageIndex, setAnalysisStageIndex] = useState(0);
  const [analysisStageLabel, setAnalysisStageLabel] = useState('');
  const [analysisError, setAnalysisError] = useState<{
    message: string;
    fallbackAvailable?: boolean;
  } | null>(null);
  const [prefillDemoId, setPrefillDemoId] = useState<string | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<{
    message: string;
    fallbackAvailable?: boolean;
    pendingUpdate?: { updatedRequest: string; comparison: ScopeComparisonResult };
  } | null>(null);

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSettings(settings);
  }, [settings]);

  // Close profile menu on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Subscribe strictly to the authenticated user's private projects in Firestore
  // Hydrate from per-user local cache immediately so offline/unsynced edits survive refreshes
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setSavedProjects([]);
      setSessionDrafts([]);
      setActiveProjectId(null);
      setProjectsLoading(false);
      setSaveState('idle');
      setSaveErrorProject(null);
      setSaveErrorMessage(null);
      dirtyProjectIdsRef.current.clear();
      return;
    }

    const cached = loadUserProjectsCache(user.uid);
    if (cached.length > 0) {
      setSavedProjects(cached.filter((p) => !p.ephemeral));
      setSessionDrafts(cached.filter((p) => p.ephemeral));
    }

    setProjectsLoading(true);
    const unsubscribe = subscribeUserProjects(user.uid, (remoteItems) => {
      setSavedProjects((prev) => {
        const remoteIds = new Set(remoteItems.map((r) => r.id));
        const prevById = new Map(prev.map((p) => [p.id, p]));
        const merged = remoteItems.map((remote) => {
          const local = prevById.get(remote.id);
          if (
            local &&
            dirtyProjectIdsRef.current.has(remote.id) &&
            new Date(local.updatedAt).getTime() >= new Date(remote.updatedAt).getTime()
          ) {
            return local;
          }
          return remote;
        });
        // Retain locally cached saved projects that are still waiting to sync
        prev.forEach((local) => {
          if (!remoteIds.has(local.id) && dirtyProjectIdsRef.current.has(local.id)) {
            merged.push(local);
          }
        });
        return merged;
      });
      setProjectsLoading(false);
    });
    return unsubscribe;
  }, [authReady, user?.uid]);

  const projects = useMemo(() => {
    const map = new Map<string, ProjectRecord>();
    sessionDrafts.forEach((d) => map.set(d.id, d));
    savedProjects.forEach((p) => map.set(p.id, p));
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }, [savedProjects, sessionDrafts]);

  // Keep per-user local cache in sync so manual answers & session drafts are never lost
  useEffect(() => {
    if (!user?.uid) return;
    saveUserProjectsCache(user.uid, projects);
  }, [user?.uid, projects]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  const enqueueFirestoreWrite = (uid: string, project: ProjectRecord): Promise<void> => {
    const prevChain = writeQueueRef.current.get(project.id) ?? Promise.resolve();
    const nextChain = prevChain
      .catch(() => {})
      .then(async () => {
        await updateUserProject(uid, project);
      });
    writeQueueRef.current.set(project.id, nextChain);
    return nextChain;
  };

  const handleUpdateProject = async (updated: ProjectRecord) => {
    if (!user?.uid) return;
    const stamped: ProjectRecord = {
      ...updated,
      userId: user.uid,
      updatedAt: updated.updatedAt || new Date().toISOString(),
    };
    if (stamped.ephemeral) {
      setSessionDrafts((prev) => {
        const exists = prev.some((p) => p.id === stamped.id);
        return exists ? prev.map((p) => (p.id === stamped.id ? stamped : p)) : [stamped, ...prev];
      });
      setSaveState('saved');
      return;
    }

    dirtyProjectIdsRef.current.add(stamped.id);
    setSaveState('saving');
    setSaveErrorMessage(null);
    setSaveErrorProject(null);
    setSavedProjects((prev) => {
      const exists = prev.some((p) => p.id === stamped.id);
      return exists ? prev.map((p) => (p.id === stamped.id ? stamped : p)) : [stamped, ...prev];
    });

    try {
      await enqueueFirestoreWrite(user.uid, stamped);
      dirtyProjectIdsRef.current.delete(stamped.id);
      setSaveState('saved');
    } catch (err: unknown) {
      setSaveState('error');
      setSaveErrorProject(stamped);
      setSaveErrorMessage(
        err instanceof Error
          ? 'Could not sync latest edit to cloud storage (saved locally). Click Retry Save to sync.'
          : 'Cloud save failed (saved locally).'
      );
    }
  };

  const handleSaveEphemeralProject = async (project: ProjectRecord) => {
    if (!user?.uid) return;
    const saved: ProjectRecord = {
      ...project,
      userId: user.uid,
      ephemeral: false,
      updatedAt: new Date().toISOString(),
    };
    setSessionDrafts((prev) => prev.filter((p) => p.id !== saved.id));
    dirtyProjectIdsRef.current.add(saved.id);
    setSavedProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
    setSaveState('saving');
    try {
      await createUserProject(user.uid, saved);
      dirtyProjectIdsRef.current.delete(saved.id);
      setSaveState('saved');
    } catch {
      setSaveState('error');
      setSaveErrorProject(saved);
      setSaveErrorMessage('Could not sync saved project to cloud storage (kept locally).');
    }
  };

  const handleAnalyseRequest = async (params: {
    name: string;
    category: string;
    contextNotes: string;
    originalRequest: string;
    overrideProvider?: AIProviderType;
  }) => {
    if (!user?.uid) return;
    setIsAnalyzing(true);
    setAnalysisError(null);
    setAnalysisStageIndex(0);
    setAnalysisStageLabel('Reading original request...');
    try {
      const provider = params.overrideProvider ?? settings.aiProvider;
      const rawResult = await analyzeClientRequest({
        name: params.name,
        category: params.category,
        contextNotes: params.contextNotes,
        originalRequest: params.originalRequest,
        provider,
        openaiModel: settings.openaiModel,
        geminiModel: settings.geminiModel,
        autoSave: settings.autoSaveProjects,
        onStageChange: (idx, label) => {
          setAnalysisStageIndex(idx);
          setAnalysisStageLabel(label);
        },
      });
      const result: ProjectRecord = {
        ...rawResult,
        userId: user.uid,
      };
      clearInputDraft();
      if (result.ephemeral) {
        setSessionDrafts((prev) => [result, ...prev]);
      } else {
        await createUserProject(user.uid, result);
      }
      setActiveProjectId(result.id);
      setWorkspaceSection('review');
      setActiveNav('intelligence');
    } catch (err: unknown) {
      const e = err as Error & { fallbackAvailable?: boolean };
      setAnalysisError({
        message: e.message || 'Analysis failed.',
        fallbackAvailable: e.fallbackAvailable ?? true,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadDemoAndAnalyze = (demoId: string) => {
    const demo = DEMO_REQUESTS.find((d) => d.id === demoId);
    if (!demo) return;
    setPrefillDemoId(demoId);
    setActiveNav('analyse');
  };

  const handleRegenerateProject = async (overrideProvider?: AIProviderType) => {
    if (!activeProject || !user?.uid) return;
    setIsRegenerating(true);
    setWorkspaceError(null);
    try {
      const fresh = await analyzeClientRequest({
        name: activeProject.name,
        category: activeProject.category,
        contextNotes: activeProject.contextNotes,
        originalRequest: activeProject.originalRequest,
        provider: overrideProvider ?? settings.aiProvider,
        openaiModel: settings.openaiModel,
        geminiModel: settings.geminiModel,
        autoSave: !activeProject.ephemeral,
      });
      const merged = mergeRegeneratedProjectPreservingEdits(activeProject, fresh);
      await handleUpdateProject({ ...merged, userId: user.uid });
    } catch (err: unknown) {
      const e = err as Error & { fallbackAvailable?: boolean };
      setWorkspaceError({
        message: e?.message || 'Live AI re-analysis could not be completed.',
        fallbackAvailable: e?.fallbackAvailable ?? true,
      });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRegenerateQuestions = async (overrideProvider?: AIProviderType) => {
    if (!activeProject || !user?.uid) return;
    setIsRegenerating(true);
    setWorkspaceError(null);
    try {
      const updated = await regenerateProjectQuestions({
        project: activeProject,
        provider: overrideProvider ?? settings.aiProvider,
        openaiModel: settings.openaiModel,
        geminiModel: settings.geminiModel,
      });
      await handleUpdateProject({ ...updated, userId: user.uid });
    } catch (err: unknown) {
      const e = err as Error & { fallbackAvailable?: boolean };
      setWorkspaceError({
        message: e?.message || 'Question regeneration could not be completed.',
        fallbackAvailable: e?.fallbackAvailable ?? true,
      });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleAcceptUpdatedRequest = async (
    updatedRequest: string,
    comparison: ScopeComparisonResult,
    overrideProvider?: AIProviderType
  ) => {
    if (!activeProject || !user?.uid) return;
    setIsRegenerating(true);
    setWorkspaceError(null);
    try {
      const fresh = await analyzeClientRequest({
        name: activeProject.name,
        category: activeProject.category,
        contextNotes: activeProject.contextNotes,
        originalRequest: updatedRequest,
        provider: overrideProvider ?? settings.aiProvider,
        openaiModel: settings.openaiModel,
        geminiModel: settings.geminiModel,
        autoSave: !activeProject.ephemeral,
      });
      const nextVerNumber = activeProject.currentVersion + 1;
      const now = new Date().toISOString();
      const merged = mergeRegeneratedProjectPreservingEdits(activeProject, fresh);
      const updatedProject: ProjectRecord = {
        ...merged,
        userId: user.uid,
        originalRequest: updatedRequest,
        currentVersion: nextVerNumber,
        updatedAt: now,
        lastComparison: { ...comparison, accepted: true },
        versions: [
          ...activeProject.versions,
          {
            versionId: `ver-${Date.now().toString(36)}`,
            versionNumber: nextVerNumber,
            requestSnapshot: updatedRequest,
            changeSummary: comparison.summary,
            createdAt: now,
            readinessScore: merged.readiness.overallScore,
            briefTitle: merged.brief.projectTitle,
            confirmedCount: merged.confirmedRequirements.length,
            pendingCount: merged.missingDecisions.filter(
              (m) => !isDecisionConfirmed(m.resolutionStatus)
            ).length,
          },
        ],
      };
      await handleUpdateProject(updatedProject);
    } catch (err: unknown) {
      const e = err as Error & { fallbackAvailable?: boolean };
      setWorkspaceError({
        message: e?.message || 'Could not apply updated client request.',
        fallbackAvailable: e?.fallbackAvailable ?? true,
        pendingUpdate: { updatedRequest, comparison },
      });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleDuplicateProject = async (id: string) => {
    if (!user?.uid) return;
    const src = projects.find((p) => p.id === id);
    if (!src) return;
    const now = new Date().toISOString();
    const copy: ProjectRecord = {
      ...src,
      id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      userId: user.uid,
      name: `${src.name.slice(0, 190)} (Copy)`,
      ephemeral: false,
      createdAt: now,
      updatedAt: now,
    };
    await createUserProject(user.uid, copy);
  };

  const handleDeleteProject = async (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    dirtyProjectIdsRef.current.delete(id);
    if (target.ephemeral) {
      setSessionDrafts((prev) => prev.filter((p) => p.id !== id));
    } else {
      setSavedProjects((prev) => prev.filter((p) => p.id !== id));
      await deleteUserProject(id);
    }
    if (activeProjectId === id) {
      setActiveProjectId(null);
    }
  };

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    setActiveNav('home');
    setActiveProjectId(null);
    setSessionDrafts([]);
    setSavedProjects([]);
    setSaveState('idle');
    setSaveErrorProject(null);
    setSaveErrorMessage(null);
    dirtyProjectIdsRef.current.clear();
    await logout();
  };

  // 1. Wait for Firebase Auth session initialization before rendering private routes
  if (!authReady) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0638D8] via-[#4C1D95] to-[#D91B73] flex items-center justify-center p-6 text-white">
        <div className="flex flex-col items-center gap-4 text-center">
          <BriefReadyLogo size={48} />
          <div className="flex items-center gap-2 text-sm font-medium text-white/90">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Securing your BriefReady session...</span>
          </div>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated Gate: redirect / show Login, Sign Up, and Forgot Password views
  if (!user) {
    return (
      <AuthViews
        theme={settings.theme}
        onToggleTheme={() =>
          setSettings((s) => ({ ...s, theme: s.theme === 'light' ? 'dark' : 'light' }))
        }
      />
    );
  }

  // 3. First-run Onboarding after authenticated sign-in (per-user in Firestore + localStorage fallback)
  if (!profile?.onboardingCompleted) {
    return (
      <OnboardingFlow
        onComplete={async () => {
          await completeOnboarding();
          setActiveNav('home');
        }}
      />
    );
  }

  const displayName = profile?.fullName || user.displayName || user.email?.split('@')[0] || 'User';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const PRIMARY_NAV: Array<{
    id: PrimaryNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'projects', label: 'Projects', icon: FolderOpen },
    { id: 'analyse', label: 'Analyse', icon: Sparkles },
    { id: 'intelligence', label: 'Intelligence', icon: ShieldAlert },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
    { id: 'account', label: 'Account', icon: UserCog },
  ];

  const WORKSPACE_SECTIONS: Array<{
    id: ProjectWorkspaceSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'review', label: 'Review', icon: FileText },
    { id: 'radar', label: 'Scope Radar', icon: ShieldAlert },
    { id: 'impact', label: 'Impact', icon: Activity },
    { id: 'readiness', label: 'Readiness', icon: Gauge },
    { id: 'questions', label: 'Questions', icon: MessageSquare },
    { id: 'brief', label: 'Project Brief', icon: FileText },
    { id: 'deliverables', label: 'Deliverables', icon: CheckSquare },
    { id: 'compare', label: 'Scope Compare', icon: GitCompare },
    { id: 'approval', label: 'Client Approval', icon: FileCheck2 },
  ];

  return (
    <div className="min-h-screen bg-[#F3F6FE] dark:bg-[#1A1D4D] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Electric Royal Blue -> Vivid Violet Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-gradient-to-b from-[#0638D8] via-[#3A23BA] to-[#6D28D9] dark:from-[#1B2280] dark:via-[#2D1D82] dark:to-[#4C1D95] text-white border-r border-white/15 no-print">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-white/15 shrink-0">
          <BriefReadyLogo size={28} />
          <span className="font-display text-lg font-bold tracking-tight text-white">
            BriefReady
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          <nav className="space-y-1" aria-label="Main navigation">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white shadow-md'
                      : 'text-blue-100 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-blue-100/85'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Visual Clarity Card below Nav */}
          <div className="pt-4 border-t border-white/15">
            {activeProject ? (
              <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-100/80">
                    Active Brief
                  </span>
                  <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                    {activeProject.readiness.overallScore}/100
                  </span>
                </div>
                <div className="text-xs font-semibold text-white truncate">
                  {activeProject.name}
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] via-[#A855F7] to-[#F97316]"
                    style={{ width: `${activeProject.readiness.overallScore}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-center">
                  <div className="py-1.5 rounded-lg bg-white/10">
                    <div className="text-xs font-bold font-mono tabular-nums text-cyan-300">
                      {activeProject.confirmedRequirements.length}
                    </div>
                    <div className="text-[10px] text-blue-100/80">Clear</div>
                  </div>
                  <div className="py-1.5 rounded-lg bg-white/10">
                    <div className="text-xs font-bold font-mono tabular-nums text-amber-300">
                      {activeProject.unclearRequirements.length}
                    </div>
                    <div className="text-[10px] text-blue-100/80">Unclear</div>
                  </div>
                  <div className="py-1.5 rounded-lg bg-white/10">
                    <div className="text-xs font-bold font-mono tabular-nums text-pink-300">
                      {activeProject.missingDecisions.length}
                    </div>
                    <div className="text-[10px] text-blue-100/80">Missing</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceSection('review');
                    setActiveNav('intelligence');
                  }}
                  className="w-full py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors"
                >
                  Open Workspace
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-100/85">
                  Scope Clarity Flow
                </div>
                <div className="space-y-2.5">
                  {[
                    { num: '1', label: 'Paste Request', bg: 'bg-[#D91B73]' },
                    { num: '2', label: 'Verify Facts', bg: 'bg-[#8B5CF6]' },
                    { num: '3', label: 'Flag Gaps', bg: 'bg-[#06B6D4]' },
                    { num: '4', label: 'Export Brief', bg: 'bg-[#F59E0B]' },
                  ].map((step) => (
                    <div key={step.num} className="flex items-center gap-2.5">
                      <span
                        className={`w-5 h-5 rounded-full ${step.bg} text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        {step.num}
                      </span>
                      <span className="text-xs font-medium text-white/95">{step.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="p-3 border-t border-white/15 space-y-2.5 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-white/10">
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, theme: 'light' }))}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                settings.theme === 'light'
                  ? 'bg-white text-[#0638D8] shadow-sm'
                  : 'text-blue-100 hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, theme: 'dark' }))}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                settings.theme === 'dark'
                  ? 'bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white shadow-sm'
                  : 'text-blue-100 hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
          <div className="px-1 text-[11px] text-pink-100/90">
            Private workspace · {displayName}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        {/* Top Bar Contract: Title, Project Switcher, New Brief + User Profile Menu */}
        <header className="h-16 px-3 sm:px-6 lg:px-8 border-b border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] flex items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="lg:hidden flex items-center gap-2 shrink-0">
              <BriefReadyLogo size={24} />
            </div>
            <span className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate min-w-0">
              {activeNav === 'home'
                ? 'Dashboard'
                : activeNav === 'projects'
                  ? 'Projects & Orders'
                  : activeNav === 'analyse'
                    ? 'New Analysis'
                    : activeNav === 'settings'
                      ? 'Workspace Settings'
                      : activeNav === 'account'
                        ? 'Account Settings'
                        : activeProject
                          ? activeProject.name
                          : 'Intelligence'}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-400">
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 text-xs text-[#155EEF] dark:text-blue-400 whitespace-nowrap">
                <Loader2 className="w-3 h-3 animate-spin" />
                Saving...
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 text-xs text-[#0891B2] dark:text-cyan-400 whitespace-nowrap">
                <CheckCircle2 className="w-3 h-3" />
                Saved
              </span>
            )}
            {projects.length > 0 && activeNav === 'intelligence' && activeProject && (
              <select
                aria-label="Active project"
                value={activeProject.id}
                onChange={(e) => setActiveProjectId(e.target.value)}
                className="max-w-xs px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-xs font-medium text-slate-900 dark:text-slate-100 truncate"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.readiness.overallScore}/100){p.ephemeral ? ' · Session' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('analyse')}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-xs font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all shadow-sm whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Brief</span>
            </button>

            {/* User Profile Dropdown Menu */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 p-1.5 pr-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] hover:border-[#155EEF] transition-colors"
              >
                <span className="w-7 h-7 rounded-md bg-gradient-to-br from-[#0638D8] to-[#7C3AED] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initials || 'U'}
                </span>
                <span className="hidden sm:inline text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[120px] truncate">
                  {displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] shadow-lg py-2 z-50"
                >
                  <div className="px-4 py-2.5 border-b border-[#D9E2F5] dark:border-[#3B4296]">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveNav('account');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] flex items-center gap-2.5"
                  >
                    <UserCog className="w-3.5 h-3.5 text-[#155EEF] dark:text-blue-400" />
                    Account Settings &amp; Password
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveNav('settings');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] flex items-center gap-2.5"
                  >
                    <SettingsIcon className="w-3.5 h-3.5 text-[#7C3AED] dark:text-violet-400" />
                    Workspace Settings
                  </button>
                  <div className="my-1 border-t border-[#D9E2F5] dark:border-[#3B4296]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#D91B73] dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40 flex items-center gap-2.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Project Workspace Sub-nav */}
        {activeNav === 'intelligence' && activeProject && (
          <div className="bg-white dark:bg-[#242868] border-b border-[#D9E2F5] dark:border-[#3B4296] px-3 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
            {projects.length > 1 && (
              <div className="md:hidden">
                <select
                  aria-label="Switch active project"
                  value={activeProject.id}
                  onChange={(e) => setActiveProjectId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-xs font-medium text-slate-900 dark:text-slate-100"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.readiness.overallScore}/100){p.ephemeral ? ' · Session' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="overflow-x-auto -mx-1 px-1">
              <div className="flex items-center gap-1.5 min-w-max">
                {WORKSPACE_SECTIONS.map((sec) => {
                  const Icon = sec.icon;
                  const active = workspaceSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setWorkspaceSection(sec.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{sec.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeProject.ephemeral && (
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="text-xs text-[#D91B73] dark:text-pink-400 font-medium whitespace-nowrap">
                  Unsaved session draft
                </span>
                <button
                  type="button"
                  onClick={() => handleSaveEphemeralProject(activeProject)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-xs font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all whitespace-nowrap shrink-0"
                >
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  Save Project to Account
                </button>
              </div>
            )}
          </div>
        )}

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">

          {saveState === 'error' && saveErrorMessage && (
            <div
              role="alert"
              className="mb-4 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>{saveErrorMessage}</span>
              </div>
              {saveErrorProject && (
                <button
                  type="button"
                  onClick={() => handleUpdateProject(saveErrorProject)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 self-start sm:self-auto shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Save
                </button>
              )}
            </div>
          )}

          {projectsLoading && projects.length === 0 && activeNav !== 'account' && activeNav !== 'settings' && (
            <div className="mb-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#155EEF]" />
              <span>Syncing your private projects...</span>
            </div>
          )}

          {activeNav === 'home' && (
            <HomeDashboard
              userName={displayName}
              projects={projects}
              onCreateNew={() => setActiveNav('analyse')}
              onLoadDemoAndAnalyze={handleLoadDemoAndAnalyze}
              onOpenProject={(id, section = 'review') => {
                setActiveProjectId(id);
                setWorkspaceSection(section);
                setActiveNav('intelligence');
              }}
              onOpenProjectsList={(statusFilter = 'all') => {
                setProjectsStatusFilter(statusFilter);
                setActiveNav('projects');
              }}
            />
          )}

          {activeNav === 'projects' && (
            <ProjectsManager
              projects={projects}
              settings={settings}
              initialStatusFilter={projectsStatusFilter}
              onOpenProject={(id, section = 'review') => {
                setActiveProjectId(id);
                setWorkspaceSection(section);
                setActiveNav('intelligence');
              }}
              onUpdateProject={handleUpdateProject}
              onSaveEphemeralProject={handleSaveEphemeralProject}
              onDeleteProject={handleDeleteProject}
              onDuplicateProject={handleDuplicateProject}
              onCreateNew={() => setActiveNav('analyse')}
            />
          )}

          {activeNav === 'analyse' && (
            <RequestAnalyser
              aiProvider={settings.aiProvider}
              openaiModel={settings.openaiModel}
              geminiModel={settings.geminiModel}
              isAnalyzing={isAnalyzing}
              analysisStageIndex={analysisStageIndex}
              analysisStageLabel={analysisStageLabel}
              analysisError={analysisError}
              onAnalyse={handleAnalyseRequest}
              onDismissError={() => setAnalysisError(null)}
              prefillDemoId={prefillDemoId}
              onClearPrefill={() => setPrefillDemoId(null)}
            />
          )}

          {activeNav === 'intelligence' && (
            <>
              {!activeProject ? (
                <div className="p-12 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-center space-y-4">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    No Active Project Selected
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                    Analyse a client request first to inspect confirmed requirements, Scope Creep Radar, readiness scores, client questions, and your editable brief.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveNav('analyse')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B]"
                  >
                    <Sparkles className="w-4 h-4" />
                    Analyse a Client Request
                  </button>
                </div>
              ) : (
                <div key={activeProject.id} className="space-y-4">
                  {workspaceError && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 space-y-3"
                    >
                      <div className="flex items-start gap-2.5 text-sm text-pink-800 dark:text-pink-200">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <div className="font-medium">Analysis could not be completed</div>
                          <p className="mt-0.5 text-xs opacity-90">{workspaceError.message}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isRegenerating}
                          onClick={() => {
                            const retryProvider: AIProviderType = 'gemini';
                            if (workspaceError.pendingUpdate) {
                              handleAcceptUpdatedRequest(
                                workspaceError.pendingUpdate.updatedRequest,
                                workspaceError.pendingUpdate.comparison,
                                retryProvider
                              );
                            } else {
                              handleRegenerateProject(retryProvider);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-md bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-xs font-medium hover:from-[#BE1563] hover:to-[#DC491B] disabled:opacity-50"
                        >
                          Retry Gemini Flash
                        </button>
                        {workspaceError.fallbackAvailable && (
                          <button
                            type="button"
                            disabled={isRegenerating}
                            onClick={() =>
                              workspaceError.pendingUpdate
                                ? handleAcceptUpdatedRequest(
                                    workspaceError.pendingUpdate.updatedRequest,
                                    workspaceError.pendingUpdate.comparison,
                                    'mock'
                                  )
                                : handleRegenerateProject('mock')
                            }
                            className="px-3.5 py-1.5 rounded-md border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-slate-800 dark:text-slate-100 text-xs font-medium hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] disabled:opacity-50"
                          >
                            Run with Offline Demonstration AI
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setWorkspaceError(null)}
                          className="px-3 py-1.5 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}
                  {workspaceSection === 'review' && (
                    <ProjectReviewDashboard
                      project={activeProject}
                      onUpdateProject={handleUpdateProject}
                      onRegenerate={() => handleRegenerateProject()}
                      isRegenerating={isRegenerating}
                      focusTarget={focusTarget}
                    />
                  )}
                  {workspaceSection === 'radar' && (
                    <ScopeCreepRadarView project={activeProject} />
                  )}
                  {workspaceSection === 'impact' && (
                    <ImpactAnalyzerView project={activeProject} />
                  )}
                  {workspaceSection === 'readiness' && (
                    <ReadinessScoreView
                      project={activeProject}
                      onNavigateToItem={handleNavigateToTarget}
                    />
                  )}
                  {workspaceSection === 'questions' && (
                    <SmartQuestionsView
                      project={activeProject}
                      onUpdateProject={handleUpdateProject}
                      onRegenerateQuestions={() => handleRegenerateQuestions()}
                      isRegenerating={isRegenerating}
                    />
                  )}
                  {workspaceSection === 'brief' && (
                    <ProjectBriefEditorView
                      project={activeProject}
                      settings={settings}
                      onUpdateProject={handleUpdateProject}
                      onRegenerateBrief={() => handleRegenerateProject()}
                      isRegenerating={isRegenerating}
                    />
                  )}
                  {workspaceSection === 'deliverables' && (
                    <DeliverablesChecklistView
                      project={activeProject}
                      onUpdateProject={handleUpdateProject}
                    />
                  )}
                  {workspaceSection === 'compare' && (
                    <ScopeChangeDetectorView
                      project={activeProject}
                      settings={settings}
                      onAcceptUpdatedRequest={handleAcceptUpdatedRequest}
                      isRegenerating={isRegenerating}
                    />
                  )}
                  {workspaceSection === 'approval' && (
                    <ClientApprovalPreviewView
                      project={activeProject}
                      settings={settings}
                      onEditBrief={() => setWorkspaceSection('brief')}
                      onUpdateProject={handleUpdateProject}
                    />
                  )}
                </div>
              )}
            </>
          )}

          {activeNav === 'settings' && (
            <SettingsPanel
              settings={settings}
              onUpdateSettings={setSettings}
              onReplayOnboarding={async () => {
                await resetOnboarding();
              }}
              onClearAllProjects={async () => {
                setSessionDrafts([]);
                setSavedProjects([]);
                setActiveProjectId(null);
                dirtyProjectIdsRef.current.clear();
                clearUserProjectsCache(user.uid);
                await deleteAllUserProjects(user.uid);
              }}
              onOpenAccountSettings={() => setActiveNav('account')}
              projectCount={projects.length}
            />
          )}

          {activeNav === 'account' && (
            <AccountSettingsView projectCount={savedProjects.length} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-gradient-to-r from-[#0638D8] via-[#4C1D95] to-[#7C2AE8] text-blue-100 border-t border-white/15 grid grid-cols-6 z-40 no-print"
      >
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-amber-300 font-semibold' : 'text-blue-100/80'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
