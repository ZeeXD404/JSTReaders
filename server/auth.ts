import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export const OWNER_EMAIL = 'zencrimson18@gmail.com';

function resolveModuleDir(): string | null {
  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string' && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // import.meta.url is unavailable in CommonJS serverless bundles (e.g. Vercel @vercel/node)
  }
  try {
    if (typeof __dirname === 'string' && __dirname) {
      return __dirname;
    }
  } catch {
    // ignore in ESM
  }
  return null;
}

function resolveFirebaseProjectId(): string {
  const envProjectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
  if (envProjectId) return envProjectId;

  const moduleDir = resolveModuleDir();
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    ...(moduleDir ? [path.resolve(moduleDir, '..', 'firebase-applet-config.json')] : []),
  ];
  for (const configPath of candidates) {
    try {
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
          projectId?: string;
        };
        if (parsed.projectId) return parsed.projectId;
      }
    } catch {
      // try next path
    }
  }
  return 'gen-lang-client-0554249294';
}

function getAdminAuthInstance() {
  const adminApp = getApps().length
    ? getApps()[0]
    : initializeApp({ projectId: resolveFirebaseProjectId() });
  return getAuth(adminApp);
}

export interface AuthedRequest extends Request {
  user?: DecodedIdToken;
  clientIp?: string;
}

export function extractClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  let raw = '';
  if (typeof xff === 'string' && xff.trim()) {
    raw = xff.split(',')[0].trim();
  } else if (Array.isArray(xff) && xff.length > 0) {
    raw = String(xff[0]).split(',')[0].trim();
  } else {
    raw = req.ip || req.socket?.remoteAddress || 'unknown';
  }
  return raw.replace(/^::ffff:/, '').slice(0, 64) || 'unknown';
}

export async function verifyBearerToken(
  authHeader?: string
): Promise<DecodedIdToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    // Starter-Tier safe: verifyIdToken without checkRevoked requires zero IAM permissions
    return await getAdminAuthInstance().verifyIdToken(token);
  } catch {
    return null;
  }
}

export function isOwnerDecodedToken(decoded: DecodedIdToken | null | undefined): boolean {
  if (!decoded) return false;
  return (
    decoded.email_verified === true &&
    typeof decoded.email === 'string' &&
    decoded.email.toLowerCase() === OWNER_EMAIL
  );
}

export async function requireVerifiedAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const decoded = await verifyBearerToken(req.headers.authorization);
  if (!decoded || decoded.email_verified !== true || !decoded.email) {
    return res.status(401).json({
      error: 'Autentikasi terverifikasi diperlukan untuk mengakses layanan ini.',
    });
  }
  req.user = decoded;
  req.clientIp = extractClientIp(req);
  return next();
}

export async function requireOwnerAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const decoded = await verifyBearerToken(req.headers.authorization);
  if (!decoded) {
    return res.status(401).json({ error: 'Token otorisasi tidak valid atau kedaluwarsa.' });
  }
  if (!isOwnerDecodedToken(decoded)) {
    return res.status(403).json({
      error: 'Akses ditolak. Halaman ini hanya dapat diakses oleh Owner.',
    });
  }
  req.user = decoded;
  req.clientIp = extractClientIp(req);
  return next();
}
