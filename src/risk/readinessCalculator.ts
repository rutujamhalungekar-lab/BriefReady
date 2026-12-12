import {
  ClientQuestion,
  ConfirmedRequirement,
  DeliverableItem,
  ExtractedConstraint,
  InformationAreaItem,
  MissingDecision,
  ReadinessBreakdown,
  UnclearRequirement,
} from '../types/briefready';

/**
 * Computes the Proposal's 10 Information Areas (Page 7):
 * Confirmed = 1 point, Unclear = 0.5 point, Missing = 0 points.
 * Overall Readiness Score = (total points / 10) * 100.
 *
 * Proposed bands:
 * - 0–39: Needs clarification
 * - 40–69: Partly ready
 * - 70–100: Ready for planning
 *
 * Guidance indicator only — not a guarantee of project success.
 */
export function calculateReadinessScore(params: {
  confirmed: ConfirmedRequirement[];
  unclear: UnclearRequirement[];
  missing: MissingDecision[];
  constraints: ExtractedConstraint[];
  deliverables: DeliverableItem[];
  questions?: ClientQuestion[];
}): ReadinessBreakdown {
  const { confirmed, unclear, missing, constraints, deliverables, questions = [] } = params;

  const isConfirmedConstraint = (keyword: RegExp) =>
    constraints.some(
      (c) =>
        keyword.test(c.label) &&
        c.value.trim() !== '' &&
        !/to be confirmed/i.test(c.value)
    );

  const isConfirmedStatus = (status?: string) =>
    status === 'confirmed' || status === 'resolved';

  const hasMissing = (keyword: RegExp) =>
    missing.some((m) => !isConfirmedStatus(m.resolutionStatus) && keyword.test(m.field));

  const hasResolvedMissing = (keyword: RegExp) =>
    missing.some((m) => isConfirmedStatus(m.resolutionStatus) && keyword.test(m.field));

  const unresolvedUnclear = unclear.filter((u) => !isConfirmedStatus(u.resolutionStatus));
  const resolvedUnclear = unclear.filter((u) => isConfirmedStatus(u.resolutionStatus));

  const area = (
    name: string,
    status: InformationAreaItem['status']
  ): InformationAreaItem => ({
    area: name,
    status,
    points: status === 'confirmed' ? 1 : status === 'unclear' ? 0.5 : 0,
  });

  // 1. Goal and purpose
  const hasGoal =
    confirmed.some((c) => /website|application|e-commerce|bakery|purpose/i.test(c.title) || /platform/i.test(c.category)) ||
    confirmed.length >= 1;
  const goalStatus: InformationAreaItem['status'] = hasGoal ? 'confirmed' : 'missing';

  // 2. Pages and structure
  const hasExplicitPages = confirmed.some((c) => /pages/i.test(c.category));
  const missingPages = hasMissing(/page|structure|navigation/i);
  const pagesStatus: InformationAreaItem['status'] =
    hasExplicitPages && !missingPages
      ? 'confirmed'
      : hasResolvedMissing(/page|structure/i)
        ? 'confirmed'
        : hasExplicitPages
          ? 'unclear'
          : 'missing';

  // 3. Core features
  const hasFeatures = confirmed.some((c) =>
    /features|functional/i.test(c.category)
  );
  const featuresStatus: InformationAreaItem['status'] = hasFeatures ? 'confirmed' : 'missing';

  // 4. Content and assets
  const hasContentConfirmed =
    confirmed.some((c) => /client responsibilities/i.test(c.category)) ||
    isConfirmedConstraint(/client responsibilities/i);
  const missingContent = hasMissing(/content|images|descriptions|inventory/i);
  const contentStatus: InformationAreaItem['status'] =
    hasResolvedMissing(/content|images|descriptions/i)
      ? 'confirmed'
      : hasContentConfirmed && !missingContent
        ? 'confirmed'
        : hasContentConfirmed
          ? 'unclear'
          : 'missing';

  // 5. Design expectations
  const hasDesignConfirmed =
    confirmed.some((c) => /design/i.test(c.category)) ||
    hasResolvedMissing(/design|style|brand|visual|aesthetic|ux|simple|modern|clean|attractive/i) ||
    resolvedUnclear.some((u) => /modern|attractive|simple|clean|professional/i.test(u.phrase));
  const hasUnclearDesign = unresolvedUnclear.some((u) =>
    /modern|attractive|simple|clean|professional/i.test(u.phrase)
  );
  const designStatus: InformationAreaItem['status'] =
    hasDesignConfirmed && !hasUnclearDesign
      ? 'confirmed'
      : hasUnclearDesign || hasDesignConfirmed
        ? 'unclear'
        : 'missing';

  // 6. Deadline
  const hasExplicitDeadline =
    isConfirmedConstraint(/deadline/i) ||
    confirmed.some((c) => /deadlines/i.test(c.category)) ||
    hasResolvedMissing(/deadline|date|timeline|launch/i) ||
    resolvedUnclear.some((u) => /asap|soon|quickly|fast|urgent/i.test(u.phrase));
  const hasVagueTimeline = unresolvedUnclear.some((u) =>
    /asap|soon|quickly|fast|urgent/i.test(u.phrase)
  );
  const deadlineStatus: InformationAreaItem['status'] =
    hasExplicitDeadline && !hasVagueTimeline
      ? 'confirmed'
      : hasExplicitDeadline || hasVagueTimeline
        ? 'unclear'
        : 'missing';

  // 7. Budget
  const hasBudget =
    isConfirmedConstraint(/budget/i) ||
    confirmed.some((c) => /budget/i.test(c.category)) ||
    hasResolvedMissing(/budget/i);
  const budgetStatus: InformationAreaItem['status'] = hasBudget ? 'confirmed' : 'missing';

  // 8. Responsibilities
  const missingResp = hasMissing(/hosting|domain|maintenance|responsibilit|admin permission/i);
  const resolvedResp = hasResolvedMissing(/hosting|domain|maintenance|responsibilit/i);
  const respStatus: InformationAreaItem['status'] =
    !missingResp && (resolvedResp || hasContentConfirmed)
      ? 'confirmed'
      : hasContentConfirmed && missingResp
        ? 'unclear'
        : 'missing';

  // 9. Acceptance criteria
  const missingAcceptance = hasMissing(/definition of done|acceptance|revision/i);
  const resolvedAcceptance = hasResolvedMissing(/definition of done|acceptance|revision/i);
  const acceptanceStatus: InformationAreaItem['status'] =
    resolvedAcceptance || (isConfirmedConstraint(/acceptance/i) && !missingAcceptance)
      ? 'confirmed'
      : 'missing';

  // 10. Device support
  const hasDeviceConfirmed =
    confirmed.some((c) =>
      /mobile-friendly|responsive|platform|ios|android/i.test(c.title + ' ' + c.originalPhrase)
    ) ||
    hasResolvedMissing(/platform|device|ios|android|mobile|responsive/i) ||
    resolvedUnclear.some((u) => /responsive|mobile-friendly/i.test(u.phrase));
  const hasUnclearDevice = unresolvedUnclear.some((u) => /responsive|mobile-friendly/i.test(u.phrase));
  const hasResolvedDevice =
    hasResolvedMissing(/platform|device|ios|android|mobile|responsive/i) ||
    resolvedUnclear.some((u) => /responsive|mobile-friendly/i.test(u.phrase));
  const deviceStatus: InformationAreaItem['status'] =
    hasResolvedDevice && !hasUnclearDevice
      ? 'confirmed'
      : hasUnclearDevice || hasDeviceConfirmed
        ? 'unclear' // e.g., "mobile-friendly" stated, specific devices/screen sizes need confirmation
        : 'missing';

  const informationAreas: InformationAreaItem[] = [
    area('Goal and purpose', goalStatus),
    area('Pages and structure', pagesStatus),
    area('Core features', featuresStatus),
    area('Content and assets', contentStatus),
    area('Design expectations', designStatus),
    area('Deadline', deadlineStatus),
    area('Budget', budgetStatus),
    area('Responsibilities', respStatus),
    area('Acceptance criteria', acceptanceStatus),
    area('Device support', deviceStatus),
  ];

  const totalPoints = informationAreas.reduce((acc, item) => acc + item.points, 0);
  let overallScore = Math.round((totalPoints / informationAreas.length) * 100);

  // Priority-weighted penalty & cap for open (non-confirmed) decisions and standalone questions
  // Avoids double-counting questions already linked to an open MissingDecision or UnclearRequirement
  const openDecisionIds = new Set(
    missing.filter((m) => !isConfirmedStatus(m.resolutionStatus)).map((m) => m.id)
  );
  const openUnclearIds = new Set(
    unclear.filter((u) => !isConfirmedStatus(u.resolutionStatus)).map((u) => u.id)
  );

  let p1Open = missing.filter(
    (m) => !isConfirmedStatus(m.resolutionStatus) && m.priority === 'critical'
  ).length;
  let p2Open = missing.filter(
    (m) => !isConfirmedStatus(m.resolutionStatus) && m.priority === 'important'
  ).length;
  let p3Open = missing.filter(
    (m) => !isConfirmedStatus(m.resolutionStatus) && m.priority === 'optional'
  ).length;

  for (const q of questions) {
    if (isConfirmedStatus(q.status)) continue;
    const linkedToOpenDecision =
      (q.decisionId && openDecisionIds.has(q.decisionId)) ||
      (q.relatedDecisionIds || []).some((id) => openDecisionIds.has(id));
    const linkedToOpenUnclear = Boolean(q.unclearId && openUnclearIds.has(q.unclearId));
    if (linkedToOpenDecision || linkedToOpenUnclear) continue;

    if (q.priority === 'critical') p1Open += 1;
    else if (q.priority === 'important') p2Open += 1;
    else p3Open += 1;
  }

  const priorityPenalty = Math.min(30, p1Open * 4 + p2Open * 2 + p3Open * 1);
  overallScore = Math.max(0, overallScore - priorityPenalty);

  if (p1Open > 0) {
    overallScore = Math.min(overallScore, 79);
  } else if (p2Open > 0) {
    overallScore = Math.min(overallScore, 89);
  } else if (p3Open > 0) {
    overallScore = Math.min(overallScore, 96);
  }

  let bandLabel: ReadinessBreakdown['bandLabel'] = 'Needs clarification';
  if (overallScore >= 70) bandLabel = 'Ready for planning';
  else if (overallScore >= 40) bandLabel = 'Partly ready';

  // Detailed analytical bars
  const toScore = (st: InformationAreaItem['status']) =>
    st === 'confirmed' ? 95 : st === 'unclear' ? 45 : 10;

  const confirmedDeliv = deliverables.filter((d) => d.confirmationStatus === 'confirmed').length;
  const pendingDeliv = deliverables.filter((d) => d.confirmationStatus === 'pending_confirmation').length;
  const deliverableClarity =
    confirmedDeliv > 0
      ? Math.round(25 + (confirmedDeliv / (confirmedDeliv + pendingDeliv)) * 70)
      : 10;

  const scopeClarity = Math.round((toScore(goalStatus) + toScore(pagesStatus) + toScore(featuresStatus)) / 3);
  const deadlineClarity = toScore(deadlineStatus);
  const responsibilityClarity = Math.round((toScore(contentStatus) + toScore(respStatus)) / 2);
  const technicalClarity = Math.round((toScore(deviceStatus) + toScore(designStatus)) / 2);
  const acceptanceCriteriaClarity = Math.round((toScore(acceptanceStatus) + toScore(budgetStatus)) / 2);

  const unresolvedBlockers = missing
    .filter((m) => !isConfirmedStatus(m.resolutionStatus) && m.priority === 'critical')
    .map((m) => `${m.field}: ${m.reason}`);

  const recommendations: string[] = [];
  if (unresolvedUnclear.length > 0) {
    recommendations.push(
      `Clarify ${unresolvedUnclear.length} ambiguous term${unresolvedUnclear.length > 1 ? 's' : ''} before committing to design or schedule.`
    );
  }
  if (unresolvedBlockers.length > 0) {
    recommendations.push(
      `Resolve ${unresolvedBlockers.length} P1 Blocking decision${unresolvedBlockers.length > 1 ? 's' : ''} (${missing
        .filter((m) => !isConfirmedStatus(m.resolutionStatus) && m.priority === 'critical')
        .slice(0, 3)
        .map((m) => m.field)
        .join(', ')}) before starting work.`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push('Send the Client Approval Preview to confirm scope before starting.');
  }

  return {
    overallScore: Math.max(0, Math.min(100, overallScore)),
    scopeClarity,
    deliverableClarity,
    deadlineClarity,
    responsibilityClarity,
    technicalClarity,
    acceptanceCriteriaClarity,
    informationAreas,
    bandLabel,
    explanation:
      'Guidance only — calculated from 10 key information areas (Confirmed = 1 pt, Unclear = 0.5 pt, Missing = 0 pt). Not a prediction or guarantee of project success.',
    unresolvedBlockers,
    recommendations,
  };
}
