import {
  AIProviderType,
  AppSettings,
  GeminiModelName,
  OpenAIModelName,
  ProjectRecord,
} from '../types/briefready';

const PROJECTS_KEY = 'briefready_projects_v1';
const SETTINGS_KEY = 'briefready_settings_v1';
const DRAFT_KEY = 'briefready_input_draft_v1';

const VALID_PROVIDERS = new Set<AIProviderType>(['gemini', 'mock', 'openai']);
const VALID_OPENAI_MODELS = new Set<OpenAIModelName>([
  'gpt-4o-mini',
  'gpt-4o',
  'gpt-4.1-mini',
  'gpt-4.1',
]);
const VALID_GEMINI_MODELS = new Set<GeminiModelName>([
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
]);

export const DEFAULT_SETTINGS: AppSettings = {
  aiProvider: 'gemini',
  openaiModel: 'gpt-4o-mini',
  geminiModel: 'gemini-3.5-flash',
  theme: 'light',
  autoSaveProjects: true,
  includeEvidenceInPdf: true,
  includeDisclaimerInExports: true,
  onboardingCompleted: false,
};

export interface InputDraft {
  name: string;
  category: string;
  contextNotes: string;
  requestText: string;
  savedAt: string;
}

function normalizeStoredProjects(parsed: unknown): ProjectRecord[] {
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((p): p is Partial<ProjectRecord> => Boolean(p && typeof p === 'object' && p.id))
    .map((p) => ({
      ...(p as ProjectRecord),
      confirmedRequirements: Array.isArray(p.confirmedRequirements)
        ? p.confirmedRequirements
        : [],
      unverifiedItems: Array.isArray(p.unverifiedItems) ? p.unverifiedItems : [],
      unclearRequirements: Array.isArray(p.unclearRequirements) ? p.unclearRequirements : [],
      missingDecisions: Array.isArray(p.missingDecisions) ? p.missingDecisions : [],
      constraints: Array.isArray(p.constraints) ? p.constraints : [],
      risks: Array.isArray(p.risks) ? p.risks : [],
      impacts: Array.isArray(p.impacts) ? p.impacts : [],
      clientQuestions: Array.isArray(p.clientQuestions) ? p.clientQuestions : [],
      deliverables: Array.isArray(p.deliverables) ? p.deliverables : [],
      versions: Array.isArray(p.versions) ? p.versions : [],
      readiness: {
        overallScore: Number(p.readiness?.overallScore ?? 0),
        scopeClarity: Number(p.readiness?.scopeClarity ?? 0),
        deliverableClarity: Number(p.readiness?.deliverableClarity ?? 0),
        deadlineClarity: Number(p.readiness?.deadlineClarity ?? 0),
        responsibilityClarity: Number(p.readiness?.responsibilityClarity ?? 0),
        technicalClarity: Number(p.readiness?.technicalClarity ?? 0),
        acceptanceCriteriaClarity: Number(p.readiness?.acceptanceCriteriaClarity ?? 0),
        explanation: p.readiness?.explanation || '',
        unresolvedBlockers: Array.isArray(p.readiness?.unresolvedBlockers)
          ? p.readiness.unresolvedBlockers
          : [],
        recommendations: Array.isArray(p.readiness?.recommendations)
          ? p.readiness.recommendations
          : [],
        informationAreas: Array.isArray(p.readiness?.informationAreas)
          ? p.readiness.informationAreas
          : [],
        bandLabel: p.readiness?.bandLabel || 'Needs clarification',
      },
    }));
}

export function loadProjects(): ProjectRecord[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    return normalizeStoredProjects(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveProjects(projects: ProjectRecord[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Storage quota error ignored cleanly
  }
}

export function loadUserProjectsCache(uid: string): ProjectRecord[] {
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(`${PROJECTS_KEY}_${uid}`);
    if (!raw) return [];
    return normalizeStoredProjects(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveUserProjectsCache(uid: string, projects: ProjectRecord[]): void {
  if (!uid) return;
  try {
    localStorage.setItem(`${PROJECTS_KEY}_${uid}`, JSON.stringify(projects));
  } catch {
    // Storage quota error ignored cleanly
  }
}

export function clearUserProjectsCache(uid: string): void {
  if (!uid) return;
  try {
    localStorage.removeItem(`${PROJECTS_KEY}_${uid}`);
  } catch {
    // Ignore
  }
}

export function clearAllProjects(): void {
  try {
    localStorage.removeItem(PROJECTS_KEY);
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const decoded = JSON.parse(raw);
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      return DEFAULT_SETTINGS;
    }
    const parsed = { ...DEFAULT_SETTINGS, ...decoded };
    if (!VALID_PROVIDERS.has(parsed.aiProvider) || parsed.aiProvider === 'openai') {
      parsed.aiProvider = 'gemini';
    }
    if (!VALID_OPENAI_MODELS.has(parsed.openaiModel)) {
      parsed.openaiModel = DEFAULT_SETTINGS.openaiModel;
    }
    if (
      (parsed.geminiModel as string) === 'gemini-3.1-flash-lite' ||
      (parsed.geminiModel as string) === 'gemini-4-hydrogen'
    ) {
      parsed.geminiModel = 'gemini-3.5-flash';
    }
    if (!VALID_GEMINI_MODELS.has(parsed.geminiModel)) {
      parsed.geminiModel = DEFAULT_SETTINGS.geminiModel;
    }
    if (parsed.theme !== 'light' && parsed.theme !== 'dark') {
      parsed.theme = DEFAULT_SETTINGS.theme;
    }
    parsed.autoSaveProjects = Boolean(parsed.autoSaveProjects);
    parsed.includeEvidenceInPdf = Boolean(parsed.includeEvidenceInPdf);
    parsed.includeDisclaimerInExports = Boolean(parsed.includeDisclaimerInExports);
    parsed.onboardingCompleted = Boolean(parsed.onboardingCompleted);
    return parsed;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadInputDraft(): InputDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const decoded = JSON.parse(raw);
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      return null;
    }
    return decoded as InputDraft;
  } catch {
    return null;
  }
}

export function saveInputDraft(draft: InputDraft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore
  }
}

export function clearInputDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore
  }
}
