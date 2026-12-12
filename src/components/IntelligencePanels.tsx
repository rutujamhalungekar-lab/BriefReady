import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  FileText,
  Gauge,
  HelpCircle,
  Layers,
  Layout,
  Palette,
  ShieldAlert,
  Smartphone,
  Target,
  Users,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { isDecisionConfirmed, normalizeDecisionStatus } from '../ai/questionAndDecisionEngine';
import {
  ImpactCategory,
  ProjectRecord,
  RiskSeverity,
  WorkspaceFocusTarget,
} from '../types/briefready';

export const ScopeCreepRadarView: React.FC<{ project: ProjectRecord }> = ({ project }) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | RiskSeverity>('all');

  const filtered =
    severityFilter === 'all'
      ? project.risks
      : project.risks.filter((r) => r.severity === severityFilter);

  const highCount = project.risks.filter((r) => r.severity === 'high').length;
  const medCount = project.risks.filter((r) => r.severity === 'medium').length;
  const lowCount = project.risks.filter((r) => r.severity === 'low').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#155EEF] dark:text-blue-400">
            <ShieldAlert className="w-4 h-4" />
            <span>Scope Creep Radar</span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
            Potential Scope Expansion Risks
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Evidence-based risk signals where undefined functionality or missing boundaries could expand delivery effort. Risks represent potential consequences, not guaranteed outcomes.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] rounded-lg self-start shrink-0">
          {(['all', 'high', 'medium', 'low'] as const).map((level) => {
            const count =
              level === 'all'
                ? project.risks.length
                : level === 'high'
                  ? highCount
                  : level === 'medium'
                    ? medCount
                    : lowCount;
            return (
              <button
                key={level}
                type="button"
                onClick={() => setSeverityFilter(level)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  severityFilter === level
                    ? 'bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {level} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-center text-sm text-slate-500 dark:text-slate-400">
          No risks match the selected severity filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((risk) => {
            const sevText =
              risk.severity === 'high'
                ? 'text-[#D91B73] dark:text-pink-400'
                : risk.severity === 'medium'
                  ? 'text-[#D97706] dark:text-amber-400'
                  : 'text-[#155EEF] dark:text-blue-400';

            return (
              <div
                key={risk.id}
                className="p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <AlertOctagon className={`w-4 h-4 ${sevText}`} />
                  <span className={`font-semibold uppercase ${sevText}`}>
                    {risk.severity} Risk
                  </span>
                  {risk.evidencePhrases.length > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Evidence:{' '}
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {risk.evidencePhrases.map((p) => `"${p}"`).join(', ')}
                        </span>
                      </span>
                    </>
                  )}
                </div>

                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {risk.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                    {risk.description}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#D9E2F5]/70 dark:border-[#3B4296]/80 text-xs">
                  <div>
                    <div className="font-medium text-slate-500 dark:text-slate-400">
                      Potential Expansion / Consequence
                    </div>
                    <div className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                      {risk.potentialConsequence}
                    </div>
                  </div>
                  <div>
                    <div className="font-medium text-slate-500 dark:text-slate-400">
                      Boundary to Confirm Early
                    </div>
                    <div className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                      {risk.recommendedAction}
                    </div>
                  </div>
                  <div>
                    <div className="font-medium text-slate-500 dark:text-slate-400">
                      Suggested Client Question
                    </div>
                    <div className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                      {risk.suggestedQuestion}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ImpactAnalyzerView: React.FC<{ project: ProjectRecord }> = ({ project }) => {
  const [catFilter, setCatFilter] = useState<'all' | ImpactCategory>('all');

  const categories: ImpactCategory[] = [
    'Development effort',
    'Project cost',
    'Delivery schedule',
    'Technical architecture',
    'Client expectations',
    'Testing',
    'Maintenance',
  ];

  const filtered =
    catFilter === 'all'
      ? project.impacts
      : project.impacts.filter((i) => i.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#7C3AED] dark:text-violet-400">
            <Activity className="w-4 h-4" />
            <span>Impact Analyzer</span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
            Downstream Effects of Unresolved Decisions
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Shows potential project impacts derived from missing or ambiguous information. Exact cost and schedule estimates require resolving these open items first.
          </p>
        </div>

        <select
          aria-label="Filter by impact category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'all' | ImpactCategory)}
          className="px-3 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-xs font-medium text-slate-700 dark:text-slate-200 self-start"
        >
          <option value="all">All Impact Areas ({project.impacts.length})</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] text-center text-sm text-slate-500 dark:text-slate-400">
          No impact entries for the selected category.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const sevColor =
              item.severity === 'high'
                ? 'text-[#D91B73] dark:text-pink-400'
                : item.severity === 'medium'
                  ? 'text-[#D97706] dark:text-amber-400'
                  : 'text-[#155EEF] dark:text-blue-400';

            return (
              <div
                key={item.id}
                className="p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className={`font-semibold uppercase ${sevColor}`}>
                    {item.severity} Potential Impact
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{item.category}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {item.issue}
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300">{item.explanation}</p>
                <div className="pt-2 border-t border-[#D9E2F5]/70 dark:border-[#3B4296]/80 text-xs text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">Recommended action: </strong>
                  {item.recommendedAction}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

type AreaCardStatus = 'confirmed' | 'pending' | 'unclear' | 'missing';

interface InteractiveAreaCard {
  area: string;
  status: AreaCardStatus;
  points: number;
  summary: string;
  savedAnswer?: string;
  target: Omit<WorkspaceFocusTarget, 'nonce'>;
  icon: React.ComponentType<{ className?: string }>;
}

const AREA_STATUS_STYLES: Record<
  AreaCardStatus,
  {
    badge: string;
    border: string;
    iconBg: string;
    label: string;
  }
> = {
  confirmed: {
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    border: 'border-emerald-200/90 dark:border-emerald-800/60 hover:border-emerald-400',
    iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    label: 'Confirmed',
  },
  pending: {
    badge: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
    border: 'border-orange-200/90 dark:border-orange-800/60 hover:border-orange-400',
    iconBg: 'bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-400',
    label: 'Pending',
  },
  unclear: {
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    border: 'border-amber-200/90 dark:border-amber-800/60 hover:border-amber-400',
    iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    label: 'Unclear',
  },
  missing: {
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
    border: 'border-rose-200/90 dark:border-rose-800/60 hover:border-rose-400',
    iconBg: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400',
    label: 'Missing',
  },
};

export const ReadinessScoreView: React.FC<{
  project: ProjectRecord;
  onNavigateToItem?: (target: Omit<WorkspaceFocusTarget, 'nonce'>) => void;
}> = ({ project, onNavigateToItem }) => {
  const r = project.readiness;
  const [animatedScore, setAnimatedScore] = useState(r.overallScore);
  const [expandedDim, setExpandedDim] = useState<string | null>(null);

  useEffect(() => {
    const target = Math.max(0, Math.min(100, r.overallScore));
    const start = animatedScore;
    if (start === target) return;
    const duration = 450;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(start + (target - start) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [r.overallScore]);

  const navigate = (target: Omit<WorkspaceFocusTarget, 'nonce'>) => {
    onNavigateToItem?.(target);
  };

  const confirmedCount = project.confirmedRequirements.length;
  const pendingDecisions = project.missingDecisions.filter(
    (m) => !isDecisionConfirmed(m.resolutionStatus)
  );
  const unresolvedUnclear = project.unclearRequirements.filter(
    (u) => !isDecisionConfirmed(u.resolutionStatus)
  );
  const pendingCount = pendingDecisions.filter(
    (m) =>
      normalizeDecisionStatus(m.resolutionStatus) === 'needs_review' ||
      normalizeDecisionStatus(m.resolutionStatus) === 'reopened'
  ).length;
  const missingCount = pendingDecisions.filter(
    (m) => normalizeDecisionStatus(m.resolutionStatus) === 'pending'
  ).length;

  const statusText =
    r.overallScore >= 70
      ? 'Ready for Planning'
      : r.overallScore >= 40
        ? 'Partially Ready'
        : 'Needs Clarification';

  const bandColor =
    r.overallScore >= 70
      ? 'text-emerald-600 dark:text-emerald-400'
      : r.overallScore >= 40
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400';

  const ringStroke =
    r.overallScore >= 70
      ? '#10B981'
      : r.overallScore >= 40
        ? '#F59E0B'
        : '#E11D48';

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (animatedScore / 100) * circumference;

  // Build interactive 10 Key Information Areas mapped to exact project items
  const areaCards: InteractiveAreaCard[] = useMemo(() => {
    const findConfirmed = (pattern: RegExp) =>
      project.confirmedRequirements.find((c) =>
        pattern.test(`${c.category} ${c.title} ${c.originalPhrase}`)
      );
    const findUnclear = (pattern: RegExp) =>
      project.unclearRequirements.find((u) => pattern.test(`${u.phrase} ${u.reason}`));
    const findDecision = (pattern: RegExp) =>
      project.missingDecisions.find((m) => pattern.test(`${m.field} ${m.reason}`));
    const findConstraint = (pattern: RegExp) =>
      project.constraints.find(
        (c) =>
          pattern.test(c.label) &&
          c.value.trim() !== '' &&
          !/to be confirmed/i.test(c.value)
      );

    const resolveArea = (params: {
      area: string;
      icon: React.ComponentType<{ className?: string }>;
      pattern: RegExp;
      fallbackSummary: string;
      rubricStatus?: 'confirmed' | 'unclear' | 'missing';
    }): InteractiveAreaCard => {
      const conf = findConfirmed(params.pattern);
      const unc = findUnclear(params.pattern);
      const dec = findDecision(params.pattern);
      const con = findConstraint(params.pattern);

      const decStatus = dec ? normalizeDecisionStatus(dec.resolutionStatus) : null;
      const uncStatus = unc ? normalizeDecisionStatus(unc.resolutionStatus) : null;

      // 1. Confirmed
      if (
        (dec && isDecisionConfirmed(dec.resolutionStatus)) ||
        (unc && isDecisionConfirmed(unc.resolutionStatus)) ||
        (params.rubricStatus === 'confirmed' && (conf || con))
      ) {
        const answer = dec?.resolvedAnswer || unc?.resolvedAnswer || con?.value || conf?.description;
        return {
          area: params.area,
          icon: params.icon,
          status: 'confirmed',
          points: 1,
          summary: answer || params.fallbackSummary,
          savedAnswer: dec?.resolvedAnswer || unc?.resolvedAnswer,
          target: conf
            ? { section: 'review', reviewTab: 'confirmed', itemId: conf.id }
            : dec
              ? { section: 'review', reviewTab: 'missing', itemId: dec.id }
              : unc
                ? { section: 'review', reviewTab: 'unclear', itemId: unc.id }
                : { section: 'review', reviewTab: 'confirmed' },
        };
      }

      // 2. Pending (needs_review / reopened, or open decision when confirmed item exists)
      if (
        dec &&
        (decStatus === 'needs_review' ||
          decStatus === 'reopened' ||
          (decStatus === 'pending' && Boolean(conf)))
      ) {
        return {
          area: params.area,
          icon: params.icon,
          status: 'pending',
          points: 0.5,
          summary: dec.resolvedAnswer
            ? `Needs review: ${dec.resolvedAnswer}`
            : dec.suggestedQuestion || dec.reason,
          target: { section: 'review', reviewTab: 'missing', itemId: dec.id },
        };
      }

      // 3. Unclear
      if (unc && uncStatus !== 'confirmed') {
        return {
          area: params.area,
          icon: params.icon,
          status: 'unclear',
          points: 0.5,
          summary: `"${unc.phrase}" — ${unc.clarificationNeeded}`,
          target: { section: 'review', reviewTab: 'unclear', itemId: unc.id },
        };
      }

      // 4. Missing
      if (dec) {
        return {
          area: params.area,
          icon: params.icon,
          status: 'missing',
          points: 0,
          summary: dec.reason || params.fallbackSummary,
          target: { section: 'review', reviewTab: 'missing', itemId: dec.id },
        };
      }

      if (conf) {
        return {
          area: params.area,
          icon: params.icon,
          status: params.rubricStatus === 'unclear' ? 'unclear' : 'confirmed',
          points: params.rubricStatus === 'unclear' ? 0.5 : 1,
          summary: conf.description || conf.title,
          target: { section: 'review', reviewTab: 'confirmed', itemId: conf.id },
        };
      }

      return {
        area: params.area,
        icon: params.icon,
        status: 'missing',
        points: 0,
        summary: params.fallbackSummary,
        target: { section: 'review', reviewTab: 'missing' },
      };
    };

    const rubricByArea = new Map((r.informationAreas || []).map((a) => [a.area.toLowerCase(), a]));

    return [
      resolveArea({
        area: 'Goal and Purpose',
        icon: Target,
        pattern: /website|application|e-commerce|platform|purpose|goal|bakery|boutique/i,
        fallbackSummary: 'Core project purpose and business objective.',
        rubricStatus: rubricByArea.get('goal and purpose')?.status,
      }),
      resolveArea({
        area: 'Pages and Structure',
        icon: Layout,
        pattern: /page|structure|navigation|sitemap|homepage|menu/i,
        fallbackSummary: 'Required pages, screens, and navigation hierarchy.',
        rubricStatus: rubricByArea.get('pages and structure')?.status,
      }),
      resolveArea({
        area: 'Core Features',
        icon: Layers,
        pattern: /feature|functional|cart|checkout|booking|admin|order|product/i,
        fallbackSummary: 'Primary user-facing capabilities and workflows.',
        rubricStatus: rubricByArea.get('core features')?.status,
      }),
      resolveArea({
        area: 'Content and Assets',
        icon: FileText,
        pattern: /content|images|photos|copy|descriptions|media|assets|inventory/i,
        fallbackSummary: 'Ownership of text copy, photography, and product data.',
        rubricStatus: rubricByArea.get('content and assets')?.status,
      }),
      resolveArea({
        area: 'Design Expectations',
        icon: Palette,
        pattern: /design|modern|attractive|simple|clean|professional|brand|style|ux/i,
        fallbackSummary: 'Visual direction, brand colors, and UI references.',
        rubricStatus: rubricByArea.get('design expectations')?.status,
      }),
      resolveArea({
        area: 'Deadline',
        icon: Calendar,
        pattern: /deadline|date|timeline|launch|schedule|asap|soon|quickly|fast|urgent/i,
        fallbackSummary: 'Target launch date and delivery milestones.',
        rubricStatus: rubricByArea.get('deadline')?.status,
      }),
      resolveArea({
        area: 'Budget',
        icon: DollarSign,
        pattern: /budget|cost|price|pricing|funding/i,
        fallbackSummary: 'Allocated budget range or financial ceiling.',
        rubricStatus: rubricByArea.get('budget')?.status,
      }),
      resolveArea({
        area: 'Responsibilities',
        icon: Users,
        pattern: /hosting|domain|maintenance|responsibilit|admin permission|roles/i,
        fallbackSummary: 'Client vs. developer ownership for setup and maintenance.',
        rubricStatus: rubricByArea.get('responsibilities')?.status,
      }),
      resolveArea({
        area: 'Acceptance Criteria',
        icon: CheckCircle2,
        pattern: /definition of done|acceptance|revision|sign-off/i,
        fallbackSummary: 'Criteria and checklist for final project sign-off.',
        rubricStatus: rubricByArea.get('acceptance criteria')?.status,
      }),
      resolveArea({
        area: 'Device Support',
        icon: Smartphone,
        pattern: /mobile-friendly|responsive|platform|device|ios|android|browser/i,
        fallbackSummary: 'Target devices, browsers, and responsive breakpoints.',
        rubricStatus: rubricByArea.get('device support')?.status,
      }),
    ];
  }, [project, r.informationAreas]);

  const totalPoints = areaCards.reduce((acc, a) => acc + a.points, 0);

  const dimensions = [
    {
      key: 'scope',
      label: 'Scope Clarity',
      weight: '25%',
      score: r.scopeClarity,
      desc: 'Measures how clearly goals, pages, and core features are defined.',
      contributors: project.confirmedRequirements
        .filter((c) => /platform|pages|features|functional/i.test(c.category))
        .slice(0, 5)
        .map((c) => ({
          id: c.id,
          label: c.title,
          status: 'confirmed' as const,
          target: { section: 'review' as const, reviewTab: 'confirmed' as const, itemId: c.id },
        })),
    },
    {
      key: 'deliverable',
      label: 'Deliverable Clarity',
      weight: '20%',
      score: r.deliverableClarity,
      desc: 'Tracks confirmed deliverables vs. items still awaiting confirmation.',
      contributors: project.deliverables.slice(0, 5).map((d) => ({
        id: d.id,
        label: d.title,
        status: d.confirmationStatus === 'confirmed' ? ('confirmed' as const) : ('pending' as const),
        target: { section: 'deliverables' as const, itemId: d.id },
      })),
    },
    {
      key: 'deadline',
      label: 'Deadline Clarity',
      weight: '15%',
      score: r.deadlineClarity,
      desc: 'Evaluates whether a concrete launch date or timeline is confirmed.',
      contributors: [
        ...project.missingDecisions
          .filter((m) => /deadline|date|timeline/i.test(m.field))
          .map((m) => ({
            id: m.id,
            label: m.resolvedAnswer ? `${m.field}: ${m.resolvedAnswer}` : m.field,
            status: isDecisionConfirmed(m.resolutionStatus)
              ? ('confirmed' as const)
              : ('missing' as const),
            target: { section: 'review' as const, reviewTab: 'missing' as const, itemId: m.id },
          })),
        ...project.unclearRequirements
          .filter((u) => /asap|soon|quickly|fast|urgent/i.test(u.phrase))
          .map((u) => ({
            id: u.id,
            label: `"${u.phrase}"`,
            status: isDecisionConfirmed(u.resolutionStatus)
              ? ('confirmed' as const)
              : ('unclear' as const),
            target: { section: 'review' as const, reviewTab: 'unclear' as const, itemId: u.id },
          })),
      ],
    },
    {
      key: 'responsibility',
      label: 'Responsibility Clarity',
      weight: '15%',
      score: r.responsibilityClarity,
      desc: 'Checks whether content, assets, hosting, and maintenance ownership are agreed.',
      contributors: project.missingDecisions
        .filter((m) => /content|images|hosting|domain|maintenance|responsibilit/i.test(m.field))
        .slice(0, 4)
        .map((m) => ({
          id: m.id,
          label: m.resolvedAnswer ? `${m.field}: ${m.resolvedAnswer}` : m.field,
          status: isDecisionConfirmed(m.resolutionStatus)
            ? ('confirmed' as const)
            : ('missing' as const),
          target: { section: 'review' as const, reviewTab: 'missing' as const, itemId: m.id },
        })),
    },
    {
      key: 'technical',
      label: 'Technical Clarity',
      weight: '15%',
      score: r.technicalClarity,
      desc: 'Reflects clarity on platform, device support, design direction, and tech stack.',
      contributors: [
        ...project.missingDecisions
          .filter((m) => /platform|tech|design|device|payment|auth/i.test(m.field))
          .slice(0, 3)
          .map((m) => ({
            id: m.id,
            label: m.resolvedAnswer ? `${m.field}: ${m.resolvedAnswer}` : m.field,
            status: isDecisionConfirmed(m.resolutionStatus)
              ? ('confirmed' as const)
              : ('missing' as const),
            target: { section: 'review' as const, reviewTab: 'missing' as const, itemId: m.id },
          })),
        ...project.unclearRequirements
          .filter((u) => /modern|clean|simple|responsive|mobile-friendly/i.test(u.phrase))
          .slice(0, 2)
          .map((u) => ({
            id: u.id,
            label: `"${u.phrase}"`,
            status: isDecisionConfirmed(u.resolutionStatus)
              ? ('confirmed' as const)
              : ('unclear' as const),
            target: { section: 'review' as const, reviewTab: 'unclear' as const, itemId: u.id },
          })),
      ],
    },
    {
      key: 'acceptance',
      label: 'Acceptance Criteria Clarity',
      weight: '10%',
      score: r.acceptanceCriteriaClarity,
      desc: 'Measures whether budget limits and Definition of Done are confirmed.',
      contributors: project.missingDecisions
        .filter((m) => /budget|acceptance|definition of done|revision/i.test(m.field))
        .slice(0, 4)
        .map((m) => ({
          id: m.id,
          label: m.resolvedAnswer ? `${m.field}: ${m.resolvedAnswer}` : m.field,
          status: isDecisionConfirmed(m.resolutionStatus)
            ? ('confirmed' as const)
            : ('missing' as const),
          target: { section: 'review' as const, reviewTab: 'missing' as const, itemId: m.id },
        })),
    },
  ];

  const actionItems = [
    ...pendingDecisions.slice(0, 4).map((m) => ({
      id: m.id,
      type: normalizeDecisionStatus(m.resolutionStatus) === 'pending' ? ('missing' as const) : ('pending' as const),
      title: m.field,
      detail: m.suggestedQuestion || m.reason,
      badge: m.priority === 'critical' ? 'P1 Blocking' : m.priority === 'important' ? 'P2 Important' : 'P3 Helpful',
      target: { section: 'review' as const, reviewTab: 'missing' as const, itemId: m.id },
    })),
    ...unresolvedUnclear.slice(0, 3).map((u) => ({
      id: u.id,
      type: 'unclear' as const,
      title: `Clarify "${u.phrase}"`,
      detail: u.clarificationNeeded,
      badge: 'Unclear Wording',
      target: { section: 'review' as const, reviewTab: 'unclear' as const, itemId: u.id },
    })),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#155EEF] dark:text-blue-400">
          <Gauge className="w-4 h-4" />
          <span>Interactive Project Readiness Dashboard</span>
        </div>
        <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
          Requirement Clarity &amp; Readiness Overview
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Click any status card, action item, or clarity dimension below to jump directly to the exact requirement or decision.
        </p>
      </div>

      {/* Action Required Section */}
      {actionItems.length === 0 ? (
        <div className="p-4 sm:p-5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <div className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                All clarifications are confirmed — this project is ready for planning
              </div>
              <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                Every decision and ambiguous phrase has been resolved. You can review the Project Brief or Client Approval Preview.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate({ section: 'approval' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            Open Client Approval
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#D91B73] dark:text-pink-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Action Required ({pendingDecisions.length + unresolvedUnclear.length} open items)
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Resolve these items to increase your readiness score
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {actionItems.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        item.type === 'unclear'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                          : item.type === 'pending'
                            ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {item.detail}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(item.target)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                >
                  Resolve Now
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Overall Score Card (Animated Circular Gauge) + Clarity Dimension Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] shadow-sm flex flex-col items-center text-center justify-between space-y-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Overall Readiness Score
          </div>

          <div className="relative w-36 h-36 flex items-center justify-center">
            <svg className="w-36 h-36 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-slate-100 dark:text-[#1A1D4D]"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke={ringStroke}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-4xl font-bold font-mono tabular-nums ${bandColor}`}>
                {animatedScore}
              </span>
              <span className="text-xs font-mono text-slate-400">/ 100</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className={`text-base font-bold ${bandColor}`}>{statusText}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {totalPoints.toFixed(1)} / {areaCards.length} information area points
            </div>
          </div>

          <div className="w-full grid grid-cols-2 gap-2 pt-2 border-t border-[#D9E2F5] dark:border-[#3B4296] text-xs">
            <button
              type="button"
              onClick={() => navigate({ section: 'review', reviewTab: 'confirmed' })}
              className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/70 transition-colors text-left"
            >
              <div className="font-bold font-mono text-emerald-700 dark:text-emerald-300">
                {confirmedCount}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Confirmed</div>
            </button>
            <button
              type="button"
              onClick={() => navigate({ section: 'review', reviewTab: 'missing' })}
              className="p-2 rounded-lg bg-orange-50/70 dark:bg-orange-950/30 hover:bg-orange-100/70 transition-colors text-left"
            >
              <div className="font-bold font-mono text-orange-700 dark:text-orange-300">
                {pendingCount}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Pending Review</div>
            </button>
            <button
              type="button"
              onClick={() => navigate({ section: 'review', reviewTab: 'unclear' })}
              className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 transition-colors text-left"
            >
              <div className="font-bold font-mono text-amber-700 dark:text-amber-300">
                {unresolvedUnclear.length}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Unclear</div>
            </button>
            <button
              type="button"
              onClick={() => navigate({ section: 'review', reviewTab: 'missing' })}
              className="p-2 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100/70 transition-colors text-left"
            >
              <div className="font-bold font-mono text-rose-700 dark:text-rose-300">
                {missingCount}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Missing</div>
            </button>
          </div>
        </div>

        {/* Interactive Clarity Dimension Breakdown */}
        <div className="lg:col-span-2 p-5 sm:p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Clarity Dimension Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any dimension to inspect the requirements and decisions contributing to its score.
            </p>
          </div>

          <div className="space-y-3">
            {dimensions.map((d) => {
              const isOpen = expandedDim === d.key;
              return (
                <div
                  key={d.key}
                  className="rounded-lg border border-[#D9E2F5]/80 dark:border-[#3B4296] bg-[#F3F6FE]/50 dark:bg-[#1A1D4D]/50 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedDim(isOpen ? null : d.key)}
                    className="w-full p-3 text-left hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]/50 transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        {d.label}
                        <span className="text-slate-400 font-mono font-normal">({d.weight})</span>
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#155EEF] dark:text-blue-400">
                        {d.score}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-[#2E3480] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#155EEF] to-[#7C3AED] transition-all duration-500"
                        style={{ width: `${d.score}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{d.desc}</div>
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 border-t border-[#D9E2F5]/70 dark:border-[#3B4296] space-y-1.5">
                      {d.contributors.length === 0 ? (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                          No specific items mapped yet.
                        </div>
                      ) : (
                        d.contributors.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => navigate(c.target)}
                            className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] hover:border-[#155EEF] flex items-center justify-between gap-2 text-left text-xs transition-colors"
                          >
                            <span className="truncate text-slate-800 dark:text-slate-200">
                              {c.label}
                            </span>
                            <span
                              className={`text-[10px] font-semibold uppercase shrink-0 ${
                                c.status === 'confirmed'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : c.status === 'unclear'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : c.status === 'pending'
                                      ? 'text-orange-600 dark:text-orange-400'
                                      : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {c.status} →
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 10 Key Information Areas (Interactive Clickable Cards) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              10 Key Information Areas
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any card to jump directly to its confirmed requirement, pending decision, or unclear phrase.
            </p>
          </div>
          <div className="text-xs font-mono font-semibold text-[#155EEF] dark:text-blue-400 tabular-nums">
            Total: {totalPoints.toFixed(1)} / 10.0 pts
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {areaCards.map((card) => {
            const Icon = card.icon;
            const style = AREA_STATUS_STYLES[card.status];
            return (
              <button
                key={card.area}
                type="button"
                onClick={() => navigate(card.target)}
                className={`p-4 rounded-xl bg-white dark:bg-[#242868] border text-left shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-3 group ${style.border}`}
              >
                <div className="space-y-2.5 w-full">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`p-2 rounded-lg ${style.iconBg}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${style.badge}`}>
                      {style.label}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#155EEF] dark:group-hover:text-blue-300 transition-colors">
                    {card.area}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {card.summary}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#D9E2F5]/70 dark:border-[#3B4296]/70 flex items-center justify-between w-full text-[11px]">
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    {card.points.toFixed(1)} pt
                  </span>
                  <span className="text-[#155EEF] dark:text-blue-400 font-medium inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    {card.status === 'confirmed' ? 'View' : 'Resolve'}
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
