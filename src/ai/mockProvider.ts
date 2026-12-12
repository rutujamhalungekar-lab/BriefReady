import { verifyEvidencePhrase } from '../ai/evidenceVerifier';
import { calculateReadinessScore } from '../risk/readinessCalculator';
import {
  ClientQuestion,
  ConfirmedRequirement,
  DeliverableItem,
  ExtractedConstraint,
  ImpactItem,
  MissingDecision,
  ProjectBriefDocument,
  ProjectRecord,
  ScopeComparisonResult,
  ScopeRisk,
  UnclearRequirement,
} from '../types/briefready';
import {
  buildClientMessageDraft,
  buildFinalClarificationChecklist,
  computeDecisionKey,
  deduplicateAndLinkQuestions,
} from './questionAndDecisionEngine';

function uid(prefix: string, idx: number): string {
  return `${prefix}-${Date.now().toString(36)}-${idx}`;
}

interface VagueRule {
  pattern: RegExp;
  reason: string;
  clarificationNeeded: string;
  question: string;
  impact: string;
}

const VAGUE_RULES: VagueRule[] = [
  {
    pattern: /\bmodern\b/i,
    reason: 'The term "modern" is subjective and does not specify a visual style, layout structure, or reference aesthetic.',
    clarificationNeeded: 'Preferred design direction, brand guidelines, or 2–3 reference sites.',
    question: 'Could you share 2–3 example websites or visual styles that match what you mean by "modern"?',
    impact: 'May cause multiple design revisions if visual expectations differ from the initial concept.',
  },
  {
    pattern: /\bsimple\b/i,
    reason: '"Simple" does not clarify whether it refers to visual minimalism, fewer pages, or reduced feature complexity.',
    clarificationNeeded: 'Whether simplicity applies to navigation/UI or limiting advanced features.',
    question: 'When you say "simple", do you mean a minimalist layout, fewer steps for users, or a smaller initial feature set?',
    impact: 'Could hide complex workflow expectations behind an understated phrase.',
  },
  {
    pattern: /\battractive\b/i,
    reason: '"Attractive" is subjective and gives no measurable acceptance criteria for visual design.',
    clarificationNeeded: 'Brand colors, typography, imagery expectations, and target audience tone.',
    question: 'Do you have existing brand colors, logos, or style references that define an "attractive" look for your audience?',
    impact: 'Increases risk of subjective design rework during review.',
  },
  {
    pattern: /\bclean design\b|\bclean\b/i,
    reason: '"Clean design" does not define spacing, color palette, typography, or layout density.',
    clarificationNeeded: 'Design system preferences, color scheme, and layout examples.',
    question: 'What kind of visual style or reference apps represent a "clean design" for your customers?',
    impact: 'Design direction remains unverified until mockups are reviewed.',
  },
  {
    pattern: /\buser[- ]friendly\b|\beasy to use\b/i,
    reason: '"User-friendly" does not specify accessibility standards, user flows, or target user proficiency.',
    clarificationNeeded: 'Key user journeys and any specific accessibility or UX expectations.',
    question: 'Which core user actions must be fastest or easiest to complete for your target customers?',
    impact: 'Unclear UX priorities can affect navigation structure and testing criteria.',
  },
  {
    pattern: /\bas soon as possible\b|\bASAP\b|\bquickly\b|\bfast\b/i,
    reason: 'Urgency wording does not establish a concrete calendar deadline, milestone dates, or launch window.',
    clarificationNeeded: 'Target launch date and whether a phased rollout is acceptable.',
    question: 'What specific target date or week are you aiming to launch by, and are there hard business deadlines?',
    impact: 'Without an exact deadline, sprint capacity, scope prioritization, and delivery commitments cannot be finalized.',
  },
  {
    pattern: /\bprofessional\b/i,
    reason: '"Professional" is open to interpretation across industries and audiences.',
    clarificationNeeded: 'Tone of voice, industry benchmarks, and required trust elements.',
    question: 'What specific elements or industry standards should be included to convey a professional feel?',
    impact: 'May require extra copywriting or layout iterations if expectations differ.',
  },
  {
    pattern: /\bscalable\b|\bsecure\b/i,
    reason: 'Non-functional expectations like scalability or security need concrete traffic, compliance, or authentication targets.',
    clarificationNeeded: 'Expected concurrent users, data sensitivity, and compliance needs.',
    question: 'What expected user volume, data privacy standards, or security requirements should the system support?',
    impact: 'Significantly affects hosting architecture, database design, and testing scope.',
  },
  {
    pattern: /\ball necessary features\b|\betc\.?\b|\band more\b/i,
    reason: 'Open-ended phrasing leaves feature boundaries undefined and invites scope expansion.',
    clarificationNeeded: 'An explicit, finite list of required features for the first release.',
    question: 'Can we list the exact features required for launch so nothing essential is assumed or missed?',
    impact: 'High risk of unbudgeted scope creep during implementation.',
  },
];

function buildConfirmedItem(
  originalRequest: string,
  idx: number,
  title: string,
  description: string,
  category: ConfirmedRequirement['category'],
  phrase: string,
  evidenceExplanation: string
): ConfirmedRequirement {
  const verified = verifyEvidencePhrase(originalRequest, phrase);
  return {
    id: uid('req', idx),
    title,
    description,
    category,
    originalPhrase: verified.matchedPhrase || phrase,
    sourceStart: verified.sourceStart,
    sourceEnd: verified.sourceEnd,
    confidence: 'explicit',
    evidenceExplanation,
    verified: verified.verified,
    userEdited: false,
  };
}

function buildUnclearItem(
  originalRequest: string,
  idx: number,
  phrase: string,
  rule: VagueRule
): UnclearRequirement {
  const verified = verifyEvidencePhrase(originalRequest, phrase);
  const resolvedPhrase = verified.matchedPhrase || phrase;
  return {
    id: uid('unc', idx),
    decisionKey: computeDecisionKey(`${resolvedPhrase} ${rule.question}`),
    phrase: resolvedPhrase,
    sourceStart: verified.sourceStart,
    sourceEnd: verified.sourceEnd,
    verified: verified.verified,
    reason: rule.reason,
    clarificationNeeded: rule.clarificationNeeded,
    suggestedQuestion: rule.question,
    potentialImpact: rule.impact,
    resolutionStatus: 'pending',
    userEdited: false,
  };
}

export function runMockAnalysis(params: {
  name?: string;
  category?: string;
  contextNotes?: string;
  originalRequest: string;
}): Omit<ProjectRecord, 'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions'> {
  const text = params.originalRequest.trim();
  const lower = text.toLowerCase();

  const words = text.split(/\s+/).filter(Boolean);
  const insufficientInformation = words.length < 5;

  const confirmed: ConfirmedRequirement[] = [];
  const unclear: UnclearRequirement[] = [];
  const missing: MissingDecision[] = [];

  // Extract explicit phrases found directly in the text
  const featureDetectors: Array<{
    regex: RegExp;
    title: string;
    description: string;
    category: ConfirmedRequirement['category'];
    explanation: string;
  }> = [
    {
      regex: /\bwebsite for my bakery\b|\bmy bakery\b/i,
      title: 'Website for a bakery',
      description: 'Purpose and client type are stated; bakery name and branding are not yet specified.',
      category: 'Platform requirements',
      explanation: 'Directly states the project type and business context.',
    },
    {
      regex: /\bshow our products\b|\bdisplay products\b/i,
      title: 'Display products',
      description: 'Stated requirement to showcase products; number of products, categories, and pricing visibility are not given.',
      category: 'Features',
      explanation: 'Explicitly requested customer-facing capability.',
    },
    {
      regex: /\ballow customers to contact us\b|\bcontact us\b/i,
      title: 'Contact functionality',
      description: 'Stated contact requirement; method (form, phone, email, WhatsApp, map) is not specified.',
      category: 'Features',
      explanation: 'Explicitly requested customer contact capability.',
    },
    {
      regex: /\bhomepage\b|\bhome page\b/i,
      title: 'Homepage',
      description: 'Dedicated homepage explicitly requested as part of the site structure.',
      category: 'Pages',
      explanation: 'Directly named in the client request.',
    },
    {
      regex: /\bmenu page\b/i,
      title: 'Menu Page',
      description: 'Menu page to present food/drink items to visitors.',
      category: 'Pages',
      explanation: 'Explicitly listed among requested website pages.',
    },
    {
      regex: /\bsee the menu\b|\bview(?:ing)? (?:the )?menu\b/i,
      title: 'Menu Viewing',
      description: 'Customers must be able to view the restaurant menu.',
      category: 'Features',
      explanation: 'Explicitly requested customer capability.',
    },
    {
      regex: /\bcontact page\b/i,
      title: 'Contact Page',
      description: 'Contact page explicitly requested for visitor inquiries.',
      category: 'Pages',
      explanation: 'Explicitly named in the page list.',
    },
    {
      regex: /\bonline booking functionality\b|\bonline booking\b|\bbooking\b/i,
      title: 'Online Booking Functionality',
      description: 'Ability for visitors to book reservations online.',
      category: 'Functional requirements',
      explanation: 'Explicitly requested functional capability.',
    },
    {
      regex: /\bmobile[- ]friendly design\b|\bmobile[- ]friendly\b|\bresponsive\b/i,
      title: 'Mobile-Friendly Design',
      description: 'Layout adapted for mobile devices and smaller screens.',
      category: 'Design requirements',
      explanation: 'Explicitly specified design requirement.',
    },
    {
      regex: /\bprovide some images\b|\bprovide images\b|\bclient provides\b/i,
      title: 'Client Provides Some Images',
      description: 'Client noted they will supply some image assets (exact count and remaining media sourcing remain open).',
      category: 'Client responsibilities',
      explanation: 'Explicitly stated client contribution in the request.',
    },
    {
      regex: /\bfashion e-?commerce\b|\bclothing (?:store|website|brand|shop)\b|\bapparel\b/i,
      title: 'Fashion E-Commerce Storefront',
      description: 'Online fashion and apparel retail storefront stated in the client request.',
      category: 'Platform requirements',
      explanation: 'Directly states the fashion retail domain and platform type.',
    },
    {
      regex: /\be-commerce website\b|\becommerce website\b|\bonline store\b/i,
      title: 'E-Commerce Website',
      description: 'Online retail website tailored to the client’s business.',
      category: 'Platform requirements',
      explanation: 'Explicitly states the core product type.',
    },
    {
      regex: /\bbrowse products\b|\bproduct listing\b|\bproduct catalog(?:ue)?\b|\bcollections?\b|\bcategories\b/i,
      title: 'Product Browsing & Categories',
      description: 'Customers can browse available products and collections on the storefront.',
      category: 'Features',
      explanation: 'Explicit customer browsing capability requested.',
    },
    {
      regex: /\bsizes?\s*(?:and|&|\/)\s*colors?\b|\bproduct variants?\b|\bsize guide\b/i,
      title: 'Size & Color Product Variants',
      description: 'Support for apparel product variants (sizes/colors); exact attribute matrix to be confirmed.',
      category: 'Functional requirements',
      explanation: 'Explicitly mentions product size or color variations.',
    },
    {
      regex: /\bshopping cart\b|\bcart\b|\badd to bag\b/i,
      title: 'Shopping Cart',
      description: 'Customers can add and manage items in a shopping cart before checkout.',
      category: 'Functional requirements',
      explanation: 'Explicitly requested shopping cart capability.',
    },
    {
      regex: /\bwishlist\b|\bsave favorites?\b/i,
      title: 'Customer Wishlist',
      description: 'Ability for shoppers to save items to a wishlist.',
      category: 'Features',
      explanation: 'Explicitly named storefront feature.',
    },
    {
      regex: /\bpurchase online\b|\bonline purchasing\b|\bbuy online\b|\bcheckout\b/i,
      title: 'Online Checkout & Purchasing',
      description: 'Customers can complete purchases online; payment gateway selection still to be confirmed.',
      category: 'Functional requirements',
      explanation: 'Explicitly describes transactional purchasing flow.',
    },
    {
      regex: /\badmin panel\b|\badmin dashboard\b/i,
      title: 'Admin Panel',
      description: 'Administrative interface requested without specific role or feature breakdown yet.',
      category: 'Features',
      explanation: 'Explicitly requested administrative module.',
    },
    {
      regex: /\bfood delivery application\b|\bdelivery app\b|\bmobile application\b/i,
      title: 'Food Delivery Application',
      description: 'Dedicated application for restaurant food delivery.',
      category: 'Platform requirements',
      explanation: 'Explicitly defines the application type.',
    },
    {
      regex: /\bplace orders\b|\bplace an order\b|\border placement\b/i,
      title: 'Order Placement',
      description: 'Customers can submit food orders through the application.',
      category: 'Functional requirements',
      explanation: 'Explicitly stated customer ordering workflow.',
    },
    {
      regex: /\bdashboard\b/i,
      title: 'Dashboard Interface',
      description: 'Dashboard view requested in the project description.',
      category: 'Features',
      explanation: 'Explicitly mentioned in the request.',
    },
    {
      regex: /\bsearch\b/i,
      title: 'Search Functionality',
      description: 'Search capability explicitly requested.',
      category: 'Features',
      explanation: 'Directly referenced in the input text.',
    },
    {
      regex: /\blogin\b|\bsign in\b|\bauthentication\b|\buser accounts?\b/i,
      title: 'User Authentication',
      description: 'Account login or authentication referenced in the request.',
      category: 'Functional requirements',
      explanation: 'Directly referenced in the input text.',
    },
  ];

  let reqIdx = 1;
  for (const det of featureDetectors) {
    const match = det.regex.exec(text);
    if (match) {
      if (det.title === 'Dashboard Interface' && confirmed.some((c) => /admin/i.test(c.title))) {
        continue;
      }
      if (det.title === 'Contact Page' && confirmed.some((c) => /contact functionality/i.test(c.title))) {
        continue;
      }
      confirmed.push(
        buildConfirmedItem(
          text,
          reqIdx++,
          det.title,
          det.description,
          det.category,
          match[0],
          det.explanation
        )
      );
    }
  }

  // Extract explicit dates or budgets if present in custom inputs
  const budgetMatch = text.match(/(\$|€|£|USD|EUR)\s?[\d,]+(?:\s?(?:k|K))?/);
  if (budgetMatch) {
    confirmed.push(
      buildConfirmedItem(
        text,
        reqIdx++,
        'Stated Budget Limit',
        `Client referenced a budget figure of ${budgetMatch[0]}.`,
        'Budget',
        budgetMatch[0],
        'Explicit monetary figure stated in the request.'
      )
    );
  }

  const dateMatch = text.match(
    /\b(?:by|before|on|deadline[:\s]+)\s*(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d+\s*(?:weeks?|days?|months?))\b/i
  );
  if (dateMatch) {
    confirmed.push(
      buildConfirmedItem(
        text,
        reqIdx++,
        'Stated Target Timeline',
        `Client mentioned a timeframe: "${dateMatch[0]}".`,
        'Deadlines',
        dateMatch[0],
        'Explicit timeframe phrase present in the request.'
      )
    );
  }

  // Fallback clause extraction for custom prompts that don't match presets
  if (confirmed.length === 0 && !insufficientInformation) {
    const clauses = text
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 6);
    clauses.slice(0, 4).forEach((clause) => {
      confirmed.push(
        buildConfirmedItem(
          text,
          reqIdx++,
          clause.length > 48 ? `${clause.slice(0, 45)}...` : clause,
          `Explicit statement extracted directly from client wording: "${clause}".`,
          'Functional requirements',
          clause,
          'Directly stated in the client request without extrapolating unstated details.'
        )
      );
    });
  }

  // Detect vague / unclear phrases
  let uncIdx = 1;
  for (const rule of VAGUE_RULES) {
    const m = rule.pattern.exec(text);
    if (m) {
      // Avoid matching "clean" twice if "clean design" matched
      if (
        rule.pattern.source.includes('clean design') &&
        unclear.some((u) => /clean/i.test(u.phrase))
      ) {
        continue;
      }
      unclear.push(buildUnclearItem(text, uncIdx++, m[0], rule));
    }
  }

  // Missing Decisions tailored to domain + missing constraints
  let misIdx = 1;
  const addMissing = (
    field: string,
    reason: string,
    suggestedQuestion: string,
    priority: MissingDecision['priority'],
    potentialImpact: string
  ) => {
    const id = uid('mis', misIdx++);
    missing.push({
      id,
      decisionKey: computeDecisionKey(`${field} ${suggestedQuestion}`),
      field,
      reason,
      suggestedQuestion,
      priority,
      potentialImpact,
      resolutionStatus: 'pending',
      relatedDecisionIds: [id],
      userEdited: false,
    });
  };

  if (!dateMatch) {
    addMissing(
      'Exact deadline',
      'No concrete launch date or milestone schedule is stated in the request.',
      'What exact target launch date or milestone schedule are you working toward?',
      'critical',
      'Delivery schedule and sprint capacity cannot be committed reliably.'
    );
  }

  if (!budgetMatch) {
    addMissing(
      'Budget',
      'No budget range or financial ceiling is provided.',
      'Do you have an allocated budget range for this initial release?',
      'important',
      'Technical architecture and scope prioritization depend on available budget.'
    );
  }

  if (/\bbooking\b/i.test(lower)) {
    addMissing(
      'Booking confirmation process',
      'The request specifies online booking, but does not define confirmation rules, table capacity, or notifications.',
      'How should bookings be confirmed (instant auto-confirm or manual staff approval), and what notifications are needed?',
      'critical',
      'Core booking workflow and database schema remain undefined.'
    );
  }

  if (/\be-commerce\b|\bpurchase online\b|\bfood delivery\b|\bplace orders\b/i.test(lower)) {
    addMissing(
      'Payment methods / gateway',
      'Online ordering or purchasing is requested without specifying payment providers or accepted methods.',
      'Which payment methods and gateway (e.g., Stripe, PayPal, Apple Pay, cash on delivery) must be supported?',
      'critical',
      'Checkout implementation, PCI compliance scope, and testing cannot be finalized.'
    );
  }

  if (/\be-commerce\b|\bclothing\b|\bpurchase online\b/i.test(lower)) {
    addMissing(
      'Shipping arrangements',
      'No shipping carriers, flat vs. live rates, or delivery zones are defined.',
      'What shipping regions, carrier integrations, and rate rules (flat rate, free threshold, or live carrier rates) are needed?',
      'important',
      'Checkout totals, tax logic, and fulfillment workflows remain incomplete.'
    );
    addMissing(
      'Return policy & product inventory details',
      'Product catalog size, variants (sizes/colors), stock tracking, and return handling are unspecified.',
      'Roughly how many products/variants will be listed, and do you need automated inventory tracking and return flows?',
      'important',
      'Catalog structure and admin workflows could expand significantly.'
    );
  }

  if (/\badmin panel\b|\badmin dashboard\b/i.test(lower)) {
    addMissing(
      'Admin permissions',
      '"Admin panel" is broad and does not define user roles, permissions, or required management actions.',
      'What specific actions should administrators perform (e.g., product CRUD, order fulfillment, refunds, analytics), and will there be multiple staff roles?',
      'critical',
      'Unbounded admin panel scope is a primary driver of unexpected development effort.'
    );
  }

  if (/\bfood delivery\b|\bdelivery application\b/i.test(lower)) {
    addMissing(
      'Delivery tracking & delivery area',
      'Food delivery does not specify whether real-time driver GPS tracking, order status stages, or delivery radius limits are required.',
      'Do customers need live delivery tracking or simple status updates, and what geographic delivery area or fee rules apply?',
      'critical',
      'Real-time tracking vs. status updates dramatically alters technical architecture and cost.'
    );
    addMissing(
      'Customer authentication & restaurant order management',
      'Guest checkout vs. customer accounts and how kitchen/restaurant staff receive incoming orders are undefined.',
      'Should customers create accounts or order as guests, and how will your restaurant staff view and accept incoming orders?',
      'critical',
      'Requires clarity on user flows and staff-side tooling before architecture design.'
    );
    addMissing(
      'Target mobile platforms',
      'Request asks for a mobile/food delivery application without specifying iOS, Android, or cross-platform.',
      'Does the app need to launch on iOS, Android, or both (or as a mobile web app)?',
      'critical',
      'Platform choice directly controls codebase, store submission timeline, and cost.'
    );
  }

  if (/\bwebsite\b/i.test(lower) && !/\bhomepage\b|\bmenu page\b|\bcontact page\b|\bpages?\b/i.test(lower)) {
    addMissing(
      'Number of pages',
      'Needed to estimate effort and plan navigation structure (e.g., Home, Products, About, Contact).',
      'How many pages do you expect (for example Home, Products, About, Contact)?',
      'critical',
      'Navigation architecture and page build effort remain undefined.'
    );
  }

  if (/\bwebsite\b/i.test(lower) && !/\bhosting\b|\bdomain\b/i.test(lower)) {
    addMissing(
      'Hosting, domain, maintenance',
      'Unclear who sets up and maintains the live site, domain, and hosting.',
      'Do you already have a domain and hosting, and who will maintain the site afterwards?',
      'optional',
      'Launch deployment and ongoing maintenance responsibilities remain unclear.'
    );
  }

  if (!/\brevision|\bdefinition of done|\bacceptance/i.test(lower)) {
    addMissing(
      'Definition of done',
      'No conditions or checklist for accepting the project as complete.',
      'How will we agree the website is finished (for example, a checklist you approve)?',
      'optional',
      'Without clear acceptance criteria, project completion milestones can become disputed.'
    );
  }

  if (!/\bprovide some images\b|\bcontent\b|\bcopywriting\b/i.test(lower)) {
    addMissing(
      /\bproducts?\b/i.test(lower) ? 'Product images and descriptions' : 'Content & media ownership',
      'Unknown who provides photos, text descriptions, and prices, and in what format.',
      /\bproducts?\b/i.test(lower)
        ? 'Who will provide product photos, descriptions and prices, and roughly how many products are there?'
        : 'Will you provide all text copy, logos, and brand images before development begins?',
      'critical',
      'Missing client content frequently delays project delivery.'
    );
  }

  if (/\ballow customers to contact us\b|\bcontact us\b/i.test(lower) && !/\bform\b|\bemail\b|\bwhatsapp\b|\bphone\b/i.test(lower)) {
    addMissing(
      'Contact method(s)',
      'Contact functionality is requested, but the exact channel (form, phone, email, WhatsApp, map) is unspecified.',
      'What should "contact us" include: a form, phone number, email, WhatsApp, or a map?',
      'important',
      'Integration requirements and spam protection depend on the chosen contact method.'
    );
  }

  // Constraints
  const constraints: ExtractedConstraint[] = [
    {
      id: uid('con', 1),
      label: 'Budget Limits',
      value: budgetMatch ? budgetMatch[0] : 'To be confirmed.',
      originalPhrase: budgetMatch ? budgetMatch[0] : '',
      verified: Boolean(budgetMatch),
    },
    {
      id: uid('con', 2),
      label: 'Deadline',
      value: dateMatch ? dateMatch[0] : 'To be confirmed.',
      originalPhrase: dateMatch ? dateMatch[0] : '',
      verified: Boolean(dateMatch),
    },
    {
      id: uid('con', 3),
      label: 'Platform',
      value: /\bfood delivery application\b|\bmobile application\b/i.test(lower)
        ? 'Mobile Application (iOS/Android to be confirmed.)'
        : /\bwebsite\b/i.test(lower)
          ? 'Web'
          : 'To be confirmed.',
      originalPhrase:
        text.match(/\b(?:food delivery application|mobile application|e-commerce website|website)\b/i)?.[0] || '',
      verified: /\b(?:application|website)\b/i.test(lower),
    },
    {
      id: uid('con', 4),
      label: 'Technologies',
      value: 'To be confirmed.',
      originalPhrase: '',
      verified: false,
    },
    {
      id: uid('con', 5),
      label: 'Client Responsibilities',
      value: /\bprovide some images\b/i.test(lower)
        ? 'Client will provide some images (full content ownership to be confirmed).'
        : 'To be confirmed.',
      originalPhrase: text.match(/\bi will provide some images\b/i)?.[0] || '',
      verified: /\bprovide some images\b/i.test(lower),
    },
    {
      id: uid('con', 6),
      label: 'Acceptance Criteria',
      value: 'To be confirmed.',
      originalPhrase: '',
      verified: false,
    },
  ];

  // Scope Creep Radar risks
  const risks: ScopeRisk[] = [];
  let rskIdx = 1;
  if (unclear.some((u) => /asap|soon|quickly/i.test(u.phrase)) || !dateMatch) {
    risks.push({
      id: uid('rsk', rskIdx++),
      title: 'Undefined Urgency Without Hard Deadline',
      description: 'Client expects rapid delivery without specifying a target launch date or milestone boundaries.',
      relatedRequirementIds: confirmed.slice(0, 2).map((c) => c.id),
      evidencePhrases: unclear
        .filter((u) => /asap|soon|quickly/i.test(u.phrase))
        .map((u) => u.phrase),
      severity: 'high',
      potentialConsequence: 'Team and client may hold conflicting expectations of what "as soon as possible" means, risking rushed QA or late-stage scope cuts.',
      recommendedAction: 'Agree on a concrete target date and phased MVP deliverables before committing to a timeline.',
      suggestedQuestion: 'What exact target date do you need the first version live, and which features are mandatory for day one?',
    });
  }

  if (confirmed.some((c) => /admin|booking|purchasing|order placement/i.test(c.title))) {
    risks.push({
      id: uid('rsk', rskIdx++),
      title: 'Broad Functional Modules Without Workflow Depth',
      description: 'High-level modules (such as online ordering, booking, or admin tools) often hide secondary workflows like cancellations, refunds, or role management.',
      relatedRequirementIds: confirmed
        .filter((c) => /admin|booking|purchasing|order placement/i.test(c.title))
        .map((c) => c.id),
      evidencePhrases: confirmed
        .filter((c) => /admin|booking|purchasing|order placement/i.test(c.title))
        .map((c) => c.originalPhrase),
      severity: 'high',
      potentialConsequence: 'Scope may expand substantially once edge cases (refunds, notifications, permissions) surface mid-build.',
      recommendedAction: 'Document explicit sub-features and exclusions for each core functional module prior to sign-off.',
      suggestedQuestion: 'Beyond basic happy-path usage, what management, notification, or cancellation workflows are needed?',
    });
  }

  if (confirmed.some((c) => /display products/i.test(c.title))) {
    risks.push({
      id: uid('rsk', rskIdx++),
      title: 'Catalogue Expansion Into E-Commerce',
      description: 'Catalogue request ("show our products") can expand into an online shop with cart, checkout, and payments.',
      relatedRequirementIds: confirmed.filter((c) => /display products/i.test(c.title)).map((c) => c.id),
      evidencePhrases: ['show our products'],
      severity: 'high',
      potentialConsequence: 'Building full cart and payment processing multiplies development scope compared to a view-only showcase.',
      recommendedAction: 'Confirm whether products are view-only or require online ordering and payment.',
      suggestedQuestion: 'Should customers be able to order or pay online, or only view products and contact you?',
    });
  }

  if (confirmed.some((c) => /contact functionality/i.test(c.title))) {
    risks.push({
      id: uid('rsk', rskIdx++),
      title: 'Open-Ended Contact Channel Expectations',
      description: '"Contact us" can grow into custom booking flows, order inquiries, live chat widgets, or newsletter integrations.',
      relatedRequirementIds: confirmed.filter((c) => /contact functionality/i.test(c.title)).map((c) => c.id),
      evidencePhrases: ['allow customers to contact us'],
      severity: 'medium',
      potentialConsequence: 'Live chat or custom inquiry routing adds third-party integrations and maintenance.',
      recommendedAction: 'List the exact contact methods included in v1 (e.g., email form, phone, map).',
      suggestedQuestion: 'What should "contact us" include: a form, phone number, email, WhatsApp, or a map?',
    });
  }

  if (unclear.some((u) => /modern|simple|attractive|clean/i.test(u.phrase))) {
    risks.push({
      id: uid('rsk', rskIdx++),
      title: 'Subjective Design Terminology & Unbounded Revisions',
      description: 'Aesthetic adjectives without style references or revision limits leave visual completion criteria open-ended.',
      relatedRequirementIds: [],
      evidencePhrases: unclear
        .filter((u) => /modern|simple|attractive|clean/i.test(u.phrase))
        .map((u) => u.phrase),
      severity: 'medium',
      potentialConsequence: 'Design sign-off could require repeated layout iterations if visual expectations are not calibrated early.',
      recommendedAction: 'Collect 2–3 visual references and specify a fixed number of revision rounds.',
      suggestedQuestion: 'Can you share two or three websites whose look you like, plus any logo or brand colours?',
    });
  }

  if (confirmed.some((c) => /mobile-friendly/i.test(c.title))) {
    risks.push({
      id: uid('rsk', rskIdx++),
      title: 'Responsive Website vs. Native App Ambiguity',
      description: '"Mobile-friendly" may be misread as a downloadable native mobile app or dedicated phone ordering UX.',
      relatedRequirementIds: confirmed.filter((c) => /mobile-friendly/i.test(c.title)).map((c) => c.id),
      evidencePhrases: ['mobile-friendly'],
      severity: 'low',
      potentialConsequence: 'Requires explicit agreement that mobile support means responsive web layout across defined breakpoints.',
      recommendedAction: 'Confirm responsive website only and agree on target phones/browsers.',
      suggestedQuestion: 'Should mobile-friendly mean a responsive website in mobile browsers, and which devices matter most?',
    });
  }

  if (missing.some((m) => /content|hosting|domain|images/i.test(m.field))) {
    risks.push({
      id: uid('rsk', rskIdx++),
      title: 'Unspecified Client Content & Infrastructure Dependencies',
      description: 'Responsibility for copywriting, photography, domain setup, and hosting is not fully established.',
      relatedRequirementIds: [],
      evidencePhrases: text.match(/\bi will provide some images\b/i) ? ['I will provide some images'] : [],
      severity: 'medium',
      potentialConsequence: 'Launch could stall waiting on client assets or domain credentials if ownership is not agreed upfront.',
      recommendedAction: 'Specify asset delivery deadlines and separate hosting/domain responsibilities in the brief.',
      suggestedQuestion: 'When will final text and images be ready, and do you already have a domain and hosting account?',
    });
  }

  // Impact Analyzer
  const impacts: ImpactItem[] = [];
  let impIdx = 1;
  missing.slice(0, 5).forEach((m) => {
    let category: ImpactItem['category'] = 'Development effort';
    if (/deadline|timeline/i.test(m.field)) category = 'Delivery schedule';
    else if (/budget/i.test(m.field)) category = 'Project cost';
    else if (/payment|platform|tracking|auth/i.test(m.field)) category = 'Technical architecture';
    else if (/revision|acceptance/i.test(m.field)) category = 'Client expectations';
    else if (/hosting|domain|maintenance/i.test(m.field)) category = 'Maintenance';

    impacts.push({
      id: uid('imp', impIdx++),
      issue: `Unresolved: ${m.field}`,
      explanation: m.potentialImpact,
      category,
      severity: m.priority === 'critical' ? 'high' : m.priority === 'important' ? 'medium' : 'low',
      recommendedAction: `Clarify via client question: "${m.suggestedQuestion}"`,
      isFactOrPotential: 'potential_impact',
    });
  });

  // Deduplicate missing decisions & link canonical client questions
  const deduped = deduplicateAndLinkQuestions({
    missingDecisions: missing,
    unclearRequirements: unclear,
  });
  const finalMissing = deduped.missingDecisions;
  const clientQuestions: ClientQuestion[] = deduped.clientQuestions;

  // Deliverables: Confirmed vs Pending Confirmation (linked to canonical decisions)
  const deliverables: DeliverableItem[] = [
    ...confirmed
      .filter((c) => !/budget|deadline|responsibilit/i.test(c.category))
      .map((c, i) => ({
        id: uid('del-c', i + 1),
        title: c.title,
        completed: false,
        confirmationStatus: 'confirmed' as const,
        userEdited: false,
      })),
    ...finalMissing.slice(0, 5).map((m, i) => ({
      id: uid('del-p', i + 1),
      decisionId: m.id,
      title: `${m.field} (confirmation needed)`,
      completed: false,
      confirmationStatus: 'pending_confirmation' as const,
      userEdited: false,
    })),
  ];

  // Readiness
  const readiness = calculateReadinessScore({
    confirmed,
    unclear,
    missing: finalMissing,
    constraints,
    deliverables,
    questions: clientQuestions,
  });

  const clientMessageDraft = buildClientMessageDraft(clientQuestions);

  const inferredTitle =
    params.name?.trim() ||
    confirmed[0]?.title.replace(/Website|Application/i, '').trim() + ' Project Brief' ||
    'New Project Brief';

  const assumptionsRequiringApproval = [
    ...unclear.map(
      (u) => `Clarify "${u.phrase}" before committing design or delivery expectations (${u.clarificationNeeded}).`
    ),
    ...finalMissing
      .filter((m) => m.priority === 'critical')
      .map((m) => `${m.field} is not yet specified and cannot be assumed without client confirmation.`),
  ];

  const finalClarificationChecklist = buildFinalClarificationChecklist(finalMissing, clientQuestions);

  const brief: ProjectBriefDocument = {
    projectTitle: params.name?.trim() || inferredTitle,
    projectOverview: insufficientInformation
      ? 'Available information in the client request is currently insufficient to form a complete overview. Additional details are required.'
      : `This brief captures the explicitly requested scope from the client request (${confirmed.length} confirmed requirement${confirmed.length === 1 ? '' : 's'}) while isolating ${unclear.length} ambiguous phrase${unclear.length === 1 ? '' : 's'} and ${finalMissing.length} pending decision${finalMissing.length === 1 ? '' : 's'} for clarification.`,
    problemStatement: insufficientInformation
      ? 'To be confirmed — client request lacks sufficient business context or problem definition.'
      : `Client seeks ${confirmed[0]?.title ? confirmed[0].title.toLowerCase() : 'a digital solution'} based on their stated request, requiring scope confirmation before technical commitment.`,
    projectObjective: confirmed.length > 0
      ? `Deliver ${confirmed.slice(0, 3).map((c) => c.title.toLowerCase()).join(', ')} based strictly on confirmed client requirements.`
      : 'To be confirmed.',
    targetAudience: 'To be confirmed.',
    confirmedScope: confirmed.map((c) => `${c.title} — "${c.originalPhrase}"`),
    functionalRequirements: confirmed
      .filter((c) => /functional|feature|page/i.test(c.category))
      .map((c) => `${c.title}: ${c.description}`),
    nonFunctionalRequirements: unclear
      .filter((u) => /scalable|secure|fast|user-friendly/i.test(u.phrase))
      .map((u) => `"${u.phrase}" (To be confirmed with measurable criteria)`),
    designRequirements: confirmed
      .filter((c) => /design/i.test(c.category))
      .map((c) => `${c.title}: ${c.description}`),
    technicalRequirements: confirmed
      .filter((c) => /technical|platform/i.test(c.category))
      .map((c) => `${c.title}: ${c.description}`),
    deliverables: deliverables
      .filter((d) => d.confirmationStatus === 'confirmed')
      .map((d) => d.title),
    contentResponsibilities: /\bprovide some images\b/i.test(lower)
      ? 'Client will provide some images; remaining copy and media ownership to be confirmed.'
      : 'To be confirmed.',
    clientResponsibilities: /\bprovide some images\b/i.test(lower)
      ? 'Provide some images; other asset/review responsibilities to be confirmed.'
      : 'To be confirmed.',
    developerResponsibilities: 'Design, build, and test confirmed deliverables once pending decisions are resolved.',
    projectConstraints: constraints.map((c) => `${c.label}: ${c.value}`),
    deadline: dateMatch ? dateMatch[0] : 'To be confirmed.',
    budget: budgetMatch ? budgetMatch[0] : 'To be confirmed.',
    exclusions: [
      'Unconfirmed features or items listed under Pending Decisions are excluded until formally agreed.',
    ],
    pendingDecisions: finalMissing.map((m) => `${m.field} (${m.priority})`),
    assumptionsRequiringApproval:
      assumptionsRequiringApproval.length > 0
        ? assumptionsRequiringApproval
        : ['No unverified assumptions flagged; confirm all acceptance criteria prior to build.'],
    risksAndDependencies: risks.map((r) => `${r.title} [${r.severity.toUpperCase()}]: ${r.potentialConsequence}`),
    definitionOfDone: [
      'All confirmed deliverables pass review against agreed acceptance criteria (to be confirmed).',
    ],
    finalClarificationChecklist,
    lastEditedAt: new Date().toISOString(),
    hasUserEdits: false,
  };

  return {
    name: params.name?.trim() || inferredTitle,
    category: params.category?.trim() || 'General Project',
    contextNotes: params.contextNotes?.trim() || '',
    originalRequest: params.originalRequest,
    status: readiness.overallScore >= 60 ? 'Ready for Review' : 'Clarification Needed',
    insufficientInformation,
    insufficientReason: insufficientInformation
      ? 'The supplied request is too brief to extract concrete scope, deliverables, or constraints.'
      : undefined,
    aiProviderUsed: 'Offline Demonstration AI (Mock Provider)',
    confirmedRequirements: confirmed,
    unverifiedItems: [],
    unclearRequirements: unclear,
    missingDecisions: finalMissing,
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

export function runMockComparison(
  originalRequest: string,
  updatedRequest: string
): ScopeComparisonResult {
  const origAnalysis = runMockAnalysis({ originalRequest });
  const updAnalysis = runMockAnalysis({ originalRequest: updatedRequest });

  const origTitles = new Set(origAnalysis.confirmedRequirements.map((r) => r.title.toLowerCase()));
  const updTitles = new Set(updAnalysis.confirmedRequirements.map((r) => r.title.toLowerCase()));

  const newlyAdded = updAnalysis.confirmedRequirements
    .filter((r) => !origTitles.has(r.title.toLowerCase()))
    .map((r) => `${r.title} ("${r.originalPhrase}")`);

  const removed = origAnalysis.confirmedRequirements
    .filter((r) => !updTitles.has(r.title.toLowerCase()))
    .map((r) => `${r.title} (previously "${r.originalPhrase}")`);

  const modified: string[] = [];
  const origPagesMatch = originalRequest.match(/(\d+)\s+pages?/i);
  const updPagesMatch = updatedRequest.match(/(\d+)\s+pages?/i);
  if (origPagesMatch && updPagesMatch && origPagesMatch[1] !== updPagesMatch[1]) {
    modified.push(
      `Page count changed from ${origPagesMatch[1]} pages to ${updPagesMatch[1]} pages.`
    );
  }
  if (originalRequest.trim() !== updatedRequest.trim() && newlyAdded.length === 0 && removed.length === 0 && modified.length === 0) {
    modified.push('Request wording was modified; review updated phrasing against baseline brief.');
  }

  const origUnclearSet = new Set(origAnalysis.unclearRequirements.map((u) => u.phrase.toLowerCase()));
  const newAmbiguities = updAnalysis.unclearRequirements
    .filter((u) => !origUnclearSet.has(u.phrase.toLowerCase()))
    .map((u) => `"${u.phrase}" — ${u.reason}`);

  const origMissingSet = new Set(origAnalysis.missingDecisions.map((m) => m.field.toLowerCase()));
  const newMissingDecisions = updAnalysis.missingDecisions
    .filter((m) => !origMissingSet.has(m.field.toLowerCase()))
    .map((m) => `${m.field}: ${m.reason}`);

  const origDeadline = origAnalysis.brief.deadline;
  const updDeadline = updAnalysis.brief.deadline;
  const changedDeadline =
    origDeadline !== updDeadline
      ? `Deadline wording changed from "${origDeadline}" to "${updDeadline}".`
      : 'No explicit deadline change detected.';

  const origBudget = origAnalysis.brief.budget;
  const updBudget = updAnalysis.brief.budget;
  const changedBudget =
    origBudget !== updBudget
      ? `Budget wording changed from "${origBudget}" to "${updBudget}".`
      : 'No explicit budget change detected.';

  const changedResponsibilities =
    origAnalysis.brief.clientResponsibilities !== updAnalysis.brief.clientResponsibilities
      ? `Client responsibilities updated: "${updAnalysis.brief.clientResponsibilities}".`
      : 'No explicit responsibility change detected.';

  const potentialImpacts: string[] = [];
  if (newlyAdded.length > 0 || modified.length > 0) {
    potentialImpacts.push(
      'Potential increase in development effort and QA testing scope.',
      'Delivery timeline and cost estimates may require formal review.'
    );
  }
  if (newAmbiguities.length > 0 || newMissingDecisions.length > 0) {
    potentialImpacts.push('New clarifications should be sent to the client before accepting expanded scope.');
  }
  if (potentialImpacts.length === 0) {
    potentialImpacts.push('No major scope expansion detected.');
  }

  const unchanged = originalRequest.trim() === updatedRequest.trim();

  return {
    id: `cmp-${Date.now().toString(36)}`,
    comparedAt: new Date().toISOString(),
    originalRequest,
    updatedRequest,
    newlyAdded,
    removed,
    modified,
    changedDeadline,
    changedBudget,
    changedResponsibilities,
    newAmbiguities,
    newMissingDecisions,
    potentialImpacts,
    summary: unchanged
      ? 'The updated request is identical to the original baseline.'
      : `${newlyAdded.length} added, ${removed.length} removed, ${modified.length} modified item(s).`,
    accepted: false,
  };
}
