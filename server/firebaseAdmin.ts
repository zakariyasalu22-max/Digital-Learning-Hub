import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';

export const ADMIN_EMAIL = 'zakariyamuhammed654@gmail.com';

let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string | null {
  if (cachedProjectId) return cachedProjectId;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    if (!raw.projectId || raw.projectId === 'remixed-project-id') return null;
    cachedProjectId = raw.projectId;
    return cachedProjectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export async function verifyBearerToken(req: Request): Promise<DecodedIdToken | null> {
  const authHeader = req.header('authorization') || req.header('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const auth = getFirebaseAdminAuth();
    return await auth.verifyIdToken(token);
  } catch {
    return null;
  }
}

export async function requireAdmin(req: Request, res: Response): Promise<DecodedIdToken | null> {
  const decoded = await verifyBearerToken(req);
  if (!decoded) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  const email = (decoded.email || '').toLowerCase();
  if (!decoded.email_verified || email !== ADMIN_EMAIL.toLowerCase()) {
    res.status(403).json({ error: 'Owner admin access only.' });
    return null;
  }
  return decoded;
}

export async function requireVerifiedUser(req: Request, res: Response): Promise<DecodedIdToken | null> {
  const decoded = await verifyBearerToken(req);
  if (!decoded) {
    res.status(401).json({ error: 'Sign in required for this action.' });
    return null;
  }
  const provider = decoded.firebase?.sign_in_provider;
  if (!decoded.email_verified && provider !== 'phone') {
    res.status(403).json({ error: 'Verified Google or Phone login required.' });
    return null;
  }
  return decoded;
}
