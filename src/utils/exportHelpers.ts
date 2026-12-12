import { jsPDF } from 'jspdf';
import { ProjectRecord } from '../types/briefready';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      document.body.removeChild(textarea);
      return false;
    }
  }
}

export function formatBriefAsPlainText(project: ProjectRecord, includeDisclaimer = true): string {
  const b = project.brief;
  const lines: string[] = [
    `BRIEFREADY PROJECT BRIEF (DRAFT, NEEDS HUMAN REVIEW)`,
    `==================================================`,
    `Project Title: ${b.projectTitle}`,
    `Category: ${project.category || 'General'}`,
    `Readiness Score: ${project.readiness.overallScore}/100 (${project.readiness.bandLabel} · guidance only)`,
    `Last Updated: ${new Date(project.updatedAt).toLocaleString()}`,
    ``,
    `1. PROJECT OVERVIEW`,
    b.projectOverview,
    ``,
    `2. PROBLEM STATEMENT`,
    b.problemStatement || 'To be confirmed.',
    ``,
    `3. PROJECT OBJECTIVES`,
    b.projectObjective,
    ``,
    `4. TARGET AUDIENCE`,
    b.targetAudience,
    ``,
    `5. SCOPE INCLUDED & CONFIRMED FUNCTIONAL REQUIREMENTS`,
    ...(b.confirmedScope.length ? b.confirmedScope.map((s) => `- ${s}`) : ['- To be confirmed.']),
    ...(b.functionalRequirements.length ? b.functionalRequirements.map((s) => `- ${s}`) : []),
    ``,
    `6. NON-FUNCTIONAL REQUIREMENTS`,
    ...(b.nonFunctionalRequirements.length ? b.nonFunctionalRequirements.map((s) => `- ${s}`) : ['- To be confirmed.']),
    ``,
    `7. DESIGN REQUIREMENTS`,
    ...(b.designRequirements.length ? b.designRequirements.map((s) => `- ${s}`) : ['- To be confirmed.']),
    ``,
    `8. TECHNICAL REQUIREMENTS`,
    ...(b.technicalRequirements.length ? b.technicalRequirements.map((s) => `- ${s}`) : ['- To be confirmed.']),
    ``,
    `9. CONFIRMED DELIVERABLES`,
    ...(b.deliverables.length ? b.deliverables.map((s) => `- ${s}`) : ['- To be confirmed.']),
    ``,
    `10. CONTENT & RESPONSIBILITIES`,
    `- Content Responsibilities: ${b.contentResponsibilities}`,
    `- Client Responsibilities: ${b.clientResponsibilities}`,
    `- Developer Responsibilities: ${b.developerResponsibilities}`,
    ``,
    `11. CONSTRAINTS, DEADLINE & BUDGET`,
    `- Deadline: ${b.deadline}`,
    `- Budget: ${b.budget}`,
    ...(b.projectConstraints.length ? b.projectConstraints.map((c) => `- ${c}`) : []),
    ``,
    `12. SCOPE EXCLUDED`,
    ...(b.exclusions.length ? b.exclusions.map((s) => `- ${s}`) : ['- None specified.']),
    ``,
    `13. PENDING DECISIONS`,
    ...(b.pendingDecisions.length ? b.pendingDecisions.map((s) => `- ${s}`) : ['- None.']),
    ``,
    `14. ASSUMPTIONS REQUIRING APPROVAL`,
    ...(b.assumptionsRequiringApproval?.length ? b.assumptionsRequiringApproval.map((s) => `- ${s}`) : ['- None recorded.']),
    ``,
    `15. RISKS & DEPENDENCIES`,
    ...(b.risksAndDependencies.length ? b.risksAndDependencies.map((s) => `- ${s}`) : ['- None identified.']),
    ``,
    `16. ACCEPTANCE CRITERIA (DEFINITION OF DONE)`,
    ...(b.definitionOfDone.length ? b.definitionOfDone.map((s) => `- ${s}`) : ['- To be confirmed.']),
    ``,
    `17. FINAL CLARIFICATION CHECKLIST`,
    ...(b.finalClarificationChecklist?.length ? b.finalClarificationChecklist.map((s) => `- ${s}`) : ['- No open clarifications.']),
  ];

  if (includeDisclaimer) {
    lines.push(
      ``,
      `--------------------------------------------------`,
      `NOTE: This document summarizes confirmed client statements and open decisions for clarification. It is not a legally binding contract or signed approval.`
    );
  }
  return lines.join('\n');
}

export function exportProjectBriefPdf(
  project: ProjectRecord,
  options: { includeEvidence: boolean; includeDisclaimer: boolean; mode?: 'brief' | 'approval' }
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  const contentTop = 58;
  const contentBottom = pageHeight - 54;
  let y = contentTop;

  const COLORS = {
    primary: [21, 94, 239] as [number, number, number], // #155EEF
    indigo: [30, 27, 107] as [number, number, number], // #1E1B6B
    violet: [124, 58, 237] as [number, number, number], // #7C3AED
    ink: [15, 23, 42] as [number, number, number], // #0F172A
    body: [51, 65, 85] as [number, number, number], // #334155
    muted: [100, 116, 139] as [number, number, number], // #64748B
    border: [217, 226, 245] as [number, number, number], // #D9E2F5
    surface: [243, 246, 254] as [number, number, number], // #F3F6FE
    zebra: [248, 250, 252] as [number, number, number], // #F8FAFC
    emerald: [5, 150, 105] as [number, number, number],
    amber: [217, 119, 6] as [number, number, number],
    orange: [234, 88, 12] as [number, number, number],
    rose: [217, 27, 115] as [number, number, number],
  };

  const ensureSpace = (needed = 24) => {
    if (y + needed > contentBottom) {
      doc.addPage();
      y = contentTop;
    }
  };

  const getStatusColor = (status: string): [number, number, number] => {
    const s = status.toLowerCase();
    if (s.includes('confirm') || s.includes('approv') || s.includes('resolv')) return COLORS.emerald;
    if (s.includes('unclear')) return COLORS.amber;
    if (s.includes('pending') || s.includes('review') || s.includes('reopen')) return COLORS.orange;
    return COLORS.rose;
  };

  const drawStatusPill = (text: string, x: number, baselineY: number) => {
    const color = getStatusColor(text);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const label = text.toUpperCase();
    const w = doc.getTextWidth(label) + 12;
    doc.setFillColor(
      Math.min(255, color[0] + 200),
      Math.min(255, color[1] + 200),
      Math.min(255, color[2] + 200)
    );
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.roundedRect(x, baselineY - 9, w, 13, 3, 3, 'FD');
    doc.setTextColor(color[0], color[1], color[2]);
    doc.text(label, x + 6, baselineY);
    return w;
  };

  const addSectionHeading = (num: number, title: string) => {
    ensureSpace(52);
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...COLORS.primary);
    const numStr = `${String(num).padStart(2, '0')}.`;
    doc.text(numStr, margin, y);
    doc.setTextColor(...COLORS.ink);
    doc.text(title, margin + 22, y);
    y += 6;
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  const addParagraph = (text: string, indent = 0, italic = false) => {
    const clean = (text || 'To be confirmed.').trim();
    doc.setFont('helvetica', italic ? 'italic' : 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...(italic ? COLORS.muted : COLORS.body));
    const wrapped = doc.splitTextToSize(clean, maxWidth - indent);
    for (const line of wrapped) {
      ensureSpace(15);
      doc.text(line, margin + indent, y);
      y += 13.5;
    }
    y += 3;
  };

  const addBulletList = (items: string[], emptyFallback = 'To be confirmed.') => {
    if (!items || items.length === 0) {
      addParagraph(emptyFallback, 6, true);
      return;
    }
    for (const item of items) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const wrapped = doc.splitTextToSize(item, maxWidth - 16);
      ensureSpace(wrapped.length * 13.5 + 4);
      doc.setTextColor(...COLORS.primary);
      doc.text('•', margin + 4, y);
      doc.setTextColor(...COLORS.body);
      for (const line of wrapped) {
        doc.text(line, margin + 14, y);
        y += 13.5;
      }
      y += 2;
    }
  };

  const drawCalloutBox = (title: string, body: string, accent: [number, number, number]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const wrapped = doc.splitTextToSize(body, maxWidth - 24);
    const boxHeight = 26 + wrapped.length * 13.5;
    ensureSpace(boxHeight + 8);

    doc.setFillColor(...COLORS.surface);
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(margin, y, maxWidth, boxHeight, 4, 4, 'FD');
    doc.setFillColor(...accent);
    doc.rect(margin, y, 4, boxHeight, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(title, margin + 12, y + 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.body);
    let innerY = y + 30;
    for (const line of wrapped) {
      doc.text(line, margin + 12, innerY);
      innerY += 13.5;
    }
    y += boxHeight + 10;
  };

  const drawTable = (
    headers: string[],
    rows: Array<{ cells: string[]; statusCol?: number }>,
    colWidths: number[]
  ) => {
    const padX = 8;
    const padY = 6;
    const headerH = 22;

    const drawHeader = () => {
      ensureSpace(headerH + 20);
      doc.setFillColor(...COLORS.indigo);
      doc.rect(margin, y, maxWidth, headerH, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      let x = margin;
      headers.forEach((h, i) => {
        doc.text(h, x + padX, y + 14);
        x += colWidths[i];
      });
      y += headerH;
    };

    drawHeader();

    rows.forEach((row, rIdx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const wrappedCells = row.cells.map((cell, i) =>
        doc.splitTextToSize(cell || '—', colWidths[i] - padX * 2)
      );
      const maxLines = Math.max(1, ...wrappedCells.map((w) => w.length));
      const rowH = Math.max(20, maxLines * 11.5 + padY * 2);

      if (y + rowH > contentBottom) {
        doc.addPage();
        y = contentTop;
        drawHeader();
      }

      if (rIdx % 2 === 1) {
        doc.setFillColor(...COLORS.zebra);
        doc.rect(margin, y, maxWidth, rowH, 'F');
      }
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.5);
      doc.line(margin, y + rowH, margin + maxWidth, y + rowH);

      let x = margin;
      wrappedCells.forEach((lines, cIdx) => {
        if (row.statusCol === cIdx) {
          const st = row.cells[cIdx] || 'Pending';
          const color = getStatusColor(st);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(...color);
          doc.text(st, x + padX, y + padY + 9);
        } else {
          doc.setFont('helvetica', cIdx === 0 ? 'bold' : 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(...(cIdx === 0 ? COLORS.ink : COLORS.body));
          let cellY = y + padY + 9;
          for (const line of lines) {
            doc.text(line, x + padX, cellY);
            cellY += 11.5;
          }
        }
        x += colWidths[cIdx];
      });
      y += rowH;
    });
    y += 10;
  };

  // ==================== COVER PAGE ====================
  // Top brand accent band
  doc.setFillColor(...COLORS.indigo);
  doc.rect(0, 0, pageWidth, 140, 'F');
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 134, pageWidth, 6, 'F');

  // BriefReady logo mark
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, 38, 30, 30, 6, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.primary);
  doc.text('B', margin + 9, 59);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('BriefReady', margin + 40, 56);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(219, 234, 254);
  doc.text('PROJECT CLARITY & CLIENT PROPOSAL', margin + 40, 70);

  // Status badge on cover
  const statusLabel =
    project.status === 'Approved'
      ? 'CLIENT-APPROVED PROPOSAL'
      : project.status === 'Ready for Review'
        ? 'READY FOR REVIEW'
        : 'DRAFT · CLARIFICATION NEEDED';
  drawStatusPill(statusLabel, margin, 185);

  // Cover Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(...COLORS.ink);
  const titleLines = doc.splitTextToSize(
    project.brief.projectTitle || project.name || 'Project Proposal',
    maxWidth
  );
  let coverY = 225;
  for (const line of titleLines) {
    doc.text(line, margin, coverY);
    coverY += 28;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.muted);
  doc.text(
    options.mode === 'approval'
      ? 'Client-Facing Scope & Clarification Approval Document'
      : 'Structured Project Brief & Scope Clarity Proposal',
    margin,
    coverY + 4
  );

  // Cover Metadata Card
  const metaY = coverY + 34;
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(margin, metaY, maxWidth, 148, 6, 6, 'FD');

  const metaRows: Array<[string, string]> = [
    ['Project Category', project.category || 'General Project'],
    ['Document Version', `Version ${project.currentVersion}`],
    ['Preparation Date', new Date(project.updatedAt || Date.now()).toLocaleDateString()],
    [
      'Readiness Score',
      `${project.readiness.overallScore} / 100 (${project.readiness.bandLabel})`,
    ],
    ['Workflow Status', project.status],
    ['Prepared With', project.aiProviderUsed || 'BriefReady'],
  ];

  let my = metaY + 24;
  metaRows.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(k, margin + 18, my);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COLORS.ink);
    doc.text(v, margin + 165, my);
    my += 21;
  });

  // Cover Summary / Disclaimer Box
  if (options.includeDisclaimer) {
    const discY = pageHeight - 135;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(margin, discY, maxWidth, 64, 5, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.ink);
    doc.text('Scope & Readiness Notice', margin + 14, discY + 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    const discLines = doc.splitTextToSize(
      'This proposal separates verified client requirements from open decisions and ambiguous wording. Readiness measures requirement clarity, not project success probability. Unconfirmed items remain marked "To be confirmed" until formally agreed.',
      maxWidth - 28
    );
    let dy = discY + 32;
    discLines.forEach((line: string) => {
      doc.text(line, margin + 14, dy);
      dy += 11;
    });
  }

  // ==================== PROPOSAL BODY ====================
  doc.addPage();
  y = contentTop;
  let secNum = 1;

  // 1. Project Overview
  addSectionHeading(secNum++, 'Project Overview');
  addParagraph(project.brief.projectOverview || 'To be confirmed.');

  // 2. Problem Statement and Objectives
  addSectionHeading(secNum++, 'Problem Statement and Objectives');
  drawCalloutBox(
    'Problem Statement',
    project.brief.problemStatement || 'To be confirmed.',
    COLORS.primary
  );
  addParagraph(`Project Objective: ${project.brief.projectObjective || 'To be confirmed.'}`);

  // 3. Target Audience
  addSectionHeading(secNum++, 'Target Audience');
  addParagraph(project.brief.targetAudience || 'To be confirmed.');

  // 4. Confirmed Scope and Deliverables
  addSectionHeading(secNum++, 'Confirmed Scope and Deliverables');
  if (project.confirmedRequirements.length > 0) {
    const scopeRows = project.confirmedRequirements.map((req) => {
      const evidence =
        options.includeEvidence && req.originalPhrase
          ? ` (Source: "${req.originalPhrase}")`
          : '';
      return {
        cells: [
          req.title,
          req.category || 'General',
          `${req.description}${evidence}`,
          req.verified ? 'Confirmed' : 'Pending',
        ],
        statusCol: 3,
      };
    });
    drawTable(
      ['Requirement', 'Category', 'Details', 'Status'],
      scopeRows,
      [125, 85, maxWidth - 275, 65]
    );
  } else {
    addParagraph('No confirmed requirements recorded yet.', 0, true);
  }

  if (project.deliverables.length > 0) {
    const delivRows = project.deliverables.map((d) => ({
      cells: [
        d.title.replace(/\s*\(confirmation needed\)/i, ''),
        d.confirmationStatus === 'confirmed' ? 'Confirmed' : 'Pending',
        d.completed ? 'Completed' : 'Open',
      ],
      statusCol: 1,
    }));
    drawTable(
      ['Deliverable', 'Confirmation', 'Progress'],
      delivRows,
      [maxWidth - 150, 80, 70]
    );
  }

  // 5. Functional Requirements
  if (project.brief.functionalRequirements.length > 0) {
    addSectionHeading(secNum++, 'Functional Requirements');
    addBulletList(project.brief.functionalRequirements);
  }

  // 6. Design Expectations
  if (
    project.brief.designRequirements.length > 0 ||
    project.unclearRequirements.some((u) => /modern|clean|attractive|simple|design/i.test(u.phrase))
  ) {
    addSectionHeading(secNum++, 'Design Expectations');
    if (project.brief.designRequirements.length > 0) {
      addBulletList(project.brief.designRequirements);
    } else {
      addParagraph(
        'Design style expectations contain subjective terms awaiting visual references.',
        0,
        true
      );
    }
  }

  // 7. Technical Requirements and Technology Stack
  const platformConstraint = project.constraints.find((c) => /platform/i.test(c.label));
  const techConstraint = project.constraints.find((c) => /technolog/i.test(c.label));
  addSectionHeading(secNum++, 'Technical Requirements and Technology Stack');
  drawTable(
    ['Technical Area', 'Specification', 'Status'],
    [
      {
        cells: [
          'Platform',
          platformConstraint?.value || 'To be confirmed.',
          platformConstraint?.verified ? 'Confirmed' : 'Pending',
        ],
        statusCol: 2,
      },
      {
        cells: [
          'Technologies',
          techConstraint?.value || 'To be confirmed.',
          techConstraint?.verified ? 'Confirmed' : 'Pending',
        ],
        statusCol: 2,
      },
    ],
    [130, maxWidth - 205, 75]
  );
  if (project.brief.technicalRequirements.length > 0) {
    addBulletList(project.brief.technicalRequirements);
  }

  // 8. Timeline and Milestones
  addSectionHeading(secNum++, 'Timeline and Milestones');
  const deadlineConstraint = project.constraints.find((c) => /deadline/i.test(c.label));
  drawTable(
    ['Milestone / Timeline Item', 'Target', 'Status'],
    [
      {
        cells: [
          'Target Launch / Deadline',
          project.brief.deadline || deadlineConstraint?.value || 'To be confirmed.',
          !/to be confirmed/i.test(project.brief.deadline || '') ? 'Confirmed' : 'Pending',
        ],
        statusCol: 2,
      },
    ],
    [160, maxWidth - 235, 75]
  );

  // 9. Budget and Constraints
  addSectionHeading(secNum++, 'Budget and Constraints');
  const constraintRows =
    project.constraints.length > 0
      ? project.constraints.map((c) => ({
          cells: [c.label, c.value, c.verified && !/to be confirmed/i.test(c.value) ? 'Confirmed' : 'Pending'],
          statusCol: 2,
        }))
      : [
          {
            cells: ['Budget', project.brief.budget || 'To be confirmed.', 'Pending'],
            statusCol: 2,
          },
        ];
  drawTable(['Constraint', 'Details', 'Status'], constraintRows, [140, maxWidth - 215, 75]);

  // 10. Client Responsibilities
  addSectionHeading(secNum++, 'Client Responsibilities');
  drawTable(
    ['Role / Area', 'Responsibility Summary'],
    [
      { cells: ['Client Responsibilities', project.brief.clientResponsibilities || 'To be confirmed.'] },
      { cells: ['Content Responsibilities', project.brief.contentResponsibilities || 'To be confirmed.'] },
      { cells: ['Developer Responsibilities', project.brief.developerResponsibilities || 'To be confirmed.'] },
    ],
    [160, maxWidth - 160]
  );

  // 11. Pending Decisions and Clarifications
  addSectionHeading(secNum++, 'Pending Decisions and Clarifications');
  const clarificationRows = [
    ...project.missingDecisions.map((m) => ({
      cells: [
        m.field,
        m.priority === 'critical' ? 'P1 Blocking' : m.priority === 'important' ? 'P2 Important' : 'P3 Helpful',
        m.resolvedAnswer ? `Answer: ${m.resolvedAnswer}` : m.suggestedQuestion || m.reason,
        m.resolutionStatus === 'confirmed' || m.resolutionStatus === 'resolved'
          ? 'Confirmed'
          : m.resolutionStatus === 'needs_review' || m.resolutionStatus === 'reopened'
            ? 'Pending'
            : 'Missing',
      ],
      statusCol: 3,
    })),
    ...project.unclearRequirements.map((u) => ({
      cells: [
        `Ambiguous: "${u.phrase}"`,
        'Clarify',
        u.resolvedAnswer ? `Answer: ${u.resolvedAnswer}` : u.clarificationNeeded,
        u.resolutionStatus === 'confirmed' || u.resolutionStatus === 'resolved'
          ? 'Confirmed'
          : 'Unclear',
      ],
      statusCol: 3,
    })),
  ];

  if (clarificationRows.length > 0) {
    drawTable(
      ['Topic', 'Priority', 'Question / Recorded Answer', 'Status'],
      clarificationRows,
      [130, 70, maxWidth - 270, 70]
    );
  } else {
    addParagraph('All decisions and clarifications have been resolved.', 0, true);
  }

  // 12. Acceptance Criteria
  addSectionHeading(secNum++, 'Acceptance Criteria');
  addBulletList(
    project.brief.definitionOfDone,
    'Acceptance criteria to be confirmed prior to development kickoff.'
  );

  // 13. Final Approval
  addSectionHeading(secNum++, 'Final Approval');
  drawCalloutBox(
    project.status === 'Approved' ? 'Client Approval Recorded' : 'Pending Client Sign-Off',
    project.status === 'Approved'
      ? `This project brief (Version ${project.currentVersion}) has been marked as Client-Approved.`
      : 'Please review the confirmed scope and resolve any remaining pending decisions above before formal sign-off.',
    project.status === 'Approved' ? COLORS.emerald : COLORS.amber
  );

  ensureSpace(64);
  doc.setDrawColor(...COLORS.border);
  doc.line(margin, y + 28, margin + 210, y + 28);
  doc.line(pageWidth - margin - 210, y + 28, pageWidth - margin, y + 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.muted);
  doc.text('Client Signature & Date', margin, y + 40);
  doc.text('Prepared By (BriefReady Workspace)', pageWidth - margin - 210, y + 40);

  // ==================== RUNNING HEADERS & FOOTERS ====================
  const totalPages = doc.getNumberOfPages();
  const shortTitle = (project.brief.projectTitle || project.name || 'Project Brief').slice(0, 48);
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    if (i > 1) {
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.5);
      doc.line(margin, 38, pageWidth - margin, 38);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...COLORS.primary);
      doc.text('BriefReady · Client Proposal', margin, 30);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.muted);
      doc.text(`${shortTitle} (v${project.currentVersion})`, pageWidth - margin, 30, {
        align: 'right',
      });
    }

    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(`BriefReady — ${shortTitle}`, margin, pageHeight - 23);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 23, {
      align: 'right',
    });
  }

  const safeFileName = (project.brief.projectTitle || project.name || 'briefready-brief')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`${safeFileName || 'briefready'}-v${project.currentVersion}.pdf`);
}

export async function shareDocument(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // Fallback to clipboard if user cancels or iframe restricts Web Share
    }
  }
  const ok = await copyTextToClipboard(text);
  return ok ? 'copied' : 'failed';
}
