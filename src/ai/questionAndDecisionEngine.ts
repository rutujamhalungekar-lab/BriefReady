import { calculateReadinessScore } from '../risk/readinessCalculator';
import {
  ClientQuestion,
  ConfirmedRequirement,
  DeliverableItem,
  ExtractedConstraint,
  MissingDecision,
  PriorityLevel,
  ProjectBriefDocument,
  ProjectRecord,
  RequirementCategory,
  UnclearRequirement,
} from '../types/briefready';

export type CanonicalDecisionStatus = 'pending' | 'confirmed' | 'needs_review' | 'reopened';

export function normalizeDecisionStatus(status?: string): CanonicalDecisionStatus {
  if (status === 'confirmed' || status === 'resolved') return 'confirmed';
  if (status === 'needs_review') return 'needs_review';
  if (status === 'reopened') return 'reopened';
  return 'pending';
}

export function isDecisionConfirmed(status?: string): boolean {
  return normalizeDecisionStatus(status) === 'confirmed';
}

export function formatDecisionStatusLabel(status?: string): string {
  switch (normalizeDecisionStatus(status)) {
    case 'confirmed':
      return 'Confirmed';
    case 'needs_review':
      return 'Needs Review';
    case 'reopened':
      return 'Reopened';
    default:
      return 'Pending';
  }
}

const STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'to',
  'of',
  'for',
  'in',
  'on',
  'with',
  'is',
  'are',
  'be',
  'will',
  'do',
  'does',
  'you',
  'your',
  'we',
  'what',
  'which',
  'how',
  'when',
  'should',
  'could',
  'would',
  'need',
  'needed',
  'please',
  'clarify',
  'confirm',
  'specific',
  'exact',
  'details',
  'about',
  'project',
  'website',
  'app',
  'application',
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  a.forEach((tok) => {
    if (b.has(tok)) intersection += 1;
  });
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  critical: 3,
  important: 2,
  optional: 1,
};

function higherPriority(a: PriorityLevel, b: PriorityLevel): PriorityLevel {
  return PRIORITY_RANK[a] >= PRIORITY_RANK[b] ? a : b;
}

export function computeDecisionKey(text: string): string {
  const lower = text.toLowerCase().trim();
  if (/\b(deadline|launch date|target date|timeline|milestone|asap|quickly|soon|fast|schedule)\b/.test(lower)) {
    return 'dec-deadline';
  }
  if (/\b(budget|cost|price|pricing ceiling|funding|allocated)\b/.test(lower)) {
    return 'dec-budget';
  }
  if (/\b(payment|gateway|stripe|paypal|checkout|transaction)\b/.test(lower)) {
    return 'dec-payment';
  }
  if (/\b(shipping|delivery zone|carrier|freight|fulfillment|delivery area|delivery tracking|radius)\b/.test(lower)) {
    return 'dec-shipping-delivery';
  }
  if (/\b(return policy|refund|inventory|stock|sku|variant|size|color|catalog size)\b/.test(lower)) {
    return 'dec-catalog-inventory';
  }
  if (/\b(modern|clean design|clean|attractive|visual style|brand color|branding|theme|aesthetic|look|design direction)\b/.test(lower)) {
    return 'dec-design-style';
  }
  if (/\b(simple|minimalist|user[- ]friendly|easy to use|accessibility|ux)\b/.test(lower)) {
    return 'dec-ux-complexity';
  }
  if (/\b(contact|whatsapp|inquiry|form|phone|email|map)\b/.test(lower)) {
    return 'dec-contact-method';
  }
  if (/\b(number of pages|page structure|pages|sitemap|navigation)\b/.test(lower)) {
    return 'dec-pages-structure';
  }
  if (/\b(hosting|domain|maintenance|deployment|server|dns)\b/.test(lower)) {
    return 'dec-hosting-maintenance';
  }
  if (/\b(definition of done|acceptance|revision|sign[- ]?off|finished|complete)\b/.test(lower)) {
    return 'dec-acceptance-criteria';
  }
  if (/\b(content|images|photos|photography|copywriting|descriptions|media ownership|assets)\b/.test(lower)) {
    return 'dec-content-assets';
  }
  if (/\b(ios|android|mobile[- ]?friendly|responsive|device|browser|cross[- ]platform|platform)\b/.test(lower)) {
    return 'dec-platform-devices';
  }
  if (/\b(admin|permissions|roles|staff|order management)\b/.test(lower)) {
    return 'dec-admin-permissions';
  }
  if (/\b(auth|login|guest checkout|account|sign in|registration)\b/.test(lower)) {
    return 'dec-auth-accounts';
  }
  if (/\b(booking|reservation|appointment|table capacity)\b/.test(lower)) {
    return 'dec-booking-rules';
  }
  if (/\b(tech stack|technology|framework|database|cms|shopify|woocommerce|architecture)\b/.test(lower)) {
    return 'dec-tech-stack';
  }
  if (/\b(scalable|scale|traffic|concurrent|security|privacy|gdpr|compliance|pci)\b/.test(lower)) {
    return 'dec-nonfunctional';
  }

  const slug = lower
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `dec-${slug || 'general'}`;
}

export function deduplicateDecisions(rawDecisions: MissingDecision[]): MissingDecision[] {
  const byKey = new Map<string, MissingDecision>();

  for (const raw of rawDecisions) {
    const decisionKey = raw.decisionKey || computeDecisionKey(`${raw.field} ${raw.suggestedQuestion}`);
    const existing = byKey.get(decisionKey);
    if (!existing) {
      byKey.set(decisionKey, {
        ...raw,
        decisionKey,
        resolutionStatus: normalizeDecisionStatus(raw.resolutionStatus),
        relatedDecisionIds: Array.from(new Set([raw.id, ...(raw.relatedDecisionIds || [])])),
      });
    } else {
      const mergedStatus = isDecisionConfirmed(existing.resolutionStatus)
        ? 'confirmed'
        : isDecisionConfirmed(raw.resolutionStatus)
          ? 'confirmed'
          : normalizeDecisionStatus(existing.resolutionStatus);
      byKey.set(decisionKey, {
        ...existing,
        priority: higherPriority(existing.priority, raw.priority),
        resolutionStatus: mergedStatus,
        resolvedAnswer: existing.resolvedAnswer || raw.resolvedAnswer,
        reason: existing.reason.length >= raw.reason.length ? existing.reason : raw.reason,
        suggestedQuestion:
          existing.suggestedQuestion.length >= raw.suggestedQuestion.length
            ? existing.suggestedQuestion
            : raw.suggestedQuestion,
        potentialImpact:
          existing.potentialImpact.length >= raw.potentialImpact.length
            ? existing.potentialImpact
            : raw.potentialImpact,
        relatedDecisionIds: Array.from(
          new Set([...(existing.relatedDecisionIds || [existing.id]), raw.id])
        ),
      });
    }
  }

  const usedIds = new Set<string>();
  return Array.from(byKey.values()).map((d, idx) => {
    let id = d.id || `mis-${idx + 1}`;
    if (usedIds.has(id)) {
      let suffix = 2;
      while (usedIds.has(`${id}-${suffix}`)) suffix++;
      id = `${id}-${suffix}`;
    }
    usedIds.add(id);
    return id === d.id ? d : { ...d, id };
  });
}

export function deduplicateAndLinkQuestions(params: {
  missingDecisions: MissingDecision[];
  unclearRequirements: UnclearRequirement[];
  rawQuestions?: ClientQuestion[];
  preserveExistingQuestions?: ClientQuestion[];
}): {
  missingDecisions: MissingDecision[];
  clientQuestions: ClientQuestion[];
} {
  const normalizedDecisions = deduplicateDecisions(params.missingDecisions);
  const decisionById = new Map(normalizedDecisions.map((d) => [d.id, d]));
  const decisionByKey = new Map(
    normalizedDecisions.map((d) => [d.decisionKey || computeDecisionKey(d.field), d])
  );

  interface Candidate {
    id: string;
    question: string;
    priority: PriorityLevel;
    reason: string;
    relatedRequirementOrDecision: string;
    potentialImpact: string;
    decisionId?: string;
    unclearId?: string;
    decisionKey: string;
    status: CanonicalDecisionStatus;
    clientAnswer?: string;
    reopenReason?: string;
    editedByUser: boolean;
    selected?: boolean;
  }

  const candidates: Candidate[] = [];

  // 1. Existing user-edited or answered questions have precedence
  for (const prev of params.preserveExistingQuestions || []) {
    if (!prev.question.trim()) continue;
    const linked = prev.decisionId ? decisionById.get(prev.decisionId) : undefined;
    const linkedUnclear = prev.unclearId
      ? params.unclearRequirements.find((u) => u.id === prev.unclearId)
      : undefined;
    const key =
      linked?.decisionKey ||
      linkedUnclear?.decisionKey ||
      computeDecisionKey(`${prev.relatedRequirementOrDecision} ${prev.question}`);
    const resolvedStatus = normalizeDecisionStatus(
      linked?.resolutionStatus ?? linkedUnclear?.resolutionStatus ?? prev.status
    );
    candidates.push({
      id: prev.id,
      question: prev.question.trim(),
      priority: prev.priority,
      reason: prev.reason,
      relatedRequirementOrDecision: prev.relatedRequirementOrDecision,
      potentialImpact: prev.potentialImpact,
      decisionId: linked?.id || prev.decisionId,
      unclearId: linkedUnclear?.id || prev.unclearId,
      decisionKey: key,
      status: resolvedStatus,
      clientAnswer: linked?.resolvedAnswer ?? linkedUnclear?.resolvedAnswer ?? prev.clientAnswer,
      reopenReason: linked?.reopenReason ?? linkedUnclear?.reopenReason ?? prev.reopenReason,
      editedByUser: prev.editedByUser,
      selected: prev.selected,
    });
  }

  // 2. Model-supplied raw questions
  for (const q of params.rawQuestions || []) {
    if (!q.question.trim()) continue;
    const directDecision =
      decisionById.get(q.relatedRequirementOrDecision) ||
      decisionById.get(q.decisionId || '');
    const inferredKey =
      directDecision?.decisionKey ||
      computeDecisionKey(`${q.relatedRequirementOrDecision} ${q.question}`);
    const keyDecision = directDecision || decisionByKey.get(inferredKey);
    candidates.push({
      id: q.id,
      question: q.question.trim(),
      priority: q.priority,
      reason: q.reason,
      relatedRequirementOrDecision:
        keyDecision?.field || q.relatedRequirementOrDecision || 'Requirement Clarification',
      potentialImpact: q.potentialImpact || keyDecision?.potentialImpact || '',
      decisionId: keyDecision?.id,
      decisionKey: inferredKey,
      status: normalizeDecisionStatus(keyDecision?.resolutionStatus ?? q.status),
      clientAnswer: keyDecision?.resolvedAnswer ?? q.clientAnswer,
      reopenReason: keyDecision?.reopenReason ?? q.reopenReason,
      editedByUser: q.editedByUser,
      selected: q.selected,
    });
  }

  // 3. Canonical questions from Missing Decisions
  for (const d of normalizedDecisions) {
    if (!d.suggestedQuestion.trim()) continue;
    const key = d.decisionKey || computeDecisionKey(d.field);
    candidates.push({
      id: `q-${d.id}`,
      question: d.suggestedQuestion.trim(),
      priority: d.priority,
      reason: d.reason,
      relatedRequirementOrDecision: d.field,
      potentialImpact: d.potentialImpact,
      decisionId: d.id,
      decisionKey: key,
      status: normalizeDecisionStatus(d.resolutionStatus),
      clientAnswer: d.resolvedAnswer,
      reopenReason: d.reopenReason,
      editedByUser: false,
    });
  }

  // 4. Questions from Unclear Requirements
  for (const u of params.unclearRequirements) {
    if (!u.suggestedQuestion.trim()) continue;
    const key = u.decisionKey || computeDecisionKey(`${u.phrase} ${u.suggestedQuestion}`);
    const keyDecision = decisionByKey.get(key);
    const resolvedStatus = isDecisionConfirmed(u.resolutionStatus)
      ? 'confirmed'
      : isDecisionConfirmed(keyDecision?.resolutionStatus)
        ? 'confirmed'
        : normalizeDecisionStatus(u.resolutionStatus ?? keyDecision?.resolutionStatus);
    candidates.push({
      id: `q-${u.id}`,
      question: u.suggestedQuestion.trim(),
      priority: /asap|soon|quickly|fast/i.test(u.phrase) ? 'critical' : 'important',
      reason: u.reason,
      relatedRequirementOrDecision: keyDecision?.field || `Ambiguous phrase: "${u.phrase}"`,
      potentialImpact: u.potentialImpact,
      decisionId: keyDecision?.id,
      unclearId: u.id,
      decisionKey: key,
      status: resolvedStatus,
      clientAnswer: u.resolvedAnswer || keyDecision?.resolvedAnswer,
      reopenReason: u.reopenReason || keyDecision?.reopenReason,
      editedByUser: u.userEdited,
    });
  }

  // Merge candidates by semantic decisionKey OR high token overlap
  const merged: Array<
    Candidate & {
      tokens: Set<string>;
      relatedDecisionIds: Set<string>;
      groupedTopics: Set<string>;
    }
  > = [];

  for (const c of candidates) {
    const tokens = tokenize(`${c.question} ${c.relatedRequirementOrDecision}`);
    const match = merged.find((existing) => {
      if (existing.decisionKey === c.decisionKey) return true;
      const sim = jaccardSimilarity(existing.tokens, tokens);
      return sim >= 0.58;
    });

    if (!match) {
      merged.push({
        ...c,
        tokens,
        relatedDecisionIds: new Set(c.decisionId ? [c.decisionId] : []),
        groupedTopics: new Set(c.relatedRequirementOrDecision ? [c.relatedRequirementOrDecision] : []),
      });
    } else {
      match.priority = higherPriority(match.priority, c.priority);
      if (c.decisionId) match.relatedDecisionIds.add(c.decisionId);
      if (!match.decisionId && c.decisionId) match.decisionId = c.decisionId;
      if (!match.unclearId && c.unclearId) match.unclearId = c.unclearId;
      if (c.relatedRequirementOrDecision) {
        match.groupedTopics.add(c.relatedRequirementOrDecision);
      }
      // Prefer user-edited question wording, otherwise keep the clearest longer question if same priority
      if (!match.editedByUser && c.editedByUser) {
        match.question = c.question;
        match.editedByUser = true;
      }
      if (isDecisionConfirmed(c.status) && !isDecisionConfirmed(match.status)) {
        match.status = 'confirmed';
        match.clientAnswer = c.clientAnswer || match.clientAnswer;
      } else if (match.status === 'pending' && c.status !== 'pending') {
        match.status = c.status;
      }
      if (!match.clientAnswer && c.clientAnswer) {
        match.clientAnswer = c.clientAnswer;
      }
      if (!match.reopenReason && c.reopenReason) {
        match.reopenReason = c.reopenReason;
      }
      tokens.forEach((t) => match.tokens.add(t));
    }
  }

  // Sort: unresolved first, then by priority (P1 -> P2 -> P3)
  const usedQuestionIds = new Set<string>();
  const clientQuestions: ClientQuestion[] = merged
    .sort((a, b) => {
      const aDone = isDecisionConfirmed(a.status) ? 1 : 0;
      const bDone = isDecisionConfirmed(b.status) ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    })
    .map((m, idx) => {
      const confirmed = isDecisionConfirmed(m.status);
      let qid = m.id || `q-${idx + 1}`;
      if (usedQuestionIds.has(qid)) {
        let suffix = 2;
        while (usedQuestionIds.has(`${qid}-${suffix}`)) suffix++;
        qid = `${qid}-${suffix}`;
      }
      usedQuestionIds.add(qid);
      return {
        id: qid,
        decisionId: m.decisionId,
        unclearId: m.unclearId,
        relatedDecisionIds: Array.from(m.relatedDecisionIds),
        groupedTopics: Array.from(m.groupedTopics),
        question: m.question,
        priority: m.priority,
        reason: m.reason,
        relatedRequirementOrDecision: m.relatedRequirementOrDecision,
        potentialImpact: m.potentialImpact,
        status: m.status,
        clientAnswer: m.clientAnswer,
        reopenReason: m.reopenReason,
        selected: m.selected !== undefined ? m.selected && !confirmed : !confirmed && m.priority !== 'optional',
        editedByUser: m.editedByUser,
      };
    });

  return { missingDecisions: normalizedDecisions, clientQuestions };
}

export function buildClientMessageDraft(questions: ClientQuestion[]): string {
  const pendingSelected = questions.filter((q) => q.selected && !isDecisionConfirmed(q.status));
  return [
    'Hello! Thank you for sharing your project requirements.',
    'Before starting development, I would like to clarify a few details to ensure that the final solution matches your expectations:',
    '',
    ...(pendingSelected.length > 0
      ? pendingSelected.map((q, i) => `${i + 1}. ${q.question}`)
      : ['All currently selected clarification questions have been resolved or confirmed.']),
    '',
    'Once we confirm these points, I can finalize the project scope, timeline, and delivery milestones for your review.',
  ].join('\n');
}

export function buildFinalClarificationChecklist(
  decisions: MissingDecision[],
  questions: ClientQuestion[]
): string[] {
  const lines: string[] = [];
  const seenKeys = new Set<string>();

  for (const d of decisions) {
    const statusLabel = formatDecisionStatusLabel(d.resolutionStatus);
    const detail =
      isDecisionConfirmed(d.resolutionStatus) && d.resolvedAnswer
        ? `${d.resolvedAnswer}`
        : d.suggestedQuestion || d.reason;
    lines.push(`[${statusLabel}] ${d.field}: ${detail}`);
    seenKeys.add(d.decisionKey || computeDecisionKey(d.field));
  }

  for (const q of questions) {
    const key = computeDecisionKey(`${q.relatedRequirementOrDecision} ${q.question}`);
    if (seenKeys.has(key)) continue;
    const statusLabel = formatDecisionStatusLabel(q.status);
    const detail =
      isDecisionConfirmed(q.status) && q.clientAnswer ? `${q.clientAnswer}` : q.question;
    lines.push(`[${statusLabel}] ${q.relatedRequirementOrDecision}: ${detail}`);
    seenKeys.add(key);
  }

  return lines.length > 0 ? lines : ['No open clarifications recorded.'];
}

const PLATFORM_REGEX =
  /\b(web(?:\s+app(?:lication)?)?|website|responsive\s+web|pwa|progressive\s+web\s+app|saas|mobile(?:\s+app(?:lication)?)?|ios|android|cross[- ]platform|desktop|tablet|browser|macos|windows|linux)\b/i;

const TECH_REGEX =
  /\b(frontend|front[- ]end|backend|back[- ]end|database|db|auth(?:entication)?|ai\s+integration|hosting|deployment|infrastructure|tech(?:nology|nologies|\s+stack)?|react(?:\s+native)?|next\.?js|vue|angular|svelte|tailwind(?:\s+css)?|typescript|javascript|node\.?js|express|nestjs|python|django|fastapi|flask|go|rust|java|spring|php|laravel|ruby|rails|postgres(?:ql)?|mysql|mongodb|sqlite|redis|supabase|firebase|firestore|prisma|graphql|rest\s+api|oauth|jwt|clerk|auth0|openai|gemini|claude|aws|gcp|azure|vercel|netlify|cloudflare|docker|kubernetes|flutter|swift|kotlin)\b/i;

export function splitPlatformAndTechnologyAnswer(answer: string): {
  platformValue: string | null;
  technologiesValue: string | null;
} {
  const trimmed = answer.trim();
  if (!trimmed) {
    return { platformValue: null, technologiesValue: null };
  }

  // Split into clauses by newlines, semicolons, pipes, or sentence boundaries
  const clauses = trimmed
    .split(/[\n;|]+|(?<=[.!?])\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  const platformParts: string[] = [];
  const techParts: string[] = [];

  for (const clause of clauses) {
    const labelMatch = /^([a-zA-Z\s/&+-]{2,32}):\s*(.+)$/.exec(clause);
    if (labelMatch) {
      const label = labelMatch[1].toLowerCase();
      const body = labelMatch[2].trim();
      if (/^platform|target\s+platform|devices?$/.test(label)) {
        if (body) platformParts.push(body);
        continue;
      }
      if (/^(tech|technolog|stack|frontend|backend|database|db|auth|ai|hosting|cloud|infra)/.test(label)) {
        if (body) techParts.push(`${labelMatch[1].trim()}: ${body}`);
        continue;
      }
    }

    const hasPlatform = PLATFORM_REGEX.test(clause);
    const hasTech = TECH_REGEX.test(clause);

    if (hasPlatform && !hasTech) {
      platformParts.push(clause);
    } else if (hasTech && !hasPlatform) {
      techParts.push(clause);
    } else if (hasPlatform && hasTech) {
      // Split comma-separated segments within a single combined clause
      const segments = clause
        .split(/,\s*(?=(?:frontend|backend|database|db|auth|authentication|ai|hosting|deployed|hosted|using|with)\b)/i)
        .map((s) => s.trim())
        .filter(Boolean);

      if (segments.length > 1) {
        for (const seg of segments) {
          const segP = PLATFORM_REGEX.test(seg);
          const segT = TECH_REGEX.test(seg);
          if (segP && !segT) platformParts.push(seg);
          else if (segT) techParts.push(seg);
        }
      } else {
        // Extract platform phrase(s) and keep tech details in techParts
        const pMatches = clause.match(new RegExp(PLATFORM_REGEX.source, 'gi'));
        if (pMatches) {
          platformParts.push(Array.from(new Set(pMatches)).join(', '));
        }
        techParts.push(clause);
      }
    }
  }

  return {
    platformValue: platformParts.length > 0 ? platformParts.join('; ') : null,
    technologiesValue: techParts.length > 0 ? techParts.join('; ') : null,
  };
}

function inferRequirementCategoryFromTopic(topicText: string): RequirementCategory {
  const lower = topicText.toLowerCase();
  if (/deadline|timeline|launch date|schedule|dec-deadline/.test(lower)) return 'Deadlines';
  if (/budget|cost|dec-budget/.test(lower)) return 'Budget';
  if (/design|modern|clean|attractive|simple|ux|brand|aesthetic|dec-design|dec-ux/.test(lower)) {
    return 'Design requirements';
  }
  if (/platform|device|ios|android|responsive|dec-platform/.test(lower)) {
    return 'Platform requirements';
  }
  if (/tech|stack|architecture|scalable|secure|dec-tech|dec-nonfunctional/.test(lower)) {
    return 'Technical constraints';
  }
  if (/content|images|hosting|domain|maintenance|responsibilit|dec-content|dec-hosting/.test(lower)) {
    return 'Client responsibilities';
  }
  if (/page|sitemap|navigation|dec-pages/.test(lower)) return 'Pages';
  if (
    /payment|shipping|booking|auth|admin|order|inventory|dec-payment|dec-shipping|dec-booking|dec-auth|dec-admin|dec-catalog/.test(
      lower
    )
  ) {
    return 'Functional requirements';
  }
  if (/acceptance|definition of done|revision|dec-acceptance/.test(lower)) return 'Deliverables';
  return 'Features';
}

export function applyDecisionStatusAndPropagate(params: {
  project: ProjectRecord;
  decisionId?: string;
  unclearId?: string;
  questionId?: string;
  targetStatus: CanonicalDecisionStatus;
  answer?: string;
  reopenReason?: string;
}): { updatedProject?: ProjectRecord; error?: string } {
  const { project, decisionId, unclearId, questionId, targetStatus } = params;
  const trimmedAnswer = (params.answer ?? '').trim();
  const trimmedReason = (params.reopenReason ?? '').trim();
  const now = new Date().toISOString();

  const targetQuestion = questionId
    ? project.clientQuestions.find((q) => q.id === questionId)
    : undefined;

  const resolvedDecisionId = decisionId || targetQuestion?.decisionId;
  const resolvedUnclearId = unclearId || targetQuestion?.unclearId;

  const targetUnclear = resolvedUnclearId
    ? project.unclearRequirements.find((u) => u.id === resolvedUnclearId)
    : undefined;

  const targetUnclearKey = targetUnclear
    ? targetUnclear.decisionKey ||
      computeDecisionKey(`${targetUnclear.phrase} ${targetUnclear.suggestedQuestion}`)
    : undefined;

  const targetDecision = resolvedDecisionId
    ? project.missingDecisions.find((d) => d.id === resolvedDecisionId)
    : targetUnclearKey
      ? project.missingDecisions.find(
          (d) => (d.decisionKey || computeDecisionKey(`${d.field} ${d.suggestedQuestion}`)) === targetUnclearKey
        )
      : undefined;

  const targetKey =
    targetDecision?.decisionKey ||
    (targetDecision ? computeDecisionKey(`${targetDecision.field} ${targetDecision.suggestedQuestion}`) : undefined) ||
    targetUnclearKey ||
    (targetQuestion
      ? computeDecisionKey(`${targetQuestion.relatedRequirementOrDecision} ${targetQuestion.question}`)
      : undefined);

  const wasConfirmed =
    isDecisionConfirmed(targetDecision?.resolutionStatus) ||
    isDecisionConfirmed(targetUnclear?.resolutionStatus) ||
    isDecisionConfirmed(targetQuestion?.status);

  if (wasConfirmed && targetStatus === 'reopened' && !trimmedReason) {
    return {
      error: 'Please enter a brief reason before reopening a confirmed decision.',
    };
  }

  const existingSavedAnswer =
    targetDecision?.resolvedAnswer ||
    targetUnclear?.resolvedAnswer ||
    targetQuestion?.clientAnswer;

  const finalAnswer =
    targetStatus === 'confirmed'
      ? trimmedAnswer || existingSavedAnswer || 'Confirmed by client.'
      : targetStatus === 'needs_review'
        ? trimmedAnswer || existingSavedAnswer
        : targetStatus === 'reopened'
          ? existingSavedAnswer
          : undefined;

  const affectedDecisionIds = new Set<string>();
  if (resolvedDecisionId) affectedDecisionIds.add(resolvedDecisionId);
  if (targetDecision?.id) affectedDecisionIds.add(targetDecision.id);
  targetQuestion?.relatedDecisionIds?.forEach((id) => affectedDecisionIds.add(id));

  const affectedUnclearIds = new Set<string>();
  if (resolvedUnclearId) affectedUnclearIds.add(resolvedUnclearId);
  if (targetUnclear?.id) affectedUnclearIds.add(targetUnclear.id);

  // 1. Update matching & semantically related MissingDecisions
  const updatedDecisions: MissingDecision[] = project.missingDecisions.map((d) => {
    const key = d.decisionKey || computeDecisionKey(`${d.field} ${d.suggestedQuestion}`);
    const matches =
      affectedDecisionIds.has(d.id) || (Boolean(targetKey) && key === targetKey);
    if (!matches) return d;
    affectedDecisionIds.add(d.id);
    return {
      ...d,
      decisionKey: key,
      resolutionStatus: targetStatus,
      resolvedAnswer: finalAnswer,
      reopenReason: targetStatus === 'reopened' ? trimmedReason : d.reopenReason,
      statusUpdatedAt: now,
      userEdited: true,
    };
  });

  // 2. Synchronize matching & semantically related UnclearRequirements
  const updatedUnclear: UnclearRequirement[] = project.unclearRequirements.map((u) => {
    const uKey = u.decisionKey || computeDecisionKey(`${u.phrase} ${u.suggestedQuestion}`);
    const matches =
      affectedUnclearIds.has(u.id) || (Boolean(targetKey) && uKey === targetKey);
    if (!matches) return u;
    affectedUnclearIds.add(u.id);
    return {
      ...u,
      decisionKey: uKey,
      resolutionStatus: targetStatus,
      resolvedAnswer: finalAnswer,
      reopenReason: targetStatus === 'reopened' ? trimmedReason : u.reopenReason,
      statusUpdatedAt: now,
      userEdited: true,
    };
  });

  // 3. Propagate to matching & linked ClientQuestions
  const updatedQuestions: ClientQuestion[] = project.clientQuestions.map((q) => {
    const qKey = computeDecisionKey(`${q.relatedRequirementOrDecision} ${q.question}`);
    const matches =
      q.id === questionId ||
      (q.decisionId && affectedDecisionIds.has(q.decisionId)) ||
      (q.unclearId && affectedUnclearIds.has(q.unclearId)) ||
      (q.relatedDecisionIds || []).some((id) => affectedDecisionIds.has(id)) ||
      (Boolean(targetKey) && qKey === targetKey);
    if (!matches) return q;
    return {
      ...q,
      status: targetStatus,
      clientAnswer: finalAnswer,
      reopenReason: targetStatus === 'reopened' ? trimmedReason : q.reopenReason,
      selected: targetStatus === 'pending' || targetStatus === 'reopened' ? true : false,
      editedByUser: true,
    };
  });

  // 4. Synchronize Client Requirements (confirmedRequirements)
  const topicLabel =
    targetDecision?.field ||
    (targetUnclear ? `Clarified: "${targetUnclear.phrase}"` : undefined) ||
    targetQuestion?.relatedRequirementOrDecision ||
    'Clarified Requirement';
  const topicText = `${targetDecision?.field || ''} ${targetUnclear?.phrase || ''} ${targetQuestion?.relatedRequirementOrDecision || ''} ${targetKey || ''}`.toLowerCase();

  let updatedConfirmed: ConfirmedRequirement[] = [...project.confirmedRequirements];
  const isSyncedMatch = (r: ConfirmedRequirement) =>
    (r.sourceDecisionId && affectedDecisionIds.has(r.sourceDecisionId)) ||
    (r.sourceUnclearId && affectedUnclearIds.has(r.sourceUnclearId)) ||
    (Boolean(targetKey) && r.decisionKey === targetKey && r.id.startsWith('req-sync-'));

  if (targetStatus === 'confirmed' && finalAnswer) {
    const syncId = `req-sync-${targetKey || targetDecision?.id || targetUnclear?.id || Date.now().toString(36)}`;
    const syncPhrase = targetUnclear?.phrase || `Clarified: ${finalAnswer}`;
    const existingSyncIdx = updatedConfirmed.findIndex(isSyncedMatch);
    const nextReq: ConfirmedRequirement = {
      id: existingSyncIdx >= 0 ? updatedConfirmed[existingSyncIdx].id : syncId,
      title: topicLabel,
      description: finalAnswer,
      category: inferRequirementCategoryFromTopic(topicText),
      originalPhrase: syncPhrase,
      sourceStart: targetUnclear?.sourceStart ?? -1,
      sourceEnd: targetUnclear?.sourceEnd ?? -1,
      confidence: 'explicit',
      classification: 'Confirmed',
      evidenceExplanation: targetUnclear
        ? `Clarified ambiguous phrase "${targetUnclear.phrase}" via recorded client answer.`
        : `Confirmed via client clarification for "${topicLabel}".`,
      verified: true,
      userEdited: true,
      sourceDecisionId: targetDecision?.id || resolvedDecisionId,
      sourceUnclearId: targetUnclear?.id || resolvedUnclearId,
      decisionKey: targetKey,
    };
    if (existingSyncIdx >= 0) {
      updatedConfirmed[existingSyncIdx] = nextReq;
    } else {
      updatedConfirmed.push(nextReq);
    }
  } else if (targetStatus === 'reopened' || targetStatus === 'pending' || targetStatus === 'needs_review') {
    updatedConfirmed = updatedConfirmed.filter((r) => !isSyncedMatch(r));
  }

  // 5. Propagate confirmed answers into Constraints & Brief
  let updatedConstraints: ExtractedConstraint[] = [...project.constraints];
  const updatedBrief: ProjectBriefDocument = {
    ...project.brief,
    lastEditedAt: now,
  };

  if (targetStatus === 'confirmed' && finalAnswer) {
    const setConstraint = (labelPattern: RegExp, fallbackLabel: string) => {
      let found = false;
      updatedConstraints = updatedConstraints.map((c) => {
        if (labelPattern.test(c.label)) {
          found = true;
          return { ...c, value: finalAnswer, verified: true };
        }
        return c;
      });
      if (!found) {
        updatedConstraints.push({
          id: `con-ans-${Date.now().toString(36)}`,
          label: fallbackLabel,
          value: finalAnswer,
          originalPhrase: 'Confirmed via client clarification',
          verified: true,
        });
      }
    };

    const isPlatformTopic = /platform|device|ios|android|responsive|dec-platform-devices/.test(
      topicText
    );
    const isTechTopic = /tech|stack|architecture|dec-tech/.test(topicText);

    if (/deadline|timeline|launch date|schedule|asap|quickly|fast|dec-deadline/.test(topicText)) {
      setConstraint(/deadline/i, 'Deadline');
      updatedBrief.deadline = finalAnswer;
    } else if (/budget|cost|dec-budget/.test(topicText)) {
      setConstraint(/budget/i, 'Budget Limits');
      updatedBrief.budget = finalAnswer;
    } else if (/design|modern|clean|attractive|simple|ux|brand|dec-design|dec-ux/.test(topicText)) {
      const entry = `${topicLabel}: ${finalAnswer}`;
      if (!updatedBrief.designRequirements.some((d) => d === entry)) {
        updatedBrief.designRequirements = [
          ...updatedBrief.designRequirements.filter((d) => !/to be confirmed/i.test(d)),
          entry,
        ];
      }
    } else if (isPlatformTopic && isTechTopic) {
      const { platformValue, technologiesValue } = splitPlatformAndTechnologyAnswer(finalAnswer);
      const setConstraintWithValue = (labelPattern: RegExp, fallbackLabel: string, val: string) => {
        let found = false;
        updatedConstraints = updatedConstraints.map((c) => {
          if (labelPattern.test(c.label)) {
            found = true;
            return { ...c, value: val, verified: true };
          }
          return c;
        });
        if (!found) {
          updatedConstraints.push({
            id: `con-ans-${Date.now().toString(36)}-${fallbackLabel.toLowerCase()}`,
            label: fallbackLabel,
            value: val,
            originalPhrase: 'Confirmed via client clarification',
            verified: true,
          });
        }
      };

      if (platformValue) {
        setConstraintWithValue(/platform/i, 'Platform', platformValue);
        const pEntry = `Platform: ${platformValue}`;
        if (!updatedBrief.technicalRequirements.some((t) => t === pEntry)) {
          updatedBrief.technicalRequirements = [
            ...updatedBrief.technicalRequirements.filter((t) => !/to be confirmed/i.test(t)),
            pEntry,
          ];
        }
      }
      if (technologiesValue) {
        setConstraintWithValue(/technolog/i, 'Technologies', technologiesValue);
        const tEntry = `Technologies: ${technologiesValue}`;
        if (!updatedBrief.technicalRequirements.some((t) => t === tEntry)) {
          updatedBrief.technicalRequirements = [
            ...updatedBrief.technicalRequirements.filter((t) => !/to be confirmed/i.test(t)),
            tEntry,
          ];
        }
      }
    } else if (isPlatformTopic) {
      setConstraint(/platform/i, 'Platform');
      if (!updatedBrief.technicalRequirements.some((t) => t.includes(finalAnswer))) {
        updatedBrief.technicalRequirements = [
          ...updatedBrief.technicalRequirements.filter((t) => !/to be confirmed/i.test(t)),
          `Platform / Device Support: ${finalAnswer}`,
        ];
      }
    } else if (isTechTopic || /payment|shipping|dec-payment|dec-shipping/.test(topicText)) {
      if (isTechTopic) {
        setConstraint(/technolog/i, 'Technologies');
      }
      const entry = `${topicLabel}: ${finalAnswer}`;
      if (!updatedBrief.technicalRequirements.some((t) => t === entry)) {
        updatedBrief.technicalRequirements = [
          ...updatedBrief.technicalRequirements.filter((t) => !/to be confirmed/i.test(t)),
          entry,
        ];
      }
    } else if (/content|images|hosting|domain|maintenance|responsibilit|dec-content|dec-hosting/.test(topicText)) {
      setConstraint(/client responsibilit/i, 'Client Responsibilities');
      updatedBrief.clientResponsibilities = /to be confirmed/i.test(updatedBrief.clientResponsibilities)
        ? `${topicLabel}: ${finalAnswer}`
        : updatedBrief.clientResponsibilities.includes(finalAnswer)
          ? updatedBrief.clientResponsibilities
          : `${updatedBrief.clientResponsibilities} | ${topicLabel}: ${finalAnswer}`;
    } else if (/definition of done|acceptance|revision|dec-acceptance/.test(topicText)) {
      setConstraint(/acceptance/i, 'Acceptance Criteria');
      if (!updatedBrief.definitionOfDone.some((d) => d.includes(finalAnswer))) {
        updatedBrief.definitionOfDone = [
          ...updatedBrief.definitionOfDone.filter((d) => !/to be confirmed/i.test(d)),
          finalAnswer,
        ];
      }
    } else {
      const entry = `${topicLabel}: ${finalAnswer}`;
      if (!updatedBrief.confirmedScope.some((s) => s === entry)) {
        updatedBrief.confirmedScope = [...updatedBrief.confirmedScope, entry];
      }
    }
  } else if (targetStatus === 'reopened' || targetStatus === 'pending') {
    if (/deadline|timeline|launch date|schedule|asap|quickly|fast|dec-deadline/.test(topicText)) {
      updatedConstraints = updatedConstraints.map((c) =>
        /deadline/i.test(c.label) && c.value === existingSavedAnswer
          ? { ...c, value: 'To be confirmed.', verified: false }
          : c
      );
      if (updatedBrief.deadline === existingSavedAnswer) {
        updatedBrief.deadline = 'To be confirmed.';
      }
    } else if (/budget|cost|dec-budget/.test(topicText)) {
      updatedConstraints = updatedConstraints.map((c) =>
        /budget/i.test(c.label) && c.value === existingSavedAnswer
          ? { ...c, value: 'To be confirmed.', verified: false }
          : c
      );
      if (updatedBrief.budget === existingSavedAnswer) {
        updatedBrief.budget = 'To be confirmed.';
      }
    }
  }

  // 6. Sync Deliverables confirmation status for matching decision
  const updatedDeliverables: DeliverableItem[] = project.deliverables.map((d) => {
    const fieldName = targetDecision?.field || targetQuestion?.relatedRequirementOrDecision || '';
    const matchesDeliverable =
      (d.decisionId && affectedDecisionIds.has(d.decisionId)) ||
      (fieldName && d.title.toLowerCase().includes(fieldName.toLowerCase()));
    if (!matchesDeliverable) return d;
    if (targetStatus === 'confirmed' && finalAnswer) {
      const cleanTitle = d.title.split(' — ')[0].replace(/\s*\(confirmation needed\)/i, '').trim();
      return {
        ...d,
        confirmationStatus: 'confirmed',
        title: `${cleanTitle} — ${finalAnswer}`,
      };
    }
    if (targetStatus === 'reopened' || targetStatus === 'pending') {
      const baseTitle = d.title.split(' — ')[0].replace(/\s*\(confirmation needed\)/i, '').trim();
      return {
        ...d,
        confirmationStatus: 'pending_confirmation',
        title: `${baseTitle} (confirmation needed)`,
      };
    }
    return d;
  });

  // 7. Refresh Brief Pending Decisions, Constraints, Deliverables, Checklist
  updatedBrief.projectConstraints = updatedConstraints.map((c) => `${c.label}: ${c.value}`);
  updatedBrief.deliverables = updatedDeliverables
    .filter((d) => d.confirmationStatus === 'confirmed')
    .map((d) => d.title);
  updatedBrief.pendingDecisions = updatedDecisions
    .filter((m) => !isDecisionConfirmed(m.resolutionStatus))
    .map((m) => `${m.field} (${m.priority} · ${formatDecisionStatusLabel(m.resolutionStatus)})`);
  updatedBrief.finalClarificationChecklist = buildFinalClarificationChecklist(
    updatedDecisions,
    updatedQuestions
  );

  // 8. Recalculate Readiness Score & Project Status (NEVER auto-set 'Approved')
  const readiness = calculateReadinessScore({
    confirmed: updatedConfirmed,
    unclear: updatedUnclear,
    missing: updatedDecisions,
    constraints: updatedConstraints,
    deliverables: updatedDeliverables,
    questions: updatedQuestions,
  });

  const nextProjectStatus =
    project.status === 'Approved' && targetStatus !== 'confirmed'
      ? 'Clarification Needed'
      : project.status === 'Approved'
        ? 'Approved'
        : readiness.overallScore >= 60 &&
            updatedDecisions.every((d) => d.priority !== 'critical' || isDecisionConfirmed(d.resolutionStatus))
          ? 'Ready for Review'
          : 'Clarification Needed';

  const updatedProject: ProjectRecord = {
    ...project,
    status: nextProjectStatus,
    confirmedRequirements: updatedConfirmed,
    unclearRequirements: updatedUnclear,
    missingDecisions: updatedDecisions,
    clientQuestions: updatedQuestions,
    clientMessageDraft: buildClientMessageDraft(updatedQuestions),
    constraints: updatedConstraints,
    deliverables: updatedDeliverables,
    brief: updatedBrief,
    readiness,
    updatedAt: now,
  };

  return { updatedProject };
}
