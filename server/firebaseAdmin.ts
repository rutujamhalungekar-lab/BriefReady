import express from 'express';
import { App, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export interface FirebaseConfigSummary {
  projectId: string;
  firestoreDatabaseId?: string;
}

export function loadFirebaseConfigSummary(): FirebaseConfigSummary | null {
  try {
    const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (!raw?.projectId || raw.projectId === 'remixed-project-id') {
      return null;
    }
    const dbId =
      typeof raw.firestoreDatabaseId === 'string' &&
      raw.firestoreDatabaseId.trim() &&
      raw.firestoreDatabaseId !== 'remixed-firestore-database-id'
        ? raw.firestoreDatabaseId.trim()
        : undefined;
    return {
      projectId: String(raw.projectId),
      firestoreDatabaseId: dbId,
    };
  } catch {
    return null;
  }
}

const configSummary = loadFirebaseConfigSummary();

export const adminApp: App | null = configSummary
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: configSummary.projectId })
  : null;

export const adminAuth: Auth | null = adminApp ? getAuth(adminApp) : null;

export const adminDb: Firestore | null = adminApp
  ? configSummary?.firestoreDatabaseId && configSummary.firestoreDatabaseId !== '(default)'
    ? getFirestore(adminApp, configSummary.firestoreDatabaseId)
    : getFirestore(adminApp)
  : null;

export async function verifyBearerToken(token: string): Promise<DecodedIdToken> {
  if (!adminAuth) {
    throw new Error('Firebase Auth verifier is not initialized.');
  }
  return adminAuth.verifyIdToken(token, false);
}

export interface AuthenticatedRequest extends express.Request {
  authUid?: string;
  authEmail?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match?.[1]) {
      res.status(401).json({
        error: 'Authentication required. Please sign in to continue.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }

    const decoded = await verifyBearerToken(match[1].trim());
    req.authUid = decoded.uid;
    req.authEmail = (decoded.email || '').toLowerCase();
    next();
  } catch {
    res.status(401).json({
      error: 'Invalid or expired authentication session. Please sign in again.',
      code: 'INVALID_TOKEN',
    });
  }
}
