import { AlertTriangle, CheckCircle2, HelpCircle, X } from 'lucide-react';
import React from 'react';

export interface EvidenceTarget {
  type: 'confirmed' | 'unclear' | 'missing';
  title: string;
  classificationLabel: string;
  phrase: string;
  sourceStart: number;
  sourceEnd: number;
  verified: boolean;
  explanation: string;
  extraDetail?: string;
}

interface EvidenceModalProps {
  originalRequest: string;
  target: EvidenceTarget | null;
  onClose: () => void;
}

export const EvidenceModal: React.FC<EvidenceModalProps> = ({
  originalRequest,
  target,
  onClose,
}) => {
  if (!target) return null;

  const hasValidRange =
    target.verified &&
    target.sourceStart >= 0 &&
    target.sourceEnd > target.sourceStart &&
    target.sourceEnd <= originalRequest.length;

  const before = hasValidRange ? originalRequest.slice(0, target.sourceStart) : '';
  const match = hasValidRange ? originalRequest.slice(target.sourceStart, target.sourceEnd) : '';
  const after = hasValidRange ? originalRequest.slice(target.sourceEnd) : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B6B]/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-[#0638D8] via-[#6D28D9] to-[#D91B73] text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-pink-200">Requirement Evidence Tracker</div>
            <h3
              id="evidence-modal-title"
              className="text-base font-semibold text-white truncate"
            >
              {target.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence tracker"
            className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296]">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {target.type === 'confirmed' && (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#0891B2] dark:text-cyan-400" />
                  <span className="text-[#0891B2] dark:text-cyan-400">
                    {target.classificationLabel}
                  </span>
                </>
              )}
              {target.type === 'unclear' && (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span className="text-amber-700 dark:text-amber-400">
                    {target.classificationLabel}
                  </span>
                </>
              )}
              {target.type === 'missing' && (
                <>
                  <HelpCircle className="w-4 h-4 text-[#D91B73] dark:text-pink-400" />
                  <span className="text-[#D91B73] dark:text-pink-400">
                    {target.classificationLabel}
                  </span>
                </>
              )}
            </div>

            {target.type !== 'missing' && (
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {hasValidRange
                  ? `Verified match · chars ${target.sourceStart}–${target.sourceEnd}`
                  : 'Unverified phrase — manual review recommended'}
              </div>
            )}
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Original Client Request (Verbatim)
            </div>
            <div className="p-4 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
              {target.type === 'missing' ? (
                <span>{originalRequest}</span>
              ) : hasValidRange ? (
                <>
                  <span>{before}</span>
                  <mark
                    className={`px-1 py-0.5 rounded font-semibold ${
                      target.type === 'confirmed'
                        ? 'bg-cyan-200 text-cyan-950 dark:bg-cyan-900/70 dark:text-cyan-100'
                        : 'bg-amber-200 text-amber-950 dark:bg-amber-900/70 dark:text-amber-100'
                    }`}
                  >
                    {match}
                  </mark>
                  <span>{after}</span>
                </>
              ) : (
                <span>{originalRequest}</span>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Cited Supporting Phrase
              </div>
              {target.type === 'missing' ? (
                <p className="text-sm text-[#D91B73] dark:text-pink-400 font-medium">
                  No supporting phrase — not specified in original request.
                </p>
              ) : (
                <p className="text-sm font-mono text-slate-900 dark:text-slate-100 bg-[#F3F6FE] dark:bg-[#1A1D4D] px-3 py-2 rounded-md border border-[#D9E2F5] dark:border-[#3B4296]">
                  &ldquo;{target.phrase || 'Not found'}&rdquo;
                </p>
              )}
            </div>

            {!target.verified && target.type !== 'missing' && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                Exact character position could not be matched verbatim in the original request. Please inspect the request text directly before confirming.
              </div>
            )}

            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Classification Rationale
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {target.explanation}
              </p>
              {target.extraDetail && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {target.extraDetail}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[#D9E2F5] dark:border-[#3B4296] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-sm font-medium hover:from-[#1D4ED8] hover:to-[#6D28D9] transition-all"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
