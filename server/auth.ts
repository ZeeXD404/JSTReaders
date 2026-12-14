import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { NextFunction, Request, Response } from 'express';

export const OWNER_EMAIL = 'zencrimson18@gmail.com';

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface DecodedIdToken {
  uid: string;
  sub: string;
  aud: string;
  iss: string;
  iat: number;
  exp: number;
  auth_time: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  firebase?: {
    identities?: Record<string, unknown>;
    sign_in_provider?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

function resolveModuleDir(): string | null {
  try {
    if (
      typeof import.meta !== 'undefined' &&
      typeof import.meta.url === 'string' &&
      import.meta.url
    ) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // import.meta.url is unavailable in CommonJS serverless bundles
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

let cachedProjectId: string | null = null;

function resolveFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;

  const envProjectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
  if (envProjectId) {
    cachedProjectId = envProjectId.trim();
    return cachedProjectId;
  }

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
        if (parsed.projectId) {
          cachedProjectId = parsed.projectId.trim();
          return cachedProjectId;
        }
      }
    } catch {
      // try next path
    }
  }

  cachedProjectId = 'gen-lang-client-0554249294';
  return cachedProjectId;
}

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;
let certFetchPromise: Promise<Record<string, string>> | null = null;

async function fetchFirebasePublicCerts(
  forceRefresh = false
): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }
  if (!forceRefresh && certFetchPromise) {
    return certFetchPromise;
  }

  certFetchPromise = (async () => {
    const resp = await fetch(FIREBASE_CERTS_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
    }
    const certs = (await resp.json()) as Record<string, string>;
    const cc = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.max(60, parseInt(maxAgeMatch[1], 10)) : 3600;
    certCache = {
      certs,
      expiresAt: Date.now() + maxAgeSec * 1000,
    };
    return certs;
  })();

  try {
    return await certFetchPromise;
  } finally {
    certFetchPromise = null;
  }
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(token: string): Promise<DecodedIdToken | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) return null;

  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(headerB64);
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const payload = decodeBase64UrlJson<Partial<DecodedIdToken>>(payloadB64);
  if (!payload || typeof payload !== 'object') return null;

  const projectId = resolveFirebaseProjectId();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId) return null;
  if (payload.iss !== expectedIssuer) return null;
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) return null;

  let certs = await fetchFirebasePublicCerts(false);
  let pemCert = certs[header.kid];
  if (!pemCert) {
    certs = await fetchFirebasePublicCerts(true);
    pemCert = certs[header.kid];
  }
  if (!pemCert || typeof pemCert !== 'string') {
    return null;
  }

  let signatureBuf: Buffer;
  try {
    signatureBuf = Buffer.from(signatureB64, 'base64url');
  } catch {
    return null;
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  if (!verifier.verify(pemCert, signatureBuf)) {
    return null;
  }

  return {
    ...(payload as Record<string, unknown>),
    uid: payload.sub,
    sub: payload.sub,
    aud: payload.aud,
    iss: payload.iss,
    iat: payload.iat,
    exp: payload.exp,
    auth_time: payload.auth_time,
  };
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
    return await verifyFirebaseIdToken(token);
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
