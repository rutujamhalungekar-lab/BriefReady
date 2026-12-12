export type AIProviderType = 'gemini' | 'mock' | 'openai';

export type OpenAIModelName = 'gpt-4o-mini' | 'gpt-4o' | 'gpt-4.1-mini' | 'gpt-4.1';

export type GeminiModelName =
  | 'gemini-3.5-flash'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen';

export type RequirementClassification =
  | 'Confirmed'
  | 'Unclear'
  | 'Missing'
  | 'Contradictory'
  | 'Developer Proposed';

export type ProjectStatus = 'Draft' | 'Ready for Review' | 'Clarification Needed' | 'Approved';

export type RequirementCategory =
  | 'Pages'
  | 'Features'
  | 'Functional requirements'
  | 'Design requirements'
  | 'Technical constraints'
  | 'Platform requirements'
  | 'Deadlines'
  | 'Budget'
  | 'Client responsibilities'
  | 'Developer responsibilities'
  | 'Deliverables';

export type PriorityLevel = 'critical' | 'important' | 'optional';

export type RiskSeverity = 'high' | 'medium' | 'low';

export type ImpactCategory =
  | 'Development effort'
  | 'Project cost'
  | 'Delivery schedule'
  | 'Technical architecture'
  | 'Client expectations'
  | 'Testing'
  | 'Maintenance';

export interface InformationAreaItem {
  area: string;
  status: 'confirmed' | 'unclear' | 'missing';
  points: number; // 1, 0.5, or 0
}

export interface ConfirmedRequirement {
  id: string;
  title: string;
  description: string;
  category: RequirementCategory | string;
  originalPhrase: string;
  sourceStart: number;
  sourceEnd: number;
  confidence: 'explicit' | 'developer_proposed';
  classification?: RequirementClassification;
  evidenceExplanation: string;
  verified: boolean;
  userEdited: boolean;
  sourceDecisionId?: string;
  sourceUnclearId?: string;
  decisionKey?: string;
}

export interface UnclearRequirement {
  id: string;
  decisionKey?: string;
  phrase: string;
  sourceStart: number;
  sourceEnd: number;
  verified: boolean;
  reason: string;
  clarificationNeeded: string;
  suggestedQuestion: string;
  potentialImpact: string;
  resolutionStatus?: DecisionResolutionStatus;
  resolvedAnswer?: string;
  reopenReason?: string;
  statusUpdatedAt?: string;
  userEdited: boolean;
}

export type DecisionResolutionStatus =
  | 'pending'
  | 'confirmed'
  | 'needs_review'
  | 'reopened'
  | 'resolved';

export interface MissingDecision {
  id: string;
  decisionKey?: string;
  field: string;
  reason: string;
  suggestedQuestion: string;
  priority: PriorityLevel;
  potentialImpact: string;
  resolutionStatus: DecisionResolutionStatus;
  resolvedAnswer?: string;
  reopenReason?: string;
  relatedDecisionIds?: string[];
  statusUpdatedAt?: string;
  userEdited: boolean;
}

export interface ExtractedConstraint {
  id: string;
  label: string;
  value: string;
  originalPhrase: string;
  verified: boolean;
}

export interface ScopeRisk {
  id: string;
  title: string;
  description: string;
  relatedRequirementIds: string[];
  evidencePhrases: string[];
  severity: RiskSeverity;
  potentialConsequence: string;
  recommendedAction: string;
  suggestedQuestion: string;
}

export interface ImpactItem {
  id: string;
  issue: string;
  explanation: string;
  category: ImpactCategory;
  severity: RiskSeverity;
  recommendedAction: string;
  isFactOrPotential: 'potential_impact';
}

export interface ReadinessBreakdown {
  overallScore: number;
  scopeClarity: number;
  deliverableClarity: number;
  deadlineClarity: number;
  responsibilityClarity: number;
  technicalClarity: number;
  acceptanceCriteriaClarity: number;
  informationAreas: InformationAreaItem[];
  bandLabel: 'Needs clarification' | 'Partly ready' | 'Ready for planning';
  explanation: string;
  unresolvedBlockers: string[];
  recommendations: string[];
}

export interface ClientQuestion {
  id: string;
  decisionId?: string;
  unclearId?: string;
  relatedDecisionIds?: string[];
  groupedTopics?: string[];
  question: string;
  priority: PriorityLevel;
  reason: string;
  relatedRequirementOrDecision: string;
  potentialImpact: string;
  status?: DecisionResolutionStatus;
  clientAnswer?: string;
  reopenReason?: string;
  selected: boolean;
  editedByUser: boolean;
}

export interface DeliverableItem {
  id: string;
  decisionId?: string;
  title: string;
  completed: boolean;
  confirmationStatus: 'confirmed' | 'pending_confirmation';
  userEdited: boolean;
}

export interface ProjectBriefDocument {
  projectTitle: string;
  projectOverview: string;
  problemStatement: string;
  projectObjective: string;
  targetAudience: string;
  confirmedScope: string[];
  functionalRequirements: string[];
  nonFunctionalRequirements: string[];
  designRequirements: string[];
  technicalRequirements: string[];
  deliverables: string[];
  contentResponsibilities: string;
  clientResponsibilities: string;
  developerResponsibilities: string;
  projectConstraints: string[];
  deadline: string;
  budget: string;
  exclusions: string[];
  pendingDecisions: string[];
  assumptionsRequiringApproval: string[];
  risksAndDependencies: string[];
  definitionOfDone: string[];
  finalClarificationChecklist: string[];
  lastEditedAt: string;
  hasUserEdits: boolean;
}

export interface ScopeComparisonResult {
  id: string;
  comparedAt: string;
  originalRequest: string;
  updatedRequest: string;
  newlyAdded: string[];
  removed: string[];
  modified: string[];
  changedDeadline: string;
  changedBudget: string;
  changedResponsibilities: string;
  newAmbiguities: string[];
  newMissingDecisions: string[];
  potentialImpacts: string[];
  summary: string;
  accepted: boolean;
}

export interface ProjectVersion {
  versionId: string;
  versionNumber: number;
  requestSnapshot: string;
  changeSummary: string;
  createdAt: string;
  readinessScore: number;
  briefTitle?: string;
  confirmedCount?: number;
  pendingCount?: number;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  onboardingCompleted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  userId?: string;
  name: string;
  category: string;
  contextNotes: string;
  originalRequest: string;
  createdAt: string;
  updatedAt: string;
  currentVersion: number;
  status: ProjectStatus;
  isDemo?: boolean;
  ephemeral?: boolean;
  insufficientInformation?: boolean;
  insufficientReason?: string;
  aiProviderUsed: string;
  confirmedRequirements: ConfirmedRequirement[];
  unverifiedItems: ConfirmedRequirement[];
  unclearRequirements: UnclearRequirement[];
  missingDecisions: MissingDecision[];
  constraints: ExtractedConstraint[];
  risks: ScopeRisk[];
  impacts: ImpactItem[];
  readiness: ReadinessBreakdown;
  clientQuestions: ClientQuestion[];
  clientMessageDraft: string;
  deliverables: DeliverableItem[];
  brief: ProjectBriefDocument;
  versions: ProjectVersion[];
  lastComparison?: ScopeComparisonResult;
}

export interface AppSettings {
  aiProvider: AIProviderType;
  openaiModel: OpenAIModelName;
  geminiModel: GeminiModelName;
  theme: 'light' | 'dark';
  autoSaveProjects: boolean;
  includeEvidenceInPdf: boolean;
  includeDisclaimerInExports: boolean;
  onboardingCompleted: boolean;
}

export type PrimaryNavTab = 'home' | 'projects' | 'analyse' | 'intelligence' | 'settings' | 'account';

export type ProjectWorkspaceSection =
  | 'review'
  | 'radar'
  | 'impact'
  | 'readiness'
  | 'questions'
  | 'brief'
  | 'deliverables'
  | 'compare'
  | 'approval';

export interface WorkspaceFocusTarget {
  section: ProjectWorkspaceSection;
  reviewTab?: 'confirmed' | 'unclear' | 'missing';
  itemId?: string;
  nonce: number;
}
