import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  extractClientIp,
  isOwnerDecodedToken,
  requireOwnerAuth,
  requireVerifiedAuth,
  verifyBearerToken,
  type AuthedRequest,
} from './server/auth';
import { clearApiCache } from './server/cache';
import {
  addBannedEmail,
  addBannedIp,
  getActiveSourceConfig,
  getBansList,
  isEmailBanned,
  isIpBanned,
  removeBannedEmail,
  removeBannedIp,
  setActiveSourceConfig,
  syncBansSnapshot,
  validateExternalApiUrl,
} from './server/config-store';
import {
  getGatewayHealth,
  getUnifiedCatalog,
  getUnifiedChapterPages,
  getUnifiedComicDetail,
  searchUnifiedComics,
  streamProxiedImage,
} from './server/gateway';
import type { ComicType, ProviderSelection } from './server/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_PROVIDERS = new Set<ProviderSelection>([
  'auto',
  'komiku',
  'mangadex',
  'shinigami',
  'aquareader',
  'custom',
]);
const ALLOWED_TYPES = new Set<ComicType | 'all'>(['all', 'manga', 'manhwa', 'manhua']);
const ALLOWED_SORTS = new Set(['popular', 'latest', 'colored']);

function parseType(raw: unknown): ComicType | 'all' {
  const val = String(raw || 'all').toLowerCase() as ComicType | 'all';
  return ALLOWED_TYPES.has(val) ? val : 'all';
}

function parseSort(raw: unknown): 'popular' | 'latest' | 'colored' {
  const val = String(raw || 'popular').toLowerCase();
  return ALLOWED_SORTS.has(val) ? (val as 'popular' | 'latest' | 'colored') : 'popular';
}

async function banGuardMiddleware(req: Request, res: Response, next: NextFunction) {
  const ip = extractClientIp(req);
  if (isIpBanned(ip)) {
    return res.status(403).json({
      banned: true,
      reason: 'Alamat IP Anda diblokir oleh pengelola aplikasi.',
    });
  }
  const decoded = await verifyBearerToken(req.headers.authorization);
  if (decoded?.email && isEmailBanned(decoded.email)) {
    return res.status(403).json({
      banned: true,
      reason: 'Akun email Anda diblokir oleh pengelola aplikasi.',
    });
  }
  return next();
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Minimal health check (never leaks scraper/provider details publicly)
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

  // Public/Reader Catalog APIs (locked to server global source config, protected by banGuardMiddleware)
  app.get('/api/comics', banGuardMiddleware, async (req, res) => {
    try {
      const sort = parseSort(req.query.sort);
      const type = parseType(req.query.type);
      const page = Math.max(1, Math.min(50, parseInt(String(req.query.page || '1'), 10) || 1));

      const data = await getUnifiedCatalog({ sort, type, page });
      res.json(data);
    } catch (err: any) {
      res.status(502).json({
        error: 'Gagal mengambil katalog komik.',
        detail: err?.message || 'Upstream unavailable',
      });
    }
  });

  app.get('/api/search', banGuardMiddleware, async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 120);
      if (!q) {
        return res.status(400).json({ error: 'Kata kunci pencarian wajib diisi.' });
      }
      const type = parseType(req.query.type);
      const data = await searchUnifiedComics({ q, type });
      res.json(data);
    } catch (err: any) {
      res.status(502).json({
        error: 'Gagal mencari komik.',
        detail: err?.message || 'Search failed',
      });
    }
  });

  app.get('/api/comics/:id', banGuardMiddleware, async (req, res) => {
    try {
      const id = String(req.params.id || '').trim().slice(0, 180);
      if (!id) {
        return res.status(400).json({ error: 'ID komik tidak valid.' });
      }
      const merge = req.query.merge !== 'false';
      const detail = await getUnifiedComicDetail(id, merge);
      res.json(detail);
    } catch (err: any) {
      res.status(404).json({
        error: 'Detail komik tidak ditemukan.',
        detail: err?.message || 'Not found',
      });
    }
  });

  app.get('/api/chapters/:id', banGuardMiddleware, async (req, res) => {
    try {
      const id = String(req.params.id || '').trim().slice(0, 200);
      if (!id) {
        return res.status(400).json({ error: 'ID chapter tidak valid.' });
      }
      const chapter = await getUnifiedChapterPages(id);
      res.json(chapter);
    } catch (err: any) {
      res.status(502).json({
        error: 'Gagal memuat halaman chapter.',
        detail: err?.message || 'Chapter fetch failed',
      });
    }
  });

  app.get('/api/image-proxy', async (req, res) => {
    try {
      const url = String(req.query.url || '').trim();
      const provider = String(req.query.provider || 'komiku').trim();
      if (!url) {
        return res.status(400).json({ error: 'Parameter url wajib diisi.' });
      }
      const { contentType, buffer } = await streamProxiedImage(url, provider);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch (err: any) {
      res.status(502).json({
        error: 'Gagal memuat gambar melalui proxy.',
        detail: err?.message || 'Image fetch failed',
      });
    }
  });

  // ==================== STRICT OWNER-ONLY ADMIN ENDPOINTS ====================
  app.get('/api/admin/overview', requireOwnerAuth, (_req: AuthedRequest, res) => {
    res.json({
      providers: getGatewayHealth(),
      sourceConfig: getActiveSourceConfig(),
      bans: getBansList(),
    });
  });

  app.post('/api/admin/source', requireOwnerAuth, (req: AuthedRequest, res) => {
    const activeProvider = String(req.body?.activeProvider || 'auto').toLowerCase() as ProviderSelection;
    const customApiUrl = String(req.body?.customApiUrl || '').trim();

    if (!ALLOWED_PROVIDERS.has(activeProvider)) {
      return res.status(400).json({ error: 'Jenis sumber API tidak valid.' });
    }

    let normalizedCustomUrl = customApiUrl;
    if (activeProvider === 'custom') {
      const validation = validateExternalApiUrl(customApiUrl);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }
      normalizedCustomUrl = validation.normalized;
    }

    const updated = setActiveSourceConfig(
      activeProvider,
      normalizedCustomUrl,
      req.user?.email || 'owner'
    );
    clearApiCache();

    return res.json({
      ok: true,
      sourceConfig: updated,
    });
  });

  app.post('/api/admin/bans', requireOwnerAuth, (req: AuthedRequest, res) => {
    const kind = String(req.body?.kind || '').toLowerCase();
    const target = String(req.body?.target || '').trim();
    if (!target) {
      return res.status(400).json({ error: 'Target email atau IP wajib diisi.' });
    }
    if (kind === 'email') {
      if (target.toLowerCase() === 'zencrimson18@gmail.com') {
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

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`JST Readers server listening on http://0.0.0.0:${port}`);
  });

  server.on('error', (err) => {
    console.error('HTTP server error:', err);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
