import express, { type Express } from 'express';
import {
  extractClientIp,
  isOwnerDecodedToken,
  OWNER_EMAIL,
  requireOwnerAuth,
  requireVerifiedAuth,
  type AuthedRequest,
} from './auth.js';
import { createComicRouter } from './comic-routes.js';
import {
  addBannedEmail,
  addBannedIp,
  getBansList,
  isEmailBanned,
  isIpBanned,
  removeBannedEmail,
  removeBannedIp,
  syncBansSnapshot,
} from './config-store.js';

export function createApiApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  const IS_VERCEL_RUNTIME = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
  const ALLOWED_ORIGINS = new Set([
    'https://jst-readers.vercel.app',
    'https://localhost',
    'capacitor://localhost',
    ...(!IS_VERCEL_RUNTIME ? ['http://localhost', 'http://localhost:3000'] : []),
  ]);

  app.use((req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'JST Readers',
    });
  });

  // Visitor session check & IP capture (called immediately on authenticated load)
  app.post('/api/session/visit', requireVerifiedAuth, (req: AuthedRequest, res) => {
    const email = (req.user?.email || '').toLowerCase();
    const ip = req.clientIp || extractClientIp(req);
    const isOwner = isOwnerDecodedToken(req.user);

    if (!isOwner && (isIpBanned(ip) || isEmailBanned(email))) {
      return res.status(403).json({
        allowed: false,
        banned: true,
        ip,
        email,
        reason: isIpBanned(ip)
          ? 'Akses ditolak: Alamat IP Anda telah diblokir oleh pengelola.'
          : 'Akses ditolak: Akun email Anda telah diblokir oleh pengelola.',
      });
    }

    return res.json({
      allowed: true,
      banned: false,
      ip,
      email,
      isOwner,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
    });
  });

  // JST Readers Comic Engine & Resilient Image Proxy (/api/comic/*)
  app.use('/api/comic', createComicRouter());

  // ==================== STRICT OWNER-ONLY ADMIN ENDPOINTS ====================
  app.get('/api/admin/overview', requireOwnerAuth, (_req: AuthedRequest, res) => {
    res.json({
      bans: getBansList(),
    });
  });

  app.post('/api/admin/bans', requireOwnerAuth, (req: AuthedRequest, res) => {
    const kind = String(req.body?.kind || '').toLowerCase();
    const target = String(req.body?.target || '').trim();
    if (!target) {
      return res.status(400).json({ error: 'Target email atau IP wajib diisi.' });
    }
    if (kind === 'email') {
      if (target.toLowerCase() === OWNER_EMAIL) {
        return res.status(400).json({ error: 'Akun Owner tidak dapat diblokir.' });
      }
      addBannedEmail(target);
    } else if (kind === 'ip') {
      addBannedIp(target);
    } else {
      return res.status(400).json({ error: 'Jenis ban harus email atau ip.' });
    }
    return res.json({ ok: true, bans: getBansList() });
  });

  app.delete('/api/admin/bans', requireOwnerAuth, (req: AuthedRequest, res) => {
    const kind = String(req.body?.kind || req.query.kind || '').toLowerCase();
    const target = String(req.body?.target || req.query.target || '').trim();
    if (!target) {
      return res.status(400).json({ error: 'Target wajib diisi.' });
    }
    if (kind === 'email') {
      removeBannedEmail(target);
    } else if (kind === 'ip') {
      removeBannedIp(target);
    } else {
      return res.status(400).json({ error: 'Jenis ban harus email atau ip.' });
    }
    return res.json({ ok: true, bans: getBansList() });
  });

  app.post('/api/admin/bans/sync', requireOwnerAuth, (req: AuthedRequest, res) => {
    const emails = Array.isArray(req.body?.emails) ? req.body.emails : [];
    const ips = Array.isArray(req.body?.ips) ? req.body.ips : [];
    syncBansSnapshot(emails, ips);
    return res.json({ ok: true, bans: getBansList() });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled API error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Terjadi kesalahan pada server JST Readers.' });
      }
    }
  );

  return app;
}
