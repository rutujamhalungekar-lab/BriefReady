import {
  BookmarkCheck,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FileCheck2,
  FolderOpen,
  GitCompare,
  MessageSquare,
  Plus,
  Save,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { isDecisionConfirmed } from '../ai/questionAndDecisionEngine';
import {
  AppSettings,
  ProjectRecord,
  ProjectStatus,
  ProjectWorkspaceSection,
} from '../types/briefready';
import { exportProjectBriefPdf } from '../utils/exportHelpers';

interface ProjectsManagerProps {
  projects: ProjectRecord[];
  settings: AppSettings;
  initialStatusFilter?: string;
  onOpenProject: (id: string, section?: ProjectWorkspaceSection) => void;
  onUpdateProject?: (updated: ProjectRecord) => Promise<void> | void;
  onSaveEphemeralProject?: (project: ProjectRecord) => Promise<void> | void;
  onDeleteProject: (id: string) => Promise<void> | void;
  onDuplicateProject: (id: string) => Promise<void> | void;
  onCreateNew: () => void;
}

const ALL_STATUSES: ProjectStatus[] = [
  'Draft',
  'Clarification Needed',
  'Ready for Review',
  'Approved',
];

const STATUS_BADGE: Record<ProjectStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'Clarification Needed':
    'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'Ready for Review':
    'bg-blue-100 text-[#155EEF] dark:bg-blue-900/40 dark:text-blue-300',
  Approved: 'bg-cyan-100 text-[#0891B2] dark:bg-cyan-900/40 dark:text-cyan-300',
};

export const ProjectsManager: React.FC<ProjectsManagerProps> = ({
  projects,
  settings,
  initialStatusFilter = 'all',
  onOpenProject,
  onUpdateProject,
  onSaveEphemeralProject,
  onDeleteProject,
  onDuplicateProject,
  onCreateNew,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [readinessFilter, setReadinessFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<
    'updated' | 'created' | 'readiness' | 'pending' | 'deliverables' | 'name'
  >('updated');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkConfirmDelete, setBulkConfirmDelete] = useState(false);

  // Quick-edit metadata state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editNotes, setEditNotes] = useState('');

  useEffect(() => {
    setStatusFilter(initialStatusFilter || 'all');
  }, [initialStatusFilter]);

  const categories = useMemo(
    () => Array.from(new Set(projects.map((p) => p.category).filter(Boolean))).sort(),
    [projects]
  );

  const statusCounts = useMemo(
    () => ({
      all: projects.length,
      Draft: projects.filter((p) => p.status === 'Draft').length,
      'Clarification Needed': projects.filter((p) => p.status === 'Clarification Needed').length,
      'Ready for Review': projects.filter((p) => p.status === 'Ready for Review').length,
      Approved: projects.filter((p) => p.status === 'Approved').length,
    }),
    [projects]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
        if (readinessFilter !== 'all' && p.readiness?.bandLabel !== readinessFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.contextNotes.toLowerCase().includes(q) ||
          p.originalRequest.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'readiness') return b.readiness.overallScore - a.readiness.overallScore;
        if (sortBy === 'pending') {
          const aPend = a.missingDecisions.filter((m) => !isDecisionConfirmed(m.resolutionStatus)).length;
          const bPend = b.missingDecisions.filter((m) => !isDecisionConfirmed(m.resolutionStatus)).length;
          return bPend - aPend;
        }
        if (sortBy === 'deliverables') {
          const pct = (p: ProjectRecord) => {
            const conf = p.deliverables.filter((d) => d.confirmationStatus === 'confirmed');
            if (conf.length === 0) return 0;
            return conf.filter((d) => d.completed).length / conf.length;
          };
          return pct(b) - pct(a);
        }
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'created') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [projects, search, statusFilter, categoryFilter, readinessFilter, sortBy]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filtered.map((p) => p.id);
    const allSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...filteredIds])));
    }
  };

  const handleStatusChange = async (project: ProjectRecord, nextStatus: ProjectStatus) => {
    if (!onUpdateProject || project.status === nextStatus) return;
    await onUpdateProject({
      ...project,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleBatchStatus = async (nextStatus: ProjectStatus) => {
    if (!onUpdateProject || selectedIds.length === 0) return;
    const targets = projects.filter((p) => selectedIds.includes(p.id));
    for (const target of targets) {
      await onUpdateProject({
        ...target,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
    }
    setSelectedIds([]);
  };

  const handleBatchDelete = async () => {
    const targets = [...selectedIds];
    setSelectedIds([]);
    setBulkConfirmDelete(false);
    for (const id of targets) {
      await onDeleteProject(id);
    }
  };

  const startEdit = (p: ProjectRecord) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditCategory(p.category);
    setEditNotes(p.contextNotes || '');
  };

  const saveEdit = async (p: ProjectRecord) => {
    if (!onUpdateProject) return;
    await onUpdateProject({
      ...p,
      name: editName.trim() || p.name,
      category: editCategory.trim() || p.category,
      contextNotes: editNotes.trim(),
      brief: {
        ...p.brief,
        projectTitle: editName.trim() || p.brief.projectTitle,
        lastEditedAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Projects &amp; Order Management
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage client requests, track clarification progress, update workflow statuses, and export approved briefs.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all shadow-sm whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Analysis
        </button>
      </div>

      {/* Pipeline Status Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { key: 'all', label: `All (${statusCounts.all})` },
            {
              key: 'Clarification Needed',
              label: `Clarification Needed (${statusCounts['Clarification Needed']})`,
            },
            {
              key: 'Ready for Review',
              label: `Ready for Review (${statusCounts['Ready for Review']})`,
            },
            { key: 'Approved', label: `Approved (${statusCounts.Approved})` },
            { key: 'Draft', label: `Draft (${statusCounts.Draft})` },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                active
                  ? 'bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white shadow-sm'
                  : 'bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search, Filter, Sort Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project name, category, notes, or request text..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-sm text-slate-700 dark:text-slate-200"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by readiness band"
          value={readinessFilter}
          onChange={(e) => setReadinessFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-sm text-slate-700 dark:text-slate-200"
        >
          <option value="all">All Readiness Bands</option>
          <option value="Needs clarification">Needs clarification (0–39)</option>
          <option value="Partly ready">Partly ready (40–69)</option>
          <option value="Ready for planning">Ready for planning (70+)</option>
        </select>

        <select
          aria-label="Sort projects"
          value={sortBy}
          onChange={(e) =>
            setSortBy(
              e.target.value as
                | 'updated'
                | 'created'
                | 'readiness'
                | 'pending'
                | 'deliverables'
                | 'name'
            )
          }
          className="px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-sm text-slate-700 dark:text-slate-200"
        >
          <option value="updated">Sort: Last Updated</option>
          <option value="created">Sort: Created Date</option>
          <option value="readiness">Sort: Readiness Score</option>
          <option value="pending">Sort: Open Decisions</option>
          <option value="deliverables">Sort: Deliverables Progress</option>
          <option value="name">Sort: Project Name</option>
        </select>
      </div>

      {/* Bulk Management Bar */}
      {filtered.length > 0 && (
        <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 hover:text-[#155EEF]"
            >
              {filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id)) ? (
                <CheckSquare className="w-4 h-4 text-[#155EEF]" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              <span>
                {selectedIds.length > 0
                  ? `${selectedIds.length} selected`
                  : `Select all (${filtered.length})`}
              </span>
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  setBulkConfirmDelete(false);
                }}
                className="text-slate-500 hover:underline"
              >
                Clear selection
              </button>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {onUpdateProject && (
                <select
                  aria-label="Bulk update status"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      handleBatchStatus(e.target.value as ProjectStatus);
                      e.target.value = '';
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  <option value="" disabled>
                    Set status for selected...
                  </option>
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      Move to {s}
                    </option>
                  ))}
                </select>
              )}

              {bulkConfirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleBatchDelete}
                    className="px-2.5 py-1.5 rounded-lg bg-[#D91B73] text-white font-semibold"
                  >
                    Confirm Delete ({selectedIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkConfirmDelete(false)}
                    className="px-2 py-1.5 rounded-lg text-slate-500"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setBulkConfirmDelete(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-pink-200 dark:border-pink-900/60 text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40 font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="p-8 sm:p-12 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-center space-y-3">
          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {projects.length === 0 ? 'No saved projects yet' : 'No matching projects found'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {projects.length === 0
              ? 'Analyse a client request to create your first structured project brief.'
              : 'Try clearing your search, category, or status filter.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B]"
            >
              Create First Brief
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const pendingCount = p.missingDecisions.filter(
              (m) => !isDecisionConfirmed(m.resolutionStatus)
            ).length;
            const p1Count = p.missingDecisions.filter(
              (m) => m.priority === 'critical' && !isDecisionConfirmed(m.resolutionStatus)
            ).length;
            const unclearOpen = p.unclearRequirements.filter(
              (u) => !isDecisionConfirmed(u.resolutionStatus)
            ).length;
            const confirmedDeliv = p.deliverables.filter(
              (d) => d.confirmationStatus === 'confirmed'
            );
            const completedDeliv = confirmedDeliv.filter((d) => d.completed).length;
            const isSelected = selectedIds.includes(p.id);

            return (
              <div
                key={p.id}
                className={`p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border transition-colors space-y-3 ${
                  isSelected
                    ? 'border-[#155EEF] dark:border-blue-400 ring-1 ring-[#155EEF]/30'
                    : 'border-[#D9E2F5] dark:border-[#3B4296]'
                }`}
              >
                {editingId === p.id ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#155EEF] dark:text-blue-400">
                        Quick-Edit Order / Brief Details
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-[#2E3480]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Project / Order Name"
                        className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="Category"
                        className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Order / client context notes..."
                      className="w-full px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(p)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-medium"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Details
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
                  <div className="space-y-4">
                    {/* Top Row: Title, Category, Subtle Metadata + Compact Readiness Card & Status */}
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleSelect(p.id)}
                          aria-label={`Select ${p.name}`}
                          className="mt-1 text-[#155EEF] dark:text-blue-400 shrink-0"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${STATUS_BADGE[p.status]}`}
                            >
                              {p.status}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F3F6FE] dark:bg-[#1A1D4D] text-slate-700 dark:text-slate-300 border border-[#D9E2F5] dark:border-[#3B4296] whitespace-nowrap">
                              {p.category}
                            </span>
                            {p.ephemeral && (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-pink-50 dark:bg-pink-950/40 text-[#D91B73] dark:text-pink-400 whitespace-nowrap">
                                Session Draft
                              </span>
                            )}
                          </div>

                          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                            {p.name}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono">v{p.currentVersion}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#155EEF] dark:text-blue-400 font-medium truncate max-w-[220px] sm:max-w-none">
                              {p.aiProviderUsed}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums whitespace-nowrap">
                              Updated {new Date(p.updatedAt).toLocaleDateString()}
                            </span>
                          </div>

                          {p.contextNotes && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1 pt-0.5">
                              {p.contextNotes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Compact Readiness Score Card + Status Selector */}
                      <div className="flex items-center justify-between md:justify-end gap-3 pl-7 md:pl-0 shrink-0">
                        <div className="px-3.5 py-2 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] text-right min-w-[96px]">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Readiness
                          </div>
                          <div className="text-sm font-bold font-mono tabular-nums text-[#155EEF] dark:text-blue-400">
                            {p.readiness.overallScore}/100
                          </div>
                        </div>

                        {onUpdateProject && (
                          <select
                            aria-label={`Workflow status for ${p.name}`}
                            value={p.status}
                            onChange={(e) =>
                              handleStatusChange(p, e.target.value as ProjectStatus)
                            }
                            className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#1A1D4D] text-xs font-semibold text-slate-800 dark:text-slate-100"
                          >
                            {ALL_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* Middle Row: 4-Column Responsive Statistics Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pl-0 sm:pl-7">
                      <div className="px-3 py-2 rounded-lg bg-[#F3F6FE]/70 dark:bg-[#1A1D4D]/70 border border-[#D9E2F5]/70 dark:border-[#3B4296]/70">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Confirmed</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#0891B2] dark:text-cyan-400">
                          {p.confirmedRequirements.length}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-lg bg-[#F3F6FE]/70 dark:bg-[#1A1D4D]/70 border border-[#D9E2F5]/70 dark:border-[#3B4296]/70">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Unclear</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          {unclearOpen}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-lg bg-[#F3F6FE]/70 dark:bg-[#1A1D4D]/70 border border-[#D9E2F5]/70 dark:border-[#3B4296]/70">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Pending Decisions
                        </div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#D91B73] dark:text-pink-400">
                          {pendingCount}
                          {p1Count > 0 ? ` (${p1Count} P1)` : ''}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-lg bg-[#F3F6FE]/70 dark:bg-[#1A1D4D]/70 border border-[#D9E2F5]/70 dark:border-[#3B4296]/70">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Deliverables</div>
                        <div className="text-sm font-bold font-mono tabular-nums text-[#7C3AED] dark:text-violet-400">
                          {completedDeliv}/{confirmedDeliv.length}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Row: Dedicated Action & Tab Navigation Bar */}
                    <div className="pt-3 border-t border-[#D9E2F5]/70 dark:border-[#3B4296]/70 flex items-center justify-between gap-3 sm:pl-7 overflow-x-auto">
                      <div className="flex items-center gap-2 min-w-max">
                        {p.ephemeral && onSaveEphemeralProject && (
                          <button
                            type="button"
                            onClick={() => onSaveEphemeralProject(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-xs font-semibold whitespace-nowrap"
                          >
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            Save
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id, 'review')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-semibold hover:from-[#1D4ED8] hover:to-[#6D28D9] transition-all whitespace-nowrap"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Open
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id, 'questions')}
                          title="Open Clarification Questions"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Q&amp;A
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id, 'approval')}
                          title="Open Client Approval Preview"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          Approval
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id, 'compare')}
                          title="Compare Scope Versions"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                          Compare
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            exportProjectBriefPdf(p, {
                              includeEvidence: settings.includeEvidenceInPdf,
                              includeDisclaimer: settings.includeDisclaimerInExports,
                            })
                          }
                          title="Export Brief PDF"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          PDF
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onUpdateProject && (
                          <button
                            type="button"
                            onClick={() => startEdit(p)}
                            aria-label={`Edit details for ${p.name}`}
                            className="p-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDuplicateProject(p.id)}
                          aria-label={`Duplicate ${p.name}`}
                          className="p-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteId === p.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProject(p.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#D91B73] text-white text-xs font-medium whitespace-nowrap"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs text-slate-500"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
