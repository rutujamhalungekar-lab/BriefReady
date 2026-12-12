import { Moon, RotateCcw, Shield, Sun, Trash2, UserCog } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { parseApiJsonResponse } from '../ai/aiService';
import { AppSettings, GeminiModelName, OpenAIModelName } from '../types/briefready';

interface SettingsPanelProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onReplayOnboarding: () => void;
  onClearAllProjects: () => void;
  onOpenAccountSettings: () => void;
  projectCount: number;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  onUpdateSettings,
  onReplayOnboarding,
  onClearAllProjects,
  onOpenAccountSettings,
  projectCount,
}) => {
  const [serverOpenAIReady, setServerOpenAIReady] = useState<boolean | null>(null);
  const [serverGeminiReady, setServerGeminiReady] = useState<boolean | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    fetch('/api/health')
      .then((r) =>
        parseApiJsonResponse<{ openaiConfigured?: boolean; geminiConfigured?: boolean }>(
          r,
          'API health check'
        )
      )
      .then((d) => {
        setServerOpenAIReady(Boolean(d?.openaiConfigured));
        setServerGeminiReady(Boolean(d?.geminiConfigured));
      })
      .catch(() => {
        setServerOpenAIReady(false);
        setServerGeminiReady(false);
      });
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Workspace Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure AI provider mode, theme appearance, privacy defaults, and workspace storage.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAccountSettings}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-semibold hover:from-[#1D4ED8] hover:to-[#6D28D9] transition-all whitespace-nowrap shrink-0"
        >
          <UserCog className="w-3.5 h-3.5" />
          Account &amp; Password Settings
        </button>
      </div>

      {/* AI Provider Configuration */}
      <div className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              AI Analysis Provider
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              Google Free Tier Active
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Gemini Flash Latest is BriefReady&rsquo;s primary AI provider under the Google Cloud Free Tier. No OpenAI account, paid credits, or OpenAI API key required.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, aiProvider: 'gemini' })}
            className={`p-4 rounded-xl border text-left transition-colors ${
              settings.aiProvider === 'gemini'
                ? 'border-[#155EEF] bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                : 'border-[#D9E2F5] dark:border-[#3B4296] hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gemini Flash Latest (Primary · Free Tier)
              </div>
              <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 rounded px-1.5 py-0.2">
                Free Tier
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {serverGeminiReady === true
                ? 'Google Gemini Flash active with structured JSON responses and verification.'
                : serverGeminiReady === false
                  ? 'Configured on backend via GEMINI_API_KEY.'
                  : 'Checking server availability...'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, aiProvider: 'mock' })}
            className={`p-4 rounded-xl border text-left transition-colors ${
              settings.aiProvider === 'mock'
                ? 'border-[#155EEF] bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                : 'border-[#D9E2F5] dark:border-[#3B4296] hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Offline Demonstration AI (Mock Mode)
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Deterministic demonstration analysis with sample data. Not real AI. Requires no API keys.
            </div>
          </button>
        </div>

        {settings.aiProvider === 'gemini' && (
          <div className="pt-2">
            <label
              htmlFor="gemini-model-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Selected Free-Tier Model
            </label>
            <select
              id="gemini-model-select"
              value={settings.geminiModel}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  geminiModel: e.target.value as GeminiModelName,
                })
              }
              className="w-full sm:w-80 px-3.5 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="gemini-3.5-flash">Gemini Flash Latest (Recommended · Free Tier)</option>
              <option value="gemini-3.5-flash-lite">Gemini Flash-Lite Latest (Fast Lightweight · Free Tier)</option>
            </select>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Paid models (such as Gemini 4 Neon or Carbon) are not selected. OpenAI is disabled by default.
            </p>
          </div>
        )}
      </div>

      {/* Appearance */}
      <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Theme Appearance
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Switch between crisp Cloud Blue light mode and Royal Indigo dark mode.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] rounded-lg">
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              settings.theme === 'light'
                ? 'bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              settings.theme === 'dark'
                ? 'bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </div>

      {/* Privacy & Export Preferences */}
      <div className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Privacy &amp; Export Preferences
        </h2>

        <label className="flex items-start justify-between gap-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <div>
            <div>Automatically save analysed briefs to my private account</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              When off, analyses remain temporary session drafts until you click Save Project to Account.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoSaveProjects}
            onChange={(e) =>
              onUpdateSettings({ ...settings, autoSaveProjects: e.target.checked })
            }
            className="h-4 w-4 mt-1 accent-[#7C3AED]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <span>Include verbatim evidence phrases inside exported PDF briefs</span>
          <input
            type="checkbox"
            checked={settings.includeEvidenceInPdf}
            onChange={(e) =>
              onUpdateSettings({ ...settings, includeEvidenceInPdf: e.target.checked })
            }
            className="h-4 w-4 accent-[#7C3AED]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <span>Include non-binding review disclaimer on exported documents</span>
          <input
            type="checkbox"
            checked={settings.includeDisclaimerInExports}
            onChange={(e) =>
              onUpdateSettings({ ...settings, includeDisclaimerInExports: e.target.checked })
            }
            className="h-4 w-4 accent-[#7C3AED]"
          />
        </label>
      </div>

      {/* Data Storage & Onboarding */}
      <div className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0891B2]" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Private Workspace Data &amp; Onboarding
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Active briefs in your private workspace ({projectCount}). Saved projects are encrypted in transit and isolated strictly to your authenticated user ID.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay Onboarding
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAllProjects();
                  setConfirmClear(false);
                }}
                className="px-4 py-2 rounded-lg bg-[#D91B73] text-white text-xs font-medium"
              >
                Confirm Delete All My Projects
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 rounded-lg text-xs text-slate-500"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-pink-200 dark:border-pink-900/60 text-xs font-medium text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete All My Projects
            </button>
          )}
        </div>
      </div>

      {/* About & Privacy */}
      <div className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          About BriefReady
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          BriefReady — &ldquo;Turn unclear project requests into clear, actionable project briefs.&rdquo; Built to separate verified client facts from assumptions, detect scope creep early, and keep human review mandatory before sharing. API keys remain strictly on the server, and request text is never logged.
        </p>
      </div>
    </div>
  );
};
