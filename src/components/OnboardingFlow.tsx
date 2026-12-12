import { ArrowRight, CheckCircle2, FileSearch, GitCompare, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useState } from 'react';
import { BriefReadyLogo } from './BriefReadyLogo';

interface OnboardingFlowProps {
  onComplete: () => void;
}

const PAGES = [
  {
    step: '01',
    title: 'Understand Every Request',
    subtitle: 'Evidence-backed requirement extraction',
    description:
      'BriefReady reads raw client emails, messages, and notes to isolate explicit requirements—linking every confirmed item back to the exact supporting phrase in the original text.',
    icon: FileSearch,
    exampleLabel: 'Explicit client statement',
    exampleQuote: '"Build a modern website with online booking functionality."',
    exampleResult: 'Confirmed: Online booking functionality — linked verbatim to "online booking functionality".',
  },
  {
    step: '02',
    title: "Discover What's Missing",
    subtitle: 'Ambiguity & missing-decision detection',
    description:
      'Subjective terms like "modern", "simple", or "ASAP" are flagged separately from confirmed facts. Unstated items like deadlines, payment gateways, and revision limits are surfaced before work starts.',
    icon: ShieldAlert,
    exampleLabel: 'Never assume unstated details',
    exampleQuote: '"Make it simple and attractive. I need it ASAP."',
    exampleResult: 'Flagged: 3 ambiguous terms and missing target launch date — never converted into fake requirements.',
  },
  {
    step: '03',
    title: 'Prevent Scope Confusion',
    subtitle: 'Scope Creep Radar & version comparison',
    description:
      'Detect broad functional modules, inspect potential impact on schedule and cost, and compare updated client messages side-by-side against your baseline brief.',
    icon: GitCompare,
    exampleLabel: 'Controlled scope evolution',
    exampleQuote: 'Original: 3 pages  ->  Updated: 6 pages + admin dashboard',
    exampleResult: 'Explicit additions isolated with potential effort & timeline impact before you accept changes.',
  },
  {
    step: '04',
    title: 'Start With Confidence',
    subtitle: 'Structured brief & client clarification questions',
    description:
      'Generate prioritized client questions, an editable 20-section project brief, a confirmed-vs-pending deliverables checklist, and a clean approval preview ready to export as PDF.',
    icon: CheckCircle2,
    exampleLabel: 'Core product principle',
    exampleQuote: '"Before You Build, Make It Clear."',
    exampleResult: 'Never turn an assumption into a confirmed requirement.',
  },
];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ onComplete }) => {
  const [showSplash, setShowSplash] = useState(true);
  const [pageIdx, setPageIdx] = useState(0);

  if (showSplash) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0638D8] via-[#6D28D9] to-[#E11D74] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-lg bg-white border border-white/60 rounded-2xl p-10 text-center shadow-2xl"
        >
          <div className="flex justify-center mb-6">
            <motion.div
              animate={{ scale: [1, 1.04, 1] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            >
              <BriefReadyLogo size={56} />
            </motion.div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#0638D8]">
            BriefReady
          </h1>
          <p className="mt-2 text-base font-semibold text-[#D91B73]">
            Turn unclear project requests into clear, actionable project briefs.
          </p>
          <p className="mt-4 text-sm text-slate-600 leading-relaxed">
            AI-powered Project Brief Analysis &amp; Scope Clarity Platform.
            Separate confirmed requirements from vague wording and missing decisions—backed verbatim by original client phrases.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowSplash(false)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all shadow-sm whitespace-nowrap"
            >
              Explore How It Works
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onComplete}
              className="w-full sm:w-auto px-5 py-2.5 rounded-lg border border-[#D9E2F5] text-[#155EEF] text-sm font-semibold hover:bg-[#F3F6FE] transition-colors whitespace-nowrap"
            >
              Skip Onboarding
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const current = PAGES[pageIdx];
  const Icon = current.icon;
  const isLast = pageIdx === PAGES.length - 1;

  return (
    <div className="min-h-screen bg-[#F3F6FE] dark:bg-[#1A1D4D] flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-8 py-5 bg-gradient-to-r from-[#0638D8] via-[#6D28D9] to-[#E11D74] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BriefReadyLogo size={28} />
            <span className="font-display font-bold text-white">BriefReady</span>
          </div>
          <button
            type="button"
            onClick={onComplete}
            className="text-sm font-medium text-white/90 hover:text-white transition-colors whitespace-nowrap"
          >
            Skip
          </button>
        </div>

        <motion.div
          key={current.step}
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="p-8 sm:p-10"
        >
          <div className="flex items-center gap-3 text-xs font-mono text-[#155EEF] dark:text-blue-400 mb-3">
            <span>{current.step}.</span>
            <span aria-hidden="true">/</span>
            <span>{current.subtitle}</span>
          </div>

          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-gradient-to-br from-blue-50 to-purple-50 dark:from-blue-950/60 dark:to-purple-950/60 text-[#6D28D9] dark:text-violet-300 shrink-0">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                {current.title}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {current.description}
              </p>
            </div>
          </div>

          <div className="mt-8 p-5 rounded-xl bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
            <div className="text-xs font-medium text-[#7C3AED] dark:text-violet-400">
              {current.exampleLabel}
            </div>
            <div className="text-sm font-mono text-slate-900 dark:text-slate-100">
              {current.exampleQuote}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 pt-1">
              {current.exampleResult}
            </div>
          </div>
        </motion.div>

        <div className="px-8 py-5 border-t border-[#D9E2F5] dark:border-[#3B4296] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2" role="tablist" aria-label="Onboarding steps">
            {PAGES.map((p, i) => (
              <button
                key={p.step}
                type="button"
                onClick={() => setPageIdx(i)}
                aria-label={`Step ${i + 1}: ${p.title}`}
                className={`h-2 rounded-full transition-all ${
                  i === pageIdx
                    ? 'w-7 bg-gradient-to-r from-[#155EEF] to-[#D91B73]'
                    : 'w-2 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-3">
            {pageIdx > 0 && (
              <button
                type="button"
                onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors whitespace-nowrap"
              >
                Back
              </button>
            )}
            {!isLast ? (
              <button
                type="button"
                onClick={() => setPageIdx((i) => Math.min(PAGES.length - 1, i + 1))}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-sm font-semibold hover:from-[#1D4ED8] hover:to-[#6D28D9] transition-all whitespace-nowrap"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onComplete}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all whitespace-nowrap"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
