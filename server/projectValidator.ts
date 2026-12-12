import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin';

const ALLOWED_STATUSES = new Set([
  'Draft',
  'Ready for Review',
  'Clarification Needed',
  'Approved',
]);

function clampString(val: unknown, max: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.length > max ? s.slice(0, max) : s;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function isValidDocId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export interface ValidatedProjectWriteResult {
  projectId: string;
  persisted: boolean;
  action: 'created' | 'updated';
  validated?: boolean;
  project?: Record<string, unknown>;
}

export class ProjectValidationError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'INVALID_PROJECT_PAYLOAD') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function validateAndPersistProject(
  authUid: string,
  rawInput: unknown
): Promise<ValidatedProjectWriteResult> {
  if (!adminDb) {
    throw new ProjectValidationError(
      'Server-side Firestore persistence is not initialized.',
      503,
      'FIRESTORE_NOT_INITIALIZED'
    );
  }
  if (!isValidDocId(authUid)) {
    throw new ProjectValidationError('Authenticated user ID is invalid.', 401, 'INVALID_UID');
  }
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    throw new ProjectValidationError('Project payload must be a JSON object.');
  }

  const p = rawInput as Record<string, unknown>;
  const rawId = typeof p.id === 'string' ? p.id.trim() : '';
  const projectId = rawId
    ? rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
    : `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  if (!isValidDocId(projectId)) {
    throw new ProjectValidationError('Invalid project identifier.');
  }

  if (p.userId !== undefined && p.userId !== authUid) {
    throw new ProjectValidationError(
      'Cannot save a project under a different user ID.',
      403,
      'FORBIDDEN_OWNER_MISMATCH'
    );
  }

  const originalRequest = clampString(p.originalRequest ?? p.clientRequest, 30_000).trim();
  if (!originalRequest) {
    throw new ProjectValidationError('originalRequest is required and cannot be empty.');
  }

  const name = clampString(
    typeof p.name === 'string' && p.name.trim()
      ? p.name.trim()
      : typeof p.title === 'string' && p.title.trim()
        ? p.title.trim()
        : 'Untitled Brief',
    200
  );
  const status =
    typeof p.status === 'string' && ALLOWED_STATUSES.has(p.status)
      ? p.status
      : 'Clarification Needed';

  const readinessObj =
    p.readiness && typeof p.readiness === 'object' && !Array.isArray(p.readiness)
      ? (p.readiness as Record<string, unknown>)
      : {};
  const rawScore = Number(readinessObj.overallScore ?? 0);
  const overallScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : 0;

  const briefObj =
    p.brief && typeof p.brief === 'object' && !Array.isArray(p.brief)
      ? (p.brief as Record<string, unknown>)
      : {};

  const toList = (val: unknown, limitCount: number): Record<string, unknown>[] => {
    if (!Array.isArray(val)) return [];
    return val
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
      .slice(0, limitCount)
      .map((item) => stripUndefined(item));
  };

  const sanitizedDoc = {
    id: projectId,
    userId: authUid,
    name,
    category: clampString(p.category || 'General Project', 100),
    contextNotes: clampString(p.contextNotes || '', 5000),
    originalRequest: clampString(p.originalRequest || originalRequest, 30_000),
    status,
    currentVersion: Math.max(1, Math.min(1000, Math.floor(Number(p.currentVersion || 1)))),
    aiProviderUsed: clampString(p.aiProviderUsed || 'OpenAI Responses API', 100),
    insufficientInformation: Boolean(p.insufficientInformation),
    insufficientReason: clampString(p.insufficientReason || '', 1000),
    confirmedRequirements: toList(p.confirmedRequirements, 200),
    unverifiedItems: toList(p.unverifiedItems, 200),
    unclearRequirements: toList(p.unclearRequirements, 200),
    missingDecisions: toList(p.missingDecisions, 200),
    constraints: toList(p.constraints, 100),
    risks: toList(p.risks, 100),
    impacts: toList(p.impacts, 100),
    readiness: stripUndefined({
      ...readinessObj,
      overallScore,
      bandLabel: clampString(readinessObj.bandLabel || 'Needs clarification', 50),
    }),
    clientQuestions: toList(p.clientQuestions, 200),
    clientMessageDraft: clampString(p.clientMessageDraft || '', 25_000),
    deliverables: toList(p.deliverables, 200),
    brief: stripUndefined({
      ...briefObj,
      projectTitle: clampString(briefObj.projectTitle || name, 200),
    }),
    versions: toList(p.versions, 100),
    lastComparison:
      p.lastComparison && typeof p.lastComparison === 'object' && !Array.isArray(p.lastComparison)
        ? stripUndefined(p.lastComparison)
        : null,
  };

  const docRef = adminDb.collection('projects').doc(projectId);
  try {
    const existing = await docRef.get();
    if (existing.exists) {
      const existingData = existing.data();
      if (existingData?.userId !== authUid) {
        throw new ProjectValidationError(
          'You do not have permission to update this project.',
          403,
          'FORBIDDEN_OWNER_MISMATCH'
        );
      }
      const { id: _id, userId: _uid, ...mutableFields } = sanitizedDoc;
      await docRef.update({
        ...mutableFields,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { projectId, persisted: true, action: 'updated' };
    }

    await docRef.set({
      ...sanitizedDoc,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { projectId, persisted: true, action: 'created' };
  } catch (err: unknown) {
    if (err instanceof ProjectValidationError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (/PERMISSION_DENIED|insufficient permissions|7 PERMISSION_DENIED/i.test(msg)) {
      return {
        projectId,
        persisted: false,
        action: 'created',
        validated: true,
        project: sanitizedDoc,
      };
    }
    throw new ProjectValidationError(
      'Unable to persist validated project to Firestore.',
      500,
      'FIRESTORE_WRITE_FAILED'
    );
  }
}
