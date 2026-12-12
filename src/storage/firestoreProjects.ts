import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { ProjectRecord, ProjectStatus } from '../types/briefready';

const ALLOWED_STATUSES = new Set<ProjectStatus>([
  'Draft',
  'Ready for Review',
  'Clarification Needed',
  'Approved',
]);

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

function clampString(val: unknown, max: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.length > max ? s.slice(0, max) : s;
}

function formatTs(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function sanitizeProjectPayload(uid: string, project: ProjectRecord) {
  const safeId = project.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `proj-${Date.now().toString(36)}`;
  const safeName = clampString(project.name.trim() || 'Untitled Brief', 200);
  const safeStatus: ProjectStatus = ALLOWED_STATUSES.has(project.status)
    ? project.status
    : 'Clarification Needed';

  const overallScore = Math.max(
    0,
    Math.min(100, Math.round(Number(project.readiness?.overallScore ?? 0)))
  );

  const sanitizedBrief = stripUndefined({
    ...project.brief,
    projectTitle: clampString(project.brief?.projectTitle || safeName, 200),
  });

  return {
    id: safeId,
    userId: uid,
    name: safeName,
    category: clampString(project.category || 'General Project', 100),
    contextNotes: clampString(project.contextNotes || '', 5000),
    originalRequest: clampString(project.originalRequest || 'No request text.', 30000),
    status: safeStatus,
    currentVersion: Math.max(1, Math.min(1000, Math.floor(Number(project.currentVersion || 1)))),
    aiProviderUsed: clampString(project.aiProviderUsed || 'BriefReady', 100),
    insufficientInformation: Boolean(project.insufficientInformation),
    insufficientReason: clampString(project.insufficientReason || '', 1000),
    confirmedRequirements: stripUndefined((project.confirmedRequirements || []).slice(0, 200)),
    unverifiedItems: stripUndefined((project.unverifiedItems || []).slice(0, 200)),
    unclearRequirements: stripUndefined((project.unclearRequirements || []).slice(0, 200)),
    missingDecisions: stripUndefined((project.missingDecisions || []).slice(0, 200)),
    constraints: stripUndefined((project.constraints || []).slice(0, 100)),
    risks: stripUndefined((project.risks || []).slice(0, 100)),
    impacts: stripUndefined((project.impacts || []).slice(0, 100)),
    readiness: stripUndefined({
      ...project.readiness,
      overallScore,
      bandLabel: clampString(project.readiness?.bandLabel || 'Needs clarification', 50),
    }),
    clientQuestions: stripUndefined((project.clientQuestions || []).slice(0, 200)),
    clientMessageDraft: clampString(project.clientMessageDraft || '', 25000),
    deliverables: stripUndefined((project.deliverables || []).slice(0, 200)),
    brief: sanitizedBrief,
    versions: stripUndefined((project.versions || []).slice(0, 100)),
    lastComparison: project.lastComparison ? stripUndefined(project.lastComparison) : null,
  };
}

function hydrateProjectRecord(raw: Record<string, any>): ProjectRecord {
  return {
    ...(raw as ProjectRecord),
    id: String(raw.id),
    userId: String(raw.userId || ''),
    createdAt: formatTs(raw.createdAt),
    updatedAt: formatTs(raw.updatedAt),
    ephemeral: false,
    confirmedRequirements: Array.isArray(raw.confirmedRequirements) ? raw.confirmedRequirements : [],
    unverifiedItems: Array.isArray(raw.unverifiedItems) ? raw.unverifiedItems : [],
    unclearRequirements: Array.isArray(raw.unclearRequirements) ? raw.unclearRequirements : [],
    missingDecisions: Array.isArray(raw.missingDecisions) ? raw.missingDecisions : [],
    constraints: Array.isArray(raw.constraints) ? raw.constraints : [],
    risks: Array.isArray(raw.risks) ? raw.risks : [],
    impacts: Array.isArray(raw.impacts) ? raw.impacts : [],
    clientQuestions: Array.isArray(raw.clientQuestions) ? raw.clientQuestions : [],
    deliverables: Array.isArray(raw.deliverables) ? raw.deliverables : [],
    versions: Array.isArray(raw.versions) ? raw.versions : [],
    lastComparison: raw.lastComparison ?? undefined,
    brief: {
      ...(raw.brief || {}),
      projectTitle: String(raw.brief?.projectTitle || raw.name || 'Project Brief'),
      projectOverview: String(raw.brief?.projectOverview || ''),
      problemStatement: String(raw.brief?.problemStatement || raw.brief?.projectOverview || 'To be confirmed.'),
      projectObjective: String(raw.brief?.projectObjective || 'To be confirmed.'),
      targetAudience: String(raw.brief?.targetAudience || 'To be confirmed.'),
      confirmedScope: Array.isArray(raw.brief?.confirmedScope) ? raw.brief.confirmedScope : [],
      functionalRequirements: Array.isArray(raw.brief?.functionalRequirements) ? raw.brief.functionalRequirements : [],
      nonFunctionalRequirements: Array.isArray(raw.brief?.nonFunctionalRequirements) ? raw.brief.nonFunctionalRequirements : [],
      designRequirements: Array.isArray(raw.brief?.designRequirements) ? raw.brief.designRequirements : [],
      technicalRequirements: Array.isArray(raw.brief?.technicalRequirements) ? raw.brief.technicalRequirements : [],
      deliverables: Array.isArray(raw.brief?.deliverables) ? raw.brief.deliverables : [],
      contentResponsibilities: String(raw.brief?.contentResponsibilities || 'To be confirmed.'),
      clientResponsibilities: String(raw.brief?.clientResponsibilities || 'To be confirmed.'),
      developerResponsibilities: String(raw.brief?.developerResponsibilities || 'To be confirmed.'),
      projectConstraints: Array.isArray(raw.brief?.projectConstraints) ? raw.brief.projectConstraints : [],
      deadline: String(raw.brief?.deadline || 'To be confirmed.'),
      budget: String(raw.brief?.budget || 'To be confirmed.'),
      exclusions: Array.isArray(raw.brief?.exclusions) ? raw.brief.exclusions : [],
      pendingDecisions: Array.isArray(raw.brief?.pendingDecisions) ? raw.brief.pendingDecisions : [],
      assumptionsRequiringApproval: Array.isArray(raw.brief?.assumptionsRequiringApproval)
        ? raw.brief.assumptionsRequiringApproval
        : [],
      risksAndDependencies: Array.isArray(raw.brief?.risksAndDependencies) ? raw.brief.risksAndDependencies : [],
      definitionOfDone: Array.isArray(raw.brief?.definitionOfDone) ? raw.brief.definitionOfDone : [],
      finalClarificationChecklist: Array.isArray(raw.brief?.finalClarificationChecklist)
        ? raw.brief.finalClarificationChecklist
        : [],
      lastEditedAt: String(raw.brief?.lastEditedAt || formatTs(raw.updatedAt)),
      hasUserEdits: Boolean(raw.brief?.hasUserEdits),
    },
    readiness: {
      overallScore: Number(raw.readiness?.overallScore ?? 0),
      scopeClarity: Number(raw.readiness?.scopeClarity ?? 0),
      deliverableClarity: Number(raw.readiness?.deliverableClarity ?? 0),
      deadlineClarity: Number(raw.readiness?.deadlineClarity ?? 0),
      responsibilityClarity: Number(raw.readiness?.responsibilityClarity ?? 0),
      technicalClarity: Number(raw.readiness?.technicalClarity ?? 0),
      acceptanceCriteriaClarity: Number(raw.readiness?.acceptanceCriteriaClarity ?? 0),
      explanation: raw.readiness?.explanation || '',
      unresolvedBlockers: Array.isArray(raw.readiness?.unresolvedBlockers)
        ? raw.readiness.unresolvedBlockers
        : [],
      recommendations: Array.isArray(raw.readiness?.recommendations)
        ? raw.readiness.recommendations
        : [],
      informationAreas: Array.isArray(raw.readiness?.informationAreas)
        ? raw.readiness.informationAreas
        : [],
      bandLabel: raw.readiness?.bandLabel || 'Needs clarification',
    },
  };
}

export function subscribeUserProjects(
  uid: string,
  onProjects: (projects: ProjectRecord[]) => void
): () => void {
  const path = 'projects';
  const q = query(collection(db, path), where('userId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => hydrateProjectRecord(d.data()))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      onProjects(items);
    },
    (error) => {
      if (!auth.currentUser) {
        onProjects([]);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createUserProject(uid: string, project: ProjectRecord): Promise<void> {
  const payload = sanitizeProjectPayload(uid, project);
  const path = `projects/${payload.id}`;
  try {
    await setDoc(doc(db, 'projects', payload.id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProject(uid: string, project: ProjectRecord): Promise<void> {
  const payload = sanitizeProjectPayload(uid, project);
  const path = `projects/${payload.id}`;
  const { id: _id, userId: _uid, ...mutableFields } = payload;
  try {
    await updateDoc(doc(db, 'projects', payload.id), {
      ...mutableFields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'not-found' || /no document to update|not[- ]found/i.test(msg)) {
      try {
        await setDoc(doc(db, 'projects', payload.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllUserProjects(uid: string): Promise<void> {
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(200));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
