import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  extractClientIp,
  isOwnerDecodedToken,
  requireOwnerAuth,
  requireVerifiedAuth,
  type AuthedRequest,
} from './server/auth';
import { createComicRouter } from './server/comic-routes';
import {
  addBannedEmail,
  addBannedIp,
  getBansList,
  isEmailBanned,
  isIpBanned,
  removeBannedEmail,
  removeBannedIp,
  syncBansSnapshot,
} from './server/config-store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveCliFlag(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flag && args[i + 1]) {
      return args[i + 1];
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

function resolveListenTarget(): { port: number; host: string } {
  const cliPort = Number(resolveCliFlag('--port'));
  const envPort = Number(process.env.PORT);
  const port =
    Number.isInteger(cliPort) && cliPort > 0
      ? cliPort
      : Number.isInteger(envPort) && envPort > 0
        ? envPort
        : 3000;
  const host = resolveCliFlag('--host') || process.env.HOST || '0.0.0.0';
  return { port, host };
}

async function startServer() {
  const app = express();
  const { port, host } = resolveListenTarget();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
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

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  let viteInstance: Awaited<ReturnType<typeof createViteServer>> | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vitePromise = createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    }).then((vite) => {
      viteInstance = vite;
      return vite;
    });
    vitePromise.catch((err) => {
      console.error('Vite dev server initialization error:', err);
    });

    app.use(async (req, res, next) => {
      try {
        const vite = viteInstance ?? (await vitePromise);
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(port, host, () => {
    console.log(`JST Readers server listening on http://${host}:${port}`);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    console.error('HTTP server error:', err);
    if (err.code === 'EADDRINUSE' || err.code === 'EACCES') {
      process.exit(1);
    }
  });

  const shutdown = (signal: string) => {
    server.close(async () => {
      if (viteInstance) {
        await viteInstance.close().catch(() => {});
      }
      process.exit(0);
    });
    setTimeout(() => {
      console.error(`Forced exit after ${signal}`);
      process.exit(0);
    }, 3000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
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
