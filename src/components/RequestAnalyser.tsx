import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { DEMO_REQUESTS } from '../data/demoRequests';
import { InputDraft, clearInputDraft, loadInputDraft, saveInputDraft } from '../storage/projectStore';
import { AIProviderType, GeminiModelName, OpenAIModelName } from '../types/briefready';

interface RequestAnalyserProps {
  aiProvider: AIProviderType;
  openaiModel: OpenAIModelName;
  geminiModel: GeminiModelName;
  isAnalyzing: boolean;
  analysisStageIndex: number;
  analysisStageLabel: string;
  analysisError: { message: string; fallbackAvailable?: boolean } | null;
  onAnalyse: (params: {
    name: string;
    category: string;
    contextNotes: string;
    originalRequest: string;
    overrideProvider?: AIProviderType;
  }) => void;
  onDismissError: () => void;
  prefillDemoId?: string | null;
  onClearPrefill?: () => void;
}

const PIPELINE_STAGES = [
  'Reading original request',
  'Extracting explicit requirements',
  'Detecting ambiguous wording & missing decisions',
  'Verifying evidence & calculating readiness',
];

export const RequestAnalyser: React.FC<RequestAnalyserProps> = ({
  aiProvider,
  openaiModel,
  geminiModel,
  isAnalyzing,
  analysisStageIndex,
  analysisStageLabel,
  analysisError,
  onAnalyse,
  onDismissError,
  prefillDemoId,
  onClearPrefill,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [contextNotes, setContextNotes] = useState('');
  const [requestText, setRequestText] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (prefillDemoId) {
      const demo = DEMO_REQUESTS.find((d) => d.id === prefillDemoId);
      if (demo) {
        setName(demo.name);
        setCategory(demo.category);
        setContextNotes(demo.contextNotes);
        setRequestText(demo.requestText);
        setValidationError(null);
      }
      onClearPrefill?.();
      return;
    }

    const existingDraft = loadInputDraft();
    if (existingDraft && !requestText) {
      setName(existingDraft.name);
      setCategory(existingDraft.category);
      setContextNotes(existingDraft.contextNotes);
      setRequestText(existingDraft.requestText);
    }
  }, [prefillDemoId, onClearPrefill]);

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setRequestText((prev) => (prev ? `${prev}\n${clip}` : clip));
        setValidationError(null);
      }
    } catch {
      textareaRef.current?.focus();
      setDraftNotice('Use Ctrl+V / Cmd+V inside the text box to paste from clipboard.');
      setTimeout(() => setDraftNotice(null), 3000);
    }
  };

  const handleSelectAll = () => {
    if (textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  };

  const handleClear = () => {
    setRequestText('');
    setValidationError(null);
    clearInputDraft();
  };

  const handleSaveDraft = () => {
    const draft: InputDraft = {
      name,
      category,
      contextNotes,
      requestText,
      savedAt: new Date().toISOString(),
    };
    saveInputDraft(draft);
    setDraftNotice('Draft saved locally.');
    setTimeout(() => setDraftNotice(null), 2500);
  };

  const handleLoadSample = (demoId: string) => {
    const demo = DEMO_REQUESTS.find((d) => d.id === demoId);
    if (!demo) return;
    setName(demo.name);
    setCategory(demo.category);
    setContextNotes(demo.contextNotes);
    setRequestText(demo.requestText);
    setValidationError(null);
    onDismissError();
  };

  const handleSubmit = (overrideProvider?: AIProviderType) => {
    const trimmed = requestText.trim();
    if (!trimmed) {
      setValidationError(
        'Cannot analyse an empty request. Please paste the client message or choose a sample request.'
      );
      return;
    }
    if (!consentChecked) {
      setValidationError(
        'Please tick "I consent to AI processing of this text" before starting analysis.'
      );
      return;
    }
    setValidationError(null);
    onAnalyse({
      name,
      category,
      contextNotes,
      originalRequest: requestText, // Preserve exact original wording and spacing
      overrideProvider,
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-[#D9E2F5] dark:border-[#3B4296]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Create a New Project Brief
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Paste the raw client request below. BriefReady preserves original wording verbatim and never rewrites it.
          </p>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 whitespace-nowrap">
          <span>{isOnline ? 'Network online' : 'Offline mode'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#155EEF] dark:text-blue-400">
            {aiProvider === 'openai'
              ? `OpenAI (${openaiModel})`
              : aiProvider === 'gemini'
                ? `Gemini (${geminiModel})`
                : 'Offline Demonstration AI'}
          </span>
        </div>
      </div>

      {/* Sample Demonstration Presets */}
      <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] p-5 space-y-3">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Example Client Requests
        </div>
        <div className="flex flex-wrap gap-2">
          {DEMO_REQUESTS.map((demo) => (
            <button
              key={demo.id}
              type="button"
              disabled={isAnalyzing}
              onClick={() => handleLoadSample(demo.id)}
              className="px-3.5 py-2 rounded-lg border border-[#155EEF]/30 dark:border-blue-700/60 bg-blue-50/70 dark:bg-blue-950/30 text-xs font-semibold text-[#155EEF] dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <div className="rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="project-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Project Name (optional)
            </label>
            <input
              id="project-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Bakery Website"
              disabled={isAnalyzing}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
            />
          </div>

          <div>
            <label
              htmlFor="project-category"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Project Category (optional)
            </label>
            <input
              id="project-category"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g., E-Commerce, Mobile App, Small Business"
              disabled={isAnalyzing}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
            />
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="client-request-text"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Client Request Text
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePaste}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste
              </button>
              <button
                type="button"
                onClick={handleSelectAll}
                disabled={isAnalyzing || !requestText}
                className="px-2.5 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors disabled:opacity-40 whitespace-nowrap"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={handleClear}
                disabled={isAnalyzing || !requestText}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40 transition-colors disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>
          </div>

          <textarea
            ref={textareaRef}
            id="client-request-text"
            rows={7}
            value={requestText}
            onChange={(e) => {
              setRequestText(e.target.value);
              if (validationError) setValidationError(null);
            }}
            disabled={isAnalyzing}
            placeholder="Paste the client's project request here..."
            className="w-full px-4 py-3 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
          />

          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Original wording is preserved verbatim for exact evidence citation.
            </span>
            <span className="font-mono tabular-nums">
              {requestText.length.toLocaleString()} chars ·{' '}
              {requestText.trim() ? requestText.trim().split(/\s+/).length : 0} words
            </span>
          </div>
        </div>

        <div>
          <label
            htmlFor="context-notes"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Optional Context or Notes
          </label>
          <textarea
            id="context-notes"
            rows={2}
            value={contextNotes}
            onChange={(e) => setContextNotes(e.target.value)}
            disabled={isAnalyzing}
            placeholder="Optional call notes, channel context, or known constraints..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
          />
        </div>

        {/* Proposal Section 6 & 13: Explicit Consent + Redaction Tip + No-Storage Default */}
        <div className="p-4 rounded-xl bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2.5">
          <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-[#155EEF] dark:text-blue-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-slate-800 dark:text-slate-200">Privacy &amp; Redaction Tip:</strong>{' '}
              Remove phone numbers, passwords, or private API keys before pasting.{' '}
              {aiProvider === 'gemini'
                ? 'Request text is sent securely to the server-side Gemini Flash (Free Tier) provider and is not stored in logs or saved automatically.'
                : 'Offline Demonstration Mode runs locally in your browser.'}
            </span>
          </div>
          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => {
                setConsentChecked(e.target.checked);
                if (validationError) setValidationError(null);
              }}
              disabled={isAnalyzing}
              className="h-4 w-4 rounded accent-[#7C3AED]"
            />
            <span>I consent to AI processing of this text</span>
          </label>
        </div>

        {validationError && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 flex items-start gap-2.5 text-sm text-pink-800 dark:text-pink-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{validationError}</span>
          </div>
        )}

        {analysisError && (
          <div
            role="alert"
            className="p-4 rounded-lg bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 space-y-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-pink-800 dark:text-pink-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-medium">Analysis could not be completed</div>
                <p className="mt-0.5 text-xs opacity-90">{analysisError.message}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSubmit('gemini')}
                className="px-3.5 py-1.5 rounded-md bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-xs font-medium hover:from-[#BE1563] hover:to-[#DC491B] transition-all"
              >
                Retry Gemini Flash
              </button>
              {analysisError.fallbackAvailable && (
                <button
                  type="button"
                  onClick={() => handleSubmit('mock')}
                  className="px-3.5 py-1.5 rounded-md border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-slate-800 dark:text-slate-100 text-xs font-medium hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors"
                >
                  Run with Offline Demonstration AI
                </button>
              )}
            </div>
          </div>
        )}

        {/* Real Processing Stages */}
        {isAnalyzing && (
          <div className="p-5 rounded-xl bg-gradient-to-r from-[#0638D8] via-[#6D28D9] to-[#D91B73] text-white space-y-3">
            <div className="flex items-center gap-2.5 text-sm font-medium text-white">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{analysisStageLabel}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {PIPELINE_STAGES.map((stage, i) => {
                const done = i < analysisStageIndex;
                const active = i === analysisStageIndex;
                return (
                  <div
                    key={stage}
                    className={`flex items-center gap-2 text-xs ${
                      done
                        ? 'text-cyan-200 font-medium'
                        : active
                          ? 'text-white font-semibold'
                          : 'text-white/60'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{stage}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              Save Draft
            </button>
            {draftNotice && (
              <span className="text-xs text-[#0891B2] dark:text-cyan-400">{draftNotice}</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all shadow-sm disabled:opacity-60 whitespace-nowrap"
          >
            {isAnalyzing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Analyse Request
          </button>
        </div>
      </div>
    </div>
  );
};
