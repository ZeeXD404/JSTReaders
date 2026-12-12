import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export const OWNER_EMAIL = 'zencrimson18@gmail.com';

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);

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
    return await adminAuth.verifyIdToken(token);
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
