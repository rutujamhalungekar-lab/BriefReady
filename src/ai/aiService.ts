import { calculateReadinessScore } from '../risk/readinessCalculator';
import {
  AIProviderType,
  ClientQuestion,
  ConfirmedRequirement,
  DeliverableItem,
  ExtractedConstraint,
  GeminiModelName,
  ImpactItem,
  MissingDecision,
  OpenAIModelName,
  PriorityLevel,
  ProjectBriefDocument,
  ProjectRecord,
  RiskSeverity,
  ScopeComparisonResult,
  ScopeRisk,
  UnclearRequirement,
} from '../types/briefready';
import { auth } from '../firebase';
import { verifyEvidencePhrase } from './evidenceVerifier';
import { runMockAnalysis, runMockComparison } from './mockProvider';
import {
  applyDecisionStatusAndPropagate,
  buildClientMessageDraft,
  buildFinalClarificationChecklist,
  computeDecisionKey,
  deduplicateAndLinkQuestions,
  isDecisionConfirmed,
  normalizeDecisionStatus,
} from './questionAndDecisionEngine';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export interface AnalyzeRequestInput {
  name?: string;
  category?: string;
  contextNotes?: string;
  originalRequest: string;
  provider: AIProviderType;
  openaiModel: OpenAIModelName;
  geminiModel: GeminiModelName;
  autoSave?: boolean;
  onStageChange?: (stageIndex: number, label: string) => void;
}

export interface AnalyzeError {
  message: string;
  fallbackAvailable?: boolean;
}

export class ApiResponseError extends Error {
  fallbackAvailable: boolean;
  code?: string;
  status?: number;

  constructor(
    message: string,
    options: { fallbackAvailable?: boolean; code?: string; status?: number } = {}
  ) {
    super(message);
    this.name = 'ApiResponseError';
    this.fallbackAvailable = options.fallbackAvailable ?? true;
    this.code = options.code;
    this.status = options.status;
  }
}

export async function parseApiJsonResponse<T = Record<string, unknown>>(
  response: Response,
  endpointLabel = 'AI service'
): Promise<T> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    throw new ApiResponseError(
      `Unable to read response from ${endpointLabel} (HTTP ${response.status}). Please retry or use Offline Demonstration AI.`,
      { fallbackAvailable: true, code: 'RESPONSE_READ_ERROR', status: response.status }
    );
  }

  const trimmed = rawText.trim();
  const looksLikeHtml =
    trimmed.startsWith('<') ||
    /<!doctype\s+html/i.test(trimmed) ||
    /<html[\s>]/i.test(trimmed);

  if (looksLikeHtml) {
    const message =
      response.status === 200 || response.status === 404
        ? `${endpointLabel} returned a web page instead of JSON (HTTP ${response.status}). Check that the backend API server is running and try again, or use Offline Demonstration AI.`
        : `${endpointLabel} returned an HTML error page (HTTP ${response.status}). The server may be temporarily busy—please retry or use Offline Demonstration AI.`;
    throw new ApiResponseError(message, {
      fallbackAvailable: true,
      code: 'HTML_ERROR_RESPONSE',
      status: response.status,
    });
  }

  const isJsonContentType =
    contentType.includes('application/json') || contentType.includes('+json');

  if (!trimmed) {
    throw new ApiResponseError(
      `${endpointLabel} returned an empty response (HTTP ${response.status}). Please retry or use Offline Demonstration AI.`,
      { fallbackAvailable: true, code: 'EMPTY_RESPONSE', status: response.status }
    );
  }

  if (!isJsonContentType && !trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    throw new ApiResponseError(
      `${endpointLabel} returned an unexpected non-JSON response (${contentType || 'unknown format'}, HTTP ${response.status}).`,
      { fallbackAvailable: true, code: 'NON_JSON_RESPONSE', status: response.status }
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(trimmed);
  } catch {
    throw new ApiResponseError(
      `${endpointLabel} returned invalid JSON (HTTP ${response.status}). Please retry or use Offline Demonstration AI.`,
      { fallbackAvailable: true, code: 'INVALID_JSON_RESPONSE', status: response.status }
    );
  }

  const payloadObj =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;

  if (!response.ok) {
    const serverMessage =
      typeof payloadObj?.error === 'string' && payloadObj.error.trim()
        ? payloadObj.error.trim()
        : `${endpointLabel} failed with HTTP ${response.status}.`;
    throw new ApiResponseError(serverMessage, {
      fallbackAvailable:
        typeof payloadObj?.fallbackAvailable === 'boolean' ? payloadObj.fallbackAvailable : true,
      code: typeof payloadObj?.code === 'string' ? payloadObj.code : `HTTP_${response.status}`,
      status: response.status,
    });
  }

  if (!payloadObj) {
    throw new ApiResponseError(
      `${endpointLabel} returned an unexpected JSON structure.`,
      { fallbackAvailable: true, code: 'UNEXPECTED_JSON_SHAPE', status: response.status }
    );
  }

  return payloadObj as T;
}

function normalizePriority(val: string | undefined): PriorityLevel {
  const lower = (val || '').toLowerCase();
  if (lower.includes('crit')) return 'critical';
  if (lower.includes('opt') || lower.includes('low')) return 'optional';
  return 'important';
}

function normalizeSeverity(val: string | undefined): RiskSeverity {
  const lower = (val || '').toLowerCase();
  if (lower.includes('high') || lower.includes('crit')) return 'high';
  if (lower.includes('low')) return 'low';
  return 'medium';
}

function normalizeImpactCategory(val: string | undefined): ImpactItem['category'] {
  const lower = (val || '').toLowerCase();
  if (lower.includes('cost') || lower.includes('budget')) return 'Project cost';
  if (lower.includes('sched') || lower.includes('dead') || lower.includes('time')) return 'Delivery schedule';
  if (lower.includes('arch') || lower.includes('tech')) return 'Technical architecture';
  if (lower.includes('expect') || lower.includes('client')) return 'Client expectations';
  if (lower.includes('test') || lower.includes('qa')) return 'Testing';
  if (lower.includes('maint')) return 'Maintenance';
  return 'Development effort';
}

function parseStructuredPayload(
  raw: Record<string, any>,
  input: AnalyzeRequestInput,
  modelUsed: string,
  providerUsed: 'openai' | 'gemini'
): Omit<ProjectRecord, 'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions'> {
  const text = input.originalRequest;

  const allParsedConfirmed: ConfirmedRequirement[] = Array.isArray(raw.confirmed_requirements)
    ? raw.confirmed_requirements.map((item: any, idx: number) => {
        const phrase = String(item?.original_phrase || '').trim();
        const verified = verifyEvidencePhrase(text, phrase);
        const classification =
          item?.classification === 'Developer Proposed' || item?.confidence === 'developer_proposed'
            ? 'Developer Proposed'
            : item?.classification === 'Contradictory'
              ? 'Contradictory'
              : 'Confirmed';
        return {
          id: String(item?.id || `req-${idx + 1}`),
          title: String(item?.title || 'Untitled Requirement'),
          description: String(item?.description || ''),
          category: String(item?.category || 'Features'),
          originalPhrase: verified.matchedPhrase || phrase,
          sourceStart: verified.sourceStart,
          sourceEnd: verified.sourceEnd,
          confidence: classification === 'Developer Proposed' ? 'developer_proposed' : 'explicit',
          classification,
          evidenceExplanation: String(
            item?.evidence_explanation || 'Extracted from explicit client wording.'
          ),
          verified: verified.verified,
          userEdited: false,
        };
      })
    : [];

  // Proposal Page 9 Traceability Rule:
  // If a Confirmed item's supporting phrase cannot be matched verbatim, move it out of Confirmed into unverifiedItems ("Needs Review").
  const verifiedConfirmedPool = allParsedConfirmed.filter((c) => c.verified);
  const unverifiedItems = allParsedConfirmed.filter((c) => !c.verified);

  const rawUnclear: UnclearRequirement[] = Array.isArray(raw.unclear_requirements)
    ? raw.unclear_requirements.map((item: any, idx: number) => {
        const phrase = String(item?.phrase || '').trim();
        const verified = verifyEvidencePhrase(text, phrase);
        const resolvedPhrase = verified.matchedPhrase || phrase;
        const suggestedQuestion = String(item?.suggested_question || '');
        return {
          id: String(item?.id || `unc-${idx + 1}`),
          decisionKey: computeDecisionKey(`${resolvedPhrase} ${suggestedQuestion}`),
          phrase: resolvedPhrase,
          sourceStart: verified.sourceStart,
          sourceEnd: verified.sourceEnd,
          verified: verified.verified,
          reason: String(item?.reason || 'Ambiguous wording requires clarification.'),
          clarificationNeeded: String(item?.clarification_needed || 'Specific criteria required.'),
          suggestedQuestion,
          potentialImpact: String(item?.potential_impact || ''),
          resolutionStatus: 'pending',
          userEdited: false,
        };
      })
    : [];

  // Proposal Page 9 Consistency Check: An item cannot appear in both Confirmed and Unclear.
  const unclearPhraseSet = new Set(
    rawUnclear.map((u) => u.phrase.trim().toLowerCase()).filter(Boolean)
  );
  const confirmedRequirements = verifiedConfirmedPool.filter(
    (c) => !unclearPhraseSet.has(c.originalPhrase.trim().toLowerCase())
  );
  const unclearRequirements = rawUnclear;

  const rawMissingDecisions: MissingDecision[] = Array.isArray(raw.missing_decisions)
    ? raw.missing_decisions.map((item: any, idx: number) => {
        const id = String(item?.id || `mis-${idx + 1}`);
        const field = String(item?.field || 'Unspecified Decision');
        const suggestedQuestion = String(item?.suggested_question || '');
        return {
          id,
          decisionKey: computeDecisionKey(`${field} ${suggestedQuestion}`),
          field,
          reason: String(item?.reason || ''),
          suggestedQuestion,
          priority: normalizePriority(item?.priority),
          potentialImpact: String(item?.potential_impact || ''),
          resolutionStatus: 'pending',
          relatedDecisionIds: [id],
          userEdited: false,
        };
      })
    : [];

  const constraints: ExtractedConstraint[] = Array.isArray(raw.constraints)
    ? raw.constraints.map((c: any, idx: number) => {
        const phrase = String(c?.original_phrase || '').trim();
        const verified = phrase ? verifyEvidencePhrase(text, phrase).verified : false;
        return {
          id: `con-${idx + 1}`,
          label: String(c?.label || 'Constraint'),
          value: String(c?.value || 'To be confirmed.'),
          originalPhrase: phrase,
          verified,
        };
      })
    : [];

  const risks: ScopeRisk[] = Array.isArray(raw.risks)
    ? raw.risks.map((r: any, idx: number) => ({
        id: String(r?.id || `rsk-${idx + 1}`),
        title: String(r?.title || 'Scope Risk'),
        description: String(r?.description || ''),
        relatedRequirementIds: Array.isArray(r?.related_requirement_ids)
          ? r.related_requirement_ids.map(String)
          : [],
        evidencePhrases: Array.isArray(r?.evidence_phrases) ? r.evidence_phrases.map(String) : [],
        severity: normalizeSeverity(r?.severity),
        potentialConsequence: String(r?.potential_consequence || ''),
        recommendedAction: String(r?.recommended_action || ''),
        suggestedQuestion: String(r?.suggested_question || ''),
      }))
    : [];

  const impacts: ImpactItem[] = Array.isArray(raw.impacts)
    ? raw.impacts.map((imp: any, idx: number) => ({
        id: String(imp?.id || `imp-${idx + 1}`),
        issue: String(imp?.issue || 'Unresolved Decision'),
        explanation: String(imp?.explanation || ''),
        category: normalizeImpactCategory(imp?.category),
        severity: normalizeSeverity(imp?.severity),
        recommendedAction: String(imp?.recommended_action || ''),
        isFactOrPotential: 'potential_impact',
      }))
    : [];

  const rawQuestions: ClientQuestion[] = Array.isArray(raw.client_questions)
    ? raw.client_questions.map((q: any, idx: number) => {
        const pri = normalizePriority(q?.priority);
        return {
          id: String(q?.id || `q-${idx + 1}`),
          question: String(q?.question || ''),
          priority: pri,
          reason: String(q?.reason || ''),
          relatedRequirementOrDecision: String(q?.related_decision_id || 'Requirement Clarification'),
          potentialImpact: String(q?.potential_impact || ''),
          selected: pri !== 'optional',
          editedByUser: false,
        };
      })
    : [];

  const { missingDecisions, clientQuestions } = deduplicateAndLinkQuestions({
    missingDecisions: rawMissingDecisions,
    unclearRequirements,
    rawQuestions,
  });

  const rawBrief =
    raw.project_brief && typeof raw.project_brief === 'object' && !Array.isArray(raw.project_brief)
      ? raw.project_brief
      : {};
  const deliverables: DeliverableItem[] = [
    ...(Array.isArray(rawBrief.deliverables) && rawBrief.deliverables.length > 0
      ? rawBrief.deliverables.map((d: string, i: number) => ({
          id: `del-c-${i + 1}`,
          title: String(d),
          completed: false,
          confirmationStatus: 'confirmed' as const,
          userEdited: false,
        }))
      : confirmedRequirements
          .filter((c) => !/budget|deadline|responsibilit/i.test(c.category))
          .map((c, i) => ({
            id: `del-c-${i + 1}`,
            title: c.title,
            completed: false,
            confirmationStatus: 'confirmed' as const,
            userEdited: false,
          }))),
    ...missingDecisions.slice(0, 5).map((m, i) => ({
      id: `del-p-${i + 1}`,
      decisionId: m.id,
      title: `${m.field} (confirmation needed)`,
      completed: false,
      confirmationStatus: 'pending_confirmation' as const,
      userEdited: false,
    })),
  ];

  const readiness = calculateReadinessScore({
    confirmed: confirmedRequirements,
    unclear: unclearRequirements,
    missing: missingDecisions,
    constraints,
    deliverables,
    questions: clientQuestions,
  });

  const clientMessageDraft = buildClientMessageDraft(clientQuestions);

  const defaultAssumptions = [
    ...unclearRequirements.map(
      (u) => `Clarify "${u.phrase}" (${u.clarificationNeeded}) prior to design or build sign-off.`
    ),
    ...missingDecisions
      .filter((m) => m.priority === 'critical')
      .map((m) => `${m.field} remains open and requires explicit client confirmation.`),
  ];

  const brief: ProjectBriefDocument = {
    projectTitle: input.name?.trim() || String(raw.project_title || 'Project Clarity Brief'),
    projectOverview: String(raw.project_overview || ''),
    problemStatement: String(
      rawBrief.problem_statement ||
        raw.project_overview ||
        'To be confirmed.'
    ),
    projectObjective: String(rawBrief.objective || 'To be confirmed.'),
    targetAudience: String(rawBrief.target_audience || 'To be confirmed.'),
    confirmedScope: Array.isArray(rawBrief.confirmed_scope)
      ? rawBrief.confirmed_scope.map(String)
      : confirmedRequirements.map((c) => `${c.title} — "${c.originalPhrase}"`),
    functionalRequirements: Array.isArray(rawBrief.functional_requirements)
      ? rawBrief.functional_requirements.map(String)
      : [],
    nonFunctionalRequirements: Array.isArray(rawBrief.non_functional_requirements)
      ? rawBrief.non_functional_requirements.map(String)
      : [],
    designRequirements: Array.isArray(rawBrief.design_requirements)
      ? rawBrief.design_requirements.map(String)
      : [],
    technicalRequirements: Array.isArray(rawBrief.technical_requirements)
      ? rawBrief.technical_requirements.map(String)
      : [],
    deliverables: Array.isArray(rawBrief.deliverables) ? rawBrief.deliverables.map(String) : [],
    contentResponsibilities: String(rawBrief.content_responsibilities || 'To be confirmed.'),
    clientResponsibilities: String(rawBrief.client_responsibilities || 'To be confirmed.'),
    developerResponsibilities: String(rawBrief.developer_responsibilities || 'To be confirmed.'),
    projectConstraints: Array.isArray(rawBrief.constraints)
      ? rawBrief.constraints.map(String)
      : constraints.map((c) => `${c.label}: ${c.value}`),
    deadline: String(rawBrief.deadline || 'To be confirmed.'),
    budget: String(rawBrief.budget || 'To be confirmed.'),
    exclusions: Array.isArray(rawBrief.exclusions)
      ? rawBrief.exclusions.map(String)
      : ['Unconfirmed items remain excluded until agreed upon.'],
    pendingDecisions: Array.isArray(rawBrief.pending_decisions)
      ? rawBrief.pending_decisions.map(String)
      : missingDecisions.map((m) => `${m.field} (${m.priority})`),
    assumptionsRequiringApproval:
      Array.isArray(rawBrief.assumptions_requiring_approval) &&
      rawBrief.assumptions_requiring_approval.length > 0
        ? rawBrief.assumptions_requiring_approval.map(String)
        : defaultAssumptions.length > 0
          ? defaultAssumptions
          : ['Confirm any implicit scope assumptions with the client prior to kickoff.'],
    risksAndDependencies: Array.isArray(rawBrief.risks_and_dependencies)
      ? rawBrief.risks_and_dependencies.map(String)
      : risks.map((r) => `${r.title}: ${r.potentialConsequence}`),
    definitionOfDone: Array.isArray(rawBrief.definition_of_done)
      ? rawBrief.definition_of_done.map(String)
      : ['To be confirmed upon scope finalization.'],
    finalClarificationChecklist:
      Array.isArray(rawBrief.final_clarification_checklist) &&
      rawBrief.final_clarification_checklist.length > 0
        ? rawBrief.final_clarification_checklist.map(String)
        : buildFinalClarificationChecklist(missingDecisions, clientQuestions),
    lastEditedAt: new Date().toISOString(),
    hasUserEdits: false,
  };

  return {
    name: input.name?.trim() || String(raw.project_title || 'New Project Brief'),
    category: input.category?.trim() || 'General Project',
    contextNotes: input.contextNotes?.trim() || '',
    originalRequest: input.originalRequest,
    status: readiness.overallScore >= 60 ? 'Ready for Review' : 'Clarification Needed',
    insufficientInformation: Boolean(raw.insufficient_information),
    insufficientReason: raw.insufficient_reason ? String(raw.insufficient_reason) : undefined,
    aiProviderUsed:
      providerUsed === 'openai'
        ? `OpenAI Responses API (${modelUsed})`
        : modelUsed === 'gemini-3.5-flash'
          ? 'Gemini Flash Latest (Free Tier)'
          : modelUsed === 'gemini-3.5-flash-lite'
            ? 'Gemini Flash-Lite Latest (Free Tier)'
            : `Gemini AI (${modelUsed})`,
    confirmedRequirements,
    unverifiedItems,
    unclearRequirements,
    missingDecisions,
    constraints,
    risks,
    impacts,
    readiness,
    clientQuestions,
    clientMessageDraft,
    deliverables,
    brief,
  };
}

export async function analyzeClientRequest(
  input: AnalyzeRequestInput
): Promise<ProjectRecord> {
  const report = (idx: number, label: string) => input.onStageChange?.(idx, label);

  report(0, 'Validating original client request...');
  const trimmed = input.originalRequest.trim();
  if (!trimmed) {
    throw new Error('Please paste or enter a client request before analyzing.');
  }

  let baseData: Omit<ProjectRecord, 'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions'>;

  if (input.provider === 'mock') {
    report(1, 'Extracting explicit requirements (Offline Demonstration AI)...');
    await new Promise((r) => setTimeout(r, 180));
    report(2, 'Detecting vague wording and missing decisions...');
    await new Promise((r) => setTimeout(r, 180));
    baseData = runMockAnalysis({
      name: input.name,
      category: input.category,
      contextNotes: input.contextNotes,
      originalRequest: input.originalRequest,
    });
    report(3, 'Verifying evidence citations & calculating readiness score...');
    await new Promise((r) => setTimeout(r, 140));
  } else {
    const activeProvider: 'gemini' = 'gemini';
    const activeModel = input.geminiModel || 'gemini-3.5-flash';
    const modelLabel =
      activeModel === 'gemini-3.5-flash'
        ? 'Gemini Flash Latest (Free Tier)'
        : activeModel === 'gemini-3.5-flash-lite'
          ? 'Gemini Flash-Lite Latest (Free Tier)'
          : activeModel;
    report(
      1,
      `Querying ${modelLabel} for requirement & risk extraction...`
    );
    const headers = await getAuthHeaders();
    let response: Response;
    try {
      response = await fetch('/api/analyze', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          projectName: input.name,
          category: input.category,
          contextNotes: input.contextNotes,
          originalRequest: input.originalRequest,
          provider: activeProvider,
          model: activeModel,
        }),
      });
    } catch {
      throw new ApiResponseError(
        'Could not connect to the BriefReady AI server. Check your internet connection and try again, or run with Offline Demonstration AI.',
        { fallbackAvailable: true, code: 'NETWORK_ERROR' }
      );
    }

    const payload = await parseApiJsonResponse<{
      result?: Record<string, unknown>;
      modelUsed?: string;
      providerUsed?: string;
    }>(response, 'AI analysis endpoint');

    if (!payload.result || typeof payload.result !== 'object' || Array.isArray(payload.result)) {
      throw new ApiResponseError(
        'The AI server response did not include valid analysis data. Please retry or use Offline Demonstration AI.',
        { fallbackAvailable: true, code: 'MISSING_RESULT_PAYLOAD' }
      );
    }

    const resolvedProvider: 'openai' | 'gemini' =
      payload.providerUsed === 'gemini' ? 'gemini' : activeProvider;

    report(2, 'Verifying supporting phrases against exact client wording...');
    baseData = parseStructuredPayload(
      payload.result,
      input,
      payload.modelUsed || activeModel,
      resolvedProvider
    );
    report(3, 'Computing transparent readiness score and draft brief...');
  }

  const now = new Date().toISOString();
  const projectId = `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ...baseData,
    id: projectId,
    createdAt: now,
    updatedAt: now,
    currentVersion: 1,
    ephemeral: input.autoSave === false,
    versions: [
      {
        versionId: `ver-${Date.now().toString(36)}`,
        versionNumber: 1,
        requestSnapshot: input.originalRequest,
        changeSummary: 'Initial analysis baseline.',
        createdAt: now,
        readinessScore: baseData.readiness.overallScore,
        briefTitle: baseData.brief.projectTitle,
        confirmedCount: baseData.confirmedRequirements.length,
        pendingCount: baseData.missingDecisions.length,
      },
    ],
  };
}

export async function compareProjectRequests(params: {
  originalRequest: string;
  updatedRequest: string;
  provider: AIProviderType;
  openaiModel: OpenAIModelName;
  geminiModel: GeminiModelName;
}): Promise<ScopeComparisonResult> {
  if (params.provider === 'mock') {
    return runMockComparison(params.originalRequest, params.updatedRequest);
  }

  const activeProvider: 'openai' | 'gemini' = params.provider === 'gemini' ? 'gemini' : 'openai';
  const activeModel = activeProvider === 'openai' ? params.openaiModel : params.geminiModel;

  const headers = await getAuthHeaders();
  let response: Response;
  try {
    response = await fetch('/api/compare', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        originalRequest: params.originalRequest,
        updatedRequest: params.updatedRequest,
        provider: activeProvider,
        model: activeModel,
      }),
    });
  } catch {
    throw new ApiResponseError(
      'Could not connect to the BriefReady AI comparison server. Check your connection and try again, or use Offline Demonstration AI.',
      { fallbackAvailable: true, code: 'NETWORK_ERROR' }
    );
  }

  const payload = await parseApiJsonResponse<{ result?: Record<string, any> }>(
    response,
    'AI comparison endpoint'
  );
  if (!payload.result || typeof payload.result !== 'object' || Array.isArray(payload.result)) {
    throw new ApiResponseError(
      'The AI comparison response did not include valid comparison data.',
      { fallbackAvailable: true, code: 'MISSING_RESULT_PAYLOAD' }
    );
  }

  const r = payload.result;
  return {
    id: `cmp-${Date.now().toString(36)}`,
    comparedAt: new Date().toISOString(),
    originalRequest: params.originalRequest,
    updatedRequest: params.updatedRequest,
    newlyAdded: Array.isArray(r.newly_added) ? r.newly_added.map(String) : [],
    removed: Array.isArray(r.removed) ? r.removed.map(String) : [],
    modified: Array.isArray(r.modified) ? r.modified.map(String) : [],
    changedDeadline: String(r.changed_deadline || 'No explicit deadline change detected.'),
    changedBudget: String(r.changed_budget || 'No explicit budget change detected.'),
    changedResponsibilities: String(
      r.changed_responsibilities || 'No explicit responsibility change detected.'
    ),
    newAmbiguities: Array.isArray(r.new_ambiguities) ? r.new_ambiguities.map(String) : [],
    newMissingDecisions: Array.isArray(r.new_missing_decisions)
      ? r.new_missing_decisions.map(String)
      : [],
    potentialImpacts: Array.isArray(r.potential_impacts) ? r.potential_impacts.map(String) : [],
    summary: String(r.summary || 'Comparison completed.'),
    accepted: false,
  };
}

export async function regenerateProjectQuestions(params: {
  project: ProjectRecord;
  provider: AIProviderType;
  openaiModel: OpenAIModelName;
  geminiModel: GeminiModelName;
}): Promise<ProjectRecord> {
  const { project, provider, openaiModel, geminiModel } = params;

  const preservedExistingQuestions = project.clientQuestions.filter(
    (q) =>
      q.editedByUser ||
      Boolean(q.clientAnswer) ||
      isDecisionConfirmed(q.status) ||
      normalizeDecisionStatus(q.status) === 'needs_review' ||
      normalizeDecisionStatus(q.status) === 'reopened' ||
      q.id.startsWith('q-custom-')
  );

  const unresolvedDecisions = project.missingDecisions.filter(
    (m) => !isDecisionConfirmed(m.resolutionStatus)
  );

  let rawQuestions: ClientQuestion[] = [];
  if (provider === 'mock') {
    const mock = runMockAnalysis({
      name: project.name,
      category: project.category,
      contextNotes: project.contextNotes,
      originalRequest: project.originalRequest,
    });
    rawQuestions = mock.clientQuestions;
  } else {
    const activeProvider: 'openai' | 'gemini' = provider === 'gemini' ? 'gemini' : 'openai';
    const activeModel = activeProvider === 'openai' ? openaiModel : geminiModel;
    const headers = await getAuthHeaders();
    let response: Response;
    try {
      response = await fetch('/api/regenerate-questions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          originalRequest: project.originalRequest,
          unclearPhrases: project.unclearRequirements.map((u) => ({
            id: u.id,
            phrase: u.phrase,
            clarificationNeeded: u.clarificationNeeded,
          })),
          missingFields: unresolvedDecisions.map((m) => ({
            id: m.id,
            field: m.field,
            reason: m.reason,
            priority: m.priority,
          })),
          provider: activeProvider,
          model: activeModel,
        }),
      });
    } catch {
      throw new ApiResponseError(
        'Could not connect to the BriefReady server to regenerate questions. Please retry or switch to Offline Demonstration AI.',
        { fallbackAvailable: true, code: 'NETWORK_ERROR' }
      );
    }

    const payload = await parseApiJsonResponse<{ questions?: Array<Record<string, any>> }>(
      response,
      'AI question regeneration endpoint'
    );
    rawQuestions = Array.isArray(payload.questions)
      ? payload.questions.map((q, idx) => {
          const pri = normalizePriority(String(q?.priority || 'important'));
          return {
            id: String(q?.id || `q-regen-${idx + 1}`),
            question: String(q?.question || ''),
            priority: pri,
            reason: String(q?.reason || ''),
            relatedRequirementOrDecision: String(q?.related_decision_id || 'Requirement Clarification'),
            potentialImpact: String(q?.potential_impact || ''),
            selected: pri !== 'optional',
            editedByUser: false,
          };
        })
      : [];
  }

  const { missingDecisions, clientQuestions } = deduplicateAndLinkQuestions({
    missingDecisions: project.missingDecisions,
    unclearRequirements: project.unclearRequirements,
    rawQuestions,
    preserveExistingQuestions: preservedExistingQuestions,
  });

  const now = new Date().toISOString();
  return {
    ...project,
    missingDecisions,
    clientQuestions,
    clientMessageDraft: buildClientMessageDraft(clientQuestions),
    brief: {
      ...project.brief,
      finalClarificationChecklist: buildFinalClarificationChecklist(
        missingDecisions,
        clientQuestions
      ),
      lastEditedAt: now,
    },
    updatedAt: now,
  };
}

export function mergeRegeneratedProjectPreservingEdits(
  existing: ProjectRecord,
  fresh: ProjectRecord
): ProjectRecord {
  // 1. Preserve user-edited, manually added, or decision-synced Confirmed Requirements
  const preservedConfirmed = existing.confirmedRequirements.filter(
    (r) =>
      r.userEdited ||
      r.id.startsWith('req-user-') ||
      r.id.startsWith('req-sync-') ||
      Boolean(r.sourceDecisionId) ||
      Boolean(r.sourceUnclearId)
  );
  const preservedConfirmedIds = new Set(preservedConfirmed.map((r) => r.id));
  const preservedConfirmedTitles = new Set(
    preservedConfirmed.map((r) => r.title.trim().toLowerCase()).filter(Boolean)
  );
  const preservedConfirmedPhrases = new Set(
    preservedConfirmed.map((r) => r.originalPhrase.trim().toLowerCase()).filter(Boolean)
  );

  const mergedConfirmed: ConfirmedRequirement[] = [
    ...preservedConfirmed,
    ...fresh.confirmedRequirements.filter(
      (r) =>
        !preservedConfirmedIds.has(r.id) &&
        !preservedConfirmedTitles.has(r.title.trim().toLowerCase()) &&
        !preservedConfirmedPhrases.has(r.originalPhrase.trim().toLowerCase())
    ),
  ];

  // Exclude items from quarantine if user already verified & promoted them
  const mergedConfirmedPhraseSet = new Set(
    mergedConfirmed.map((r) => r.originalPhrase.trim().toLowerCase()).filter(Boolean)
  );
  const mergedConfirmedTitleSet = new Set(
    mergedConfirmed.map((r) => r.title.trim().toLowerCase()).filter(Boolean)
  );
  const mergedUnverified = (fresh.unverifiedItems || []).filter(
    (u) =>
      !mergedConfirmedTitleSet.has(u.title.trim().toLowerCase()) &&
      !mergedConfirmedPhraseSet.has(u.originalPhrase.trim().toLowerCase())
  );

  // 2. Preserve Unclear Requirements (user edits, recorded answers, status, reopen reasons)
  const existingUnclearByKey = new Map<string, UnclearRequirement>();
  const existingUnclearByPhrase = new Map<string, UnclearRequirement>();
  existing.unclearRequirements.forEach((u) => {
    const key = u.decisionKey || computeDecisionKey(`${u.phrase} ${u.suggestedQuestion}`);
    existingUnclearByKey.set(key, u);
    const normPhrase = u.phrase.trim().toLowerCase();
    if (normPhrase) existingUnclearByPhrase.set(normPhrase, u);
  });

  const usedUnclearIds = new Set<string>();
  const claimUniqueUnclearId = (preferred: string, fallbackPrefix: string): string => {
    let candidate = preferred || `${fallbackPrefix}-${Date.now().toString(36)}`;
    if (usedUnclearIds.has(candidate)) {
      let suffix = 2;
      while (usedUnclearIds.has(`${candidate}-${suffix}`)) suffix++;
      candidate = `${candidate}-${suffix}`;
    }
    usedUnclearIds.add(candidate);
    return candidate;
  };

  const matchedUnclearPairs = fresh.unclearRequirements.map((u) => {
    const key = u.decisionKey || computeDecisionKey(`${u.phrase} ${u.suggestedQuestion}`);
    const normPhrase = u.phrase.trim().toLowerCase();
    const prev =
      existing.unclearRequirements.find((e) => e.id === u.id) ||
      existingUnclearByPhrase.get(normPhrase) ||
      existingUnclearByKey.get(key);
    return { u, key, prev };
  });

  const hasUnclearChanges = (u: UnclearRequirement): boolean => {
    const st = normalizeDecisionStatus(u.resolutionStatus);
    return Boolean(u.userEdited || st !== 'pending' || (u.resolvedAnswer && u.resolvedAnswer.trim()));
  };

  matchedUnclearPairs.forEach(({ prev }) => {
    if (prev && hasUnclearChanges(prev)) {
      usedUnclearIds.add(prev.id);
    }
  });

  const mergedUnclear: UnclearRequirement[] = matchedUnclearPairs.map(({ u, key, prev }, idx) => {
    if (prev && hasUnclearChanges(prev)) {
      const prevStatus = normalizeDecisionStatus(prev.resolutionStatus);
      return {
        ...u,
        id: prev.id,
        decisionKey: prev.decisionKey || key,
        reason: prev.userEdited ? prev.reason : u.reason,
        clarificationNeeded: prev.userEdited ? prev.clarificationNeeded : u.clarificationNeeded,
        suggestedQuestion: prev.userEdited ? prev.suggestedQuestion : u.suggestedQuestion,
        potentialImpact: prev.userEdited ? prev.potentialImpact : u.potentialImpact,
        resolutionStatus: prevStatus,
        resolvedAnswer: prev.resolvedAnswer,
        reopenReason: prev.reopenReason,
        statusUpdatedAt: prev.statusUpdatedAt,
        userEdited: prev.userEdited,
      };
    }
    const safeId = claimUniqueUnclearId(u.id, `unc-${idx + 1}`);
    return {
      ...u,
      id: safeId,
      decisionKey: key,
      resolutionStatus: normalizeDecisionStatus(u.resolutionStatus),
    };
  });

  const mergedUnclearIds = new Set(mergedUnclear.map((u) => u.id));
  const mergedUnclearPhrases = new Set(
    mergedUnclear.map((u) => u.phrase.trim().toLowerCase()).filter(Boolean)
  );
  existing.unclearRequirements.forEach((prev, idx) => {
    const normPhrase = prev.phrase.trim().toLowerCase();
    if (
      hasUnclearChanges(prev) &&
      !mergedUnclearIds.has(prev.id) &&
      (!normPhrase || !mergedUnclearPhrases.has(normPhrase))
    ) {
      const safeId = claimUniqueUnclearId(prev.id, `unc-prev-${idx + 1}`);
      mergedUnclear.push({
        ...prev,
        id: safeId,
        decisionKey: prev.decisionKey || computeDecisionKey(`${prev.phrase} ${prev.suggestedQuestion}`),
        resolutionStatus: normalizeDecisionStatus(prev.resolutionStatus),
      });
      mergedUnclearIds.add(safeId);
      if (normPhrase) mergedUnclearPhrases.add(normPhrase);
    }
  });

  // 3. Preserve recorded decision statuses, answers, edits, and reopen reasons across regeneration
  const existingDecisionByKey = new Map<string, MissingDecision>();
  existing.missingDecisions.forEach((d) => {
    existingDecisionByKey.set(
      d.decisionKey || computeDecisionKey(`${d.field} ${d.suggestedQuestion}`),
      d
    );
  });

  const usedDecisionIds = new Set<string>();
  const claimUniqueId = (preferred: string, fallbackPrefix: string): string => {
    let candidate = preferred || `${fallbackPrefix}-${Date.now().toString(36)}`;
    if (usedDecisionIds.has(candidate)) {
      let suffix = 2;
      while (usedDecisionIds.has(`${candidate}-${suffix}`)) suffix++;
      candidate = `${candidate}-${suffix}`;
    }
    usedDecisionIds.add(candidate);
    return candidate;
  };

  const hasDecisionChanges = (d: MissingDecision): boolean => {
    const st = normalizeDecisionStatus(d.resolutionStatus);
    return Boolean(d.userEdited || st !== 'pending' || (d.resolvedAnswer && d.resolvedAnswer.trim()));
  };

  // Pre-reserve preserved IDs so fresh items cannot collide with them
  const matchedPairs = fresh.missingDecisions.map((d) => {
    const key = d.decisionKey || computeDecisionKey(`${d.field} ${d.suggestedQuestion}`);
    const prev =
      existingDecisionByKey.get(key) ||
      existing.missingDecisions.find(
        (m) => m.id === d.id || m.field.trim().toLowerCase() === d.field.trim().toLowerCase()
      );
    return { d, key, prev };
  });

  matchedPairs.forEach(({ prev }) => {
    if (prev && hasDecisionChanges(prev)) {
      usedDecisionIds.add(prev.id);
    }
  });

  const mergedMissingDecisions: MissingDecision[] = matchedPairs.map(({ d, key, prev }, idx) => {
    if (prev && hasDecisionChanges(prev)) {
      const prevStatus = normalizeDecisionStatus(prev.resolutionStatus);
      return {
        ...d,
        id: prev.id,
        decisionKey: prev.decisionKey || key,
        field: prev.userEdited ? prev.field : d.field,
        reason: prev.userEdited ? prev.reason : d.reason,
        suggestedQuestion: prev.userEdited ? prev.suggestedQuestion : d.suggestedQuestion,
        priority: prev.userEdited ? prev.priority : d.priority,
        potentialImpact: prev.userEdited ? prev.potentialImpact : d.potentialImpact,
        resolutionStatus: prevStatus,
        resolvedAnswer: prev.resolvedAnswer,
        reopenReason: prev.reopenReason,
        statusUpdatedAt: prev.statusUpdatedAt,
        userEdited: prev.userEdited,
      };
    }
    const safeId = claimUniqueId(d.id, `mis-${idx + 1}`);
    return safeId === d.id ? d : { ...d, id: safeId };
  });

  // Keep any previously edited, answered, confirmed, needs_review, or reopened decisions even if fresh omitted them
  const mergedKeys = new Set(
    mergedMissingDecisions.map((d) => d.decisionKey || computeDecisionKey(d.field))
  );
  existing.missingDecisions.forEach((prev, idx) => {
    const key = prev.decisionKey || computeDecisionKey(`${prev.field} ${prev.suggestedQuestion}`);
    if (!mergedKeys.has(key) && hasDecisionChanges(prev)) {
      mergedMissingDecisions.push({
        ...prev,
        id: claimUniqueId(prev.id, `mis-prev-${idx + 1}`),
        decisionKey: key,
        resolutionStatus: normalizeDecisionStatus(prev.resolutionStatus),
      });
      mergedKeys.add(key);
    }
  });

  // 4. Preserve Client Questions (edited, answered, custom, or non-pending)
  const preservedQuestions = existing.clientQuestions.filter(
    (q) =>
      q.editedByUser ||
      Boolean(q.clientAnswer && q.clientAnswer.trim()) ||
      isDecisionConfirmed(q.status) ||
      normalizeDecisionStatus(q.status) === 'needs_review' ||
      normalizeDecisionStatus(q.status) === 'reopened' ||
      q.id.startsWith('q-custom-')
  );

  const { missingDecisions: finalDecisions, clientQuestions: mergedQuestions } =
    deduplicateAndLinkQuestions({
      missingDecisions: mergedMissingDecisions,
      unclearRequirements: mergedUnclear,
      rawQuestions: fresh.clientQuestions,
      preserveExistingQuestions: preservedQuestions,
    });

  // 5. Preserve Deliverables (both userEdited and completion state)
  const existingDeliverableByKey = new Map<string, DeliverableItem>();
  existing.deliverables.forEach((d) => {
    const baseTitle = d.title.split(' — ')[0].replace(/\s*\(confirmation needed\)/i, '').trim().toLowerCase();
    if (d.id) existingDeliverableByKey.set(`id:${d.id}`, d);
    if (d.decisionId) existingDeliverableByKey.set(`dec:${d.decisionId}`, d);
    if (baseTitle) existingDeliverableByKey.set(`title:${baseTitle}`, d);
  });

  const editedDeliverables = existing.deliverables.filter((d) => d.userEdited);
  const editedDeliverableKeys = new Set(
    editedDeliverables.map((d) =>
      d.title.split(' — ')[0].replace(/\s*\(confirmation needed\)/i, '').trim().toLowerCase()
    )
  );
  const mergedDeliverables = [
    ...editedDeliverables,
    ...fresh.deliverables
      .filter((d) => {
        const base = d.title.split(' — ')[0].replace(/\s*\(confirmation needed\)/i, '').trim().toLowerCase();
        return !editedDeliverableKeys.has(base);
      })
      .map((d) => {
        const base = d.title.split(' — ')[0].replace(/\s*\(confirmation needed\)/i, '').trim().toLowerCase();
        const prev =
          existingDeliverableByKey.get(`id:${d.id}`) ||
          (d.decisionId ? existingDeliverableByKey.get(`dec:${d.decisionId}`) : undefined) ||
          existingDeliverableByKey.get(`title:${base}`);
        return prev ? { ...d, completed: prev.completed } : d;
      }),
  ];

  // Preserve custom clientMessageDraft edits if user altered the generated draft
  const existingGeneratedDraft = buildClientMessageDraft(existing.clientQuestions);
  const clientDraftWasEdited =
    Boolean(existing.clientMessageDraft.trim()) &&
    existing.clientMessageDraft.trim() !== existingGeneratedDraft.trim();

  // Preserve verified existing constraints that were manually resolved
  const mergedConstraints = fresh.constraints.map((fc) => {
    const prev = existing.constraints.find(
      (ec) => ec.label.trim().toLowerCase() === fc.label.trim().toLowerCase()
    );
    if (prev && prev.verified && !/to be confirmed/i.test(prev.value) && /to be confirmed/i.test(fc.value)) {
      return prev;
    }
    return fc;
  });

  let mergedProject: ProjectRecord = {
    ...fresh,
    id: existing.id,
    userId: existing.userId,
    name: existing.name || fresh.name,
    category: existing.category || fresh.category,
    contextNotes: existing.contextNotes ?? fresh.contextNotes,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
    currentVersion: existing.currentVersion,
    versions: existing.versions,
    ephemeral: existing.ephemeral,
    confirmedRequirements: mergedConfirmed,
    unverifiedItems: mergedUnverified,
    unclearRequirements: mergedUnclear,
    missingDecisions: finalDecisions,
    constraints: mergedConstraints,
    clientQuestions: mergedQuestions,
    clientMessageDraft: clientDraftWasEdited
      ? existing.clientMessageDraft
      : buildClientMessageDraft(mergedQuestions),
    deliverables: mergedDeliverables,
    brief: existing.brief.hasUserEdits ? existing.brief : fresh.brief,
  };

  // 6. Re-propagate any confirmed decision answers & confirmed unclear answers into requirements, brief, constraints, deliverables, and readiness
  for (const dec of finalDecisions) {
    if (isDecisionConfirmed(dec.resolutionStatus) && dec.resolvedAnswer) {
      const propagated = applyDecisionStatusAndPropagate({
        project: mergedProject,
        decisionId: dec.id,
        targetStatus: 'confirmed',
        answer: dec.resolvedAnswer,
      });
      if (propagated.updatedProject) {
        mergedProject = propagated.updatedProject;
      }
    }
  }

  for (const unc of mergedProject.unclearRequirements) {
    if (isDecisionConfirmed(unc.resolutionStatus) && unc.resolvedAnswer) {
      const propagated = applyDecisionStatusAndPropagate({
        project: mergedProject,
        unclearId: unc.id,
        targetStatus: 'confirmed',
        answer: unc.resolvedAnswer,
      });
      if (propagated.updatedProject) {
        mergedProject = propagated.updatedProject;
      }
    }
  }

  // Re-apply custom clientMessageDraft if user edited it directly
  if (clientDraftWasEdited) {
    mergedProject = {
      ...mergedProject,
      clientMessageDraft: existing.clientMessageDraft,
    };
  }

  // Preserve manual brief edits if user edited the brief directly
  if (existing.brief.hasUserEdits) {
    mergedProject = {
      ...mergedProject,
      brief: {
        ...existing.brief,
        deadline: !/to be confirmed/i.test(existing.brief.deadline)
          ? existing.brief.deadline
          : mergedProject.brief.deadline,
        budget: !/to be confirmed/i.test(existing.brief.budget)
          ? existing.brief.budget
          : mergedProject.brief.budget,
        projectConstraints: mergedProject.brief.projectConstraints,
        pendingDecisions: mergedProject.brief.pendingDecisions,
        finalClarificationChecklist: buildFinalClarificationChecklist(
          mergedProject.missingDecisions,
          mergedProject.clientQuestions
        ),
      },
    };
  }

  // Final readiness recalculation
  const finalReadiness = calculateReadinessScore({
    confirmed: mergedProject.confirmedRequirements,
    unclear: mergedProject.unclearRequirements,
    missing: mergedProject.missingDecisions,
    constraints: mergedProject.constraints,
    deliverables: mergedProject.deliverables,
    questions: mergedProject.clientQuestions,
  });
  mergedProject = {
    ...mergedProject,
    readiness: finalReadiness,
  };

  // Never downgrade explicit human-approved status automatically unless new critical blockers opened
  if (existing.status === 'Approved') {
    const hasOpenCritical = mergedProject.missingDecisions.some(
      (d) => d.priority === 'critical' && !isDecisionConfirmed(d.resolutionStatus)
    );
    if (!hasOpenCritical) {
      mergedProject.status = 'Approved';
    }
  }

  return mergedProject;
}
