import express, { type Request, type Response, type NextFunction } from 'express';
import axios from 'axios';
import {
  buildBrowserHtmlHeaders,
  buildBrowserJsonHeaders,
  isPrivateOrReservedIp,
  isSafePublicHttpUrl,
  normalizeSafeRasterImageMime,
  resolvePublicDomain,
} from './http-stealth.js';
import { extractClientIp, verifyBearerToken } from './auth.js';
import { isEmailBanned, isIpBanned } from './config-store.js';
import type {
  ComicCardItem,
  ComicChapterData,
  ComicChapterMirrorInfo,
  ComicHomePayload,
  ComicKindFilter,
  ComicProviderId,
  ComicSearchPayload,
  ComicSeriesDetail,
  ComicSortMode,
  ComicStatusFilter,
} from '../src/shared/comicTypes.js';
import {
  BACAKOMIK_WEB_BASE,
  COMIC_PROVIDER_LABELS,
  COMIC_SANKA_BASE,
  KOMIKINDO_WEB_BASE,
  KOMIKU_API_BASE,
  KOMIKU_WEB_BASE,
  buildComicCoverCandidates,
  cleanComicTitle,
  extractChapterNumeric,
  findComicGenreOption,
  interleaveComicCards,
  mergeComicSeriesDetails,
  normalizeComicGenreSlug,
  normalizeComicSlug,
  normalizeComicSortMode,
  normalizeComicStatusFilter,
  normalizeSankaBacakomikChapter,
  normalizeSankaBacakomikDetail,
  normalizeSankaBacakomikFeed,
  normalizeSankaKomikindoChapter,
  normalizeSankaKomikindoDetail,
  normalizeSankaKomikindoFeed,
  normalizeSankaKomikuChapter,
  normalizeSankaKomikuDetail,
  normalizeSankaKomikuFeed,
  normalizeSankaShinigamiDetail,
  normalizeSankaShinigamiFeed,
  normalizeTitleMatchKey,
  parseDirectBacakomikChapterHtml,
  parseDirectBacakomikDetailHtml,
  parseDirectKomikindoChapterHtml,
  parseDirectKomikindoDetailHtml,
  parseDirectKomikuChapterHtml,
  parseDirectKomikuDetailHtml,
  parseDirectKomikuListHtml,
  sanitizeComicImageUrl,
} from '../src/shared/comicSources.js';

const COMIC_CACHE_TTL_MS = 4 * 60 * 1000;
const comicServerCache = new Map<string, { expiresAt: number; payload: unknown }>();

function getCachedComicPayload<T>(key: string): T | null {
  const hit = comicServerCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    comicServerCache.delete(key);
    return null;
  }
  return hit.payload as T;
}

function setCachedComicPayload(key: string, payload: unknown): void {
  if (comicServerCache.size > 200) {
    const oldest = comicServerCache.keys().next().value;
    if (oldest) comicServerCache.delete(oldest);
  }
  comicServerCache.set(key, { expiresAt: Date.now() + COMIC_CACHE_TTL_MS, payload });
}

const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function createApiRateLimiter(bucketName: string, maxRequests: number, windowMs: number): express.RequestHandler {
  return (req, res, next) => {
    if (req.method === 'OPTIONS') return next();
    const now = Date.now();
    const key = `${bucketName}:${extractClientIp(req)}`;
    if (apiRateBuckets.size > 4000) {
      for (const [k, v] of apiRateBuckets.entries()) {
        if (now > v.resetAt) apiRateBuckets.delete(k);
      }
    }
    const existing = apiRateBuckets.get(key);
    if (!existing || now > existing.resetAt) {
      apiRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((existing.resetAt - now) / 1000))));
      return res.status(429).json({ error: 'RATE_LIMIT_EXCEEDED' });
    }
    existing.count += 1;
    return next();
  };
}

const standardApiLimiter = createApiRateLimiter('comic_std', 90, 60_000);
const imageProxyLimiter = createApiRateLimiter('comic_img', 280, 60_000);

const IS_VERCEL_RUNTIME = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

async function fetchPublicHtmlStrict(
  url: string,
  timeoutMs = 9500,
  customReferer?: string
): Promise<{ html: string; finalUrl: string } | null> {
  const effectiveTimeout = IS_VERCEL_RUNTIME ? Math.min(timeoutMs, 5800) : timeoutMs;
  let currentUrl = url;
  for (let hop = 0; hop < 3; hop += 1) {
    if (!isSafePublicHttpUrl(currentUrl)) return null;
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return null;
    }
    const publicIp = await resolvePublicDomain(parsed.hostname);
    if (!publicIp || isPrivateOrReservedIp(publicIp)) return null;

    try {
      const resp = await axios.get<string>(currentUrl, {
        timeout: effectiveTimeout,
        family: 4,
        maxRedirects: 0,
        maxContentLength: 4 * 1024 * 1024,
        responseType: 'text',
        validateStatus: (status) => status >= 200 && status < 400,
        headers: {
          ...buildBrowserHtmlHeaders(customReferer || parsed.origin),
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers?.location;
        if (typeof loc !== 'string' || !loc.trim()) return null;
        try {
          currentUrl = new URL(loc.trim(), currentUrl).toString();
        } catch {
          return null;
        }
        continue;
      }
      if (typeof resp.data !== 'string' || resp.data.length < 50) return null;
      return { html: resp.data, finalUrl: currentUrl };
    } catch {
      return null;
    }
  }
  return null;
}

async function fetchPublicJsonStrict(url: string, timeoutMs = 8500): Promise<any | null> {
  const effectiveTimeout = IS_VERCEL_RUNTIME ? Math.min(timeoutMs, 5800) : timeoutMs;
  let currentUrl = url;
  for (let hop = 0; hop < 3; hop += 1) {
    if (!isSafePublicHttpUrl(currentUrl)) return null;
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return null;
    }
    const publicIp = await resolvePublicDomain(parsed.hostname);
    if (!publicIp || isPrivateOrReservedIp(publicIp)) return null;

    try {
      const resp = await axios.get(currentUrl, {
        timeout: effectiveTimeout,
        family: 4,
        maxRedirects: 0,
        maxContentLength: 2 * 1024 * 1024,
        responseType: 'json',
        validateStatus: (status) => status >= 200 && status < 400,
        headers: {
          ...buildBrowserJsonHeaders(parsed.origin),
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers?.location;
        if (typeof loc !== 'string' || !loc.trim()) return null;
        try {
          currentUrl = new URL(loc.trim(), currentUrl).toString();
        } catch {
          return null;
        }
        continue;
      }
      if (!resp.data || typeof resp.data !== 'object') return null;
      return resp.data;
    } catch {
      return null;
    }
  }
  return null;
}

function normalizeComicFilterParam(raw: unknown): ComicKindFilter {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'manhwa') return 'Manhwa';
  if (s === 'manga') return 'Manga';
  if (s === 'manhua') return 'Manhua';
  if (s === 'berwarna' || s === 'color' || s === 'warna') return 'Berwarna';
  return 'Semua';
}

function normalizeComicProviderParam(raw: unknown): ComicProviderId | undefined {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    s === 'sanka-komiku' ||
    s === 'direct-komiku' ||
    s === 'sanka-komikindo' ||
    s === 'direct-komikindo' ||
    s === 'sanka-bacakomik' ||
    s === 'direct-bacakomik' ||
    s === 'sanka-shinigami'
  ) {
    return s;
  }
  return undefined;
}

function buildComicRefererCandidates(imageUrl: string, customReferer?: string): string[] {
  const refs: string[] = [];
  if (customReferer && isSafePublicHttpUrl(customReferer)) {
    refs.push(customReferer);
  }
  try {
    const u = new URL(imageUrl);
    const host = u.hostname.toLowerCase();
    const full = imageUrl.toLowerCase();
    if (host.includes('komiku') || host.includes('mangaku')) {
      refs.push(`${KOMIKU_WEB_BASE}/`);
    }
    if (host.includes('komikindo') || full.includes('mi_revision')) {
      refs.push(`${KOMIKINDO_WEB_BASE}/`);
    }
    if (
      host.includes('bacakomik') ||
      host.includes('indocontent') ||
      host.includes('aicontent') ||
      host.includes('contentkerewn') ||
      host.includes('wp.com') ||
      full.includes('mi_cors')
    ) {
      refs.push(`${BACAKOMIK_WEB_BASE}/`);
    }
    if (host.endsWith('.lol')) {
      refs.push(`${KOMIKINDO_WEB_BASE}/`);
      refs.push(`${BACAKOMIK_WEB_BASE}/`);
    }
    if (host.includes('shinigami') || host.includes('shngm')) {
      refs.push('https://shinigami.asia/');
    }
    refs.push(`${u.origin}/`);
  } catch {
    // ignore
  }
  refs.push('');
  return Array.from(new Set(refs));
}

async function fetchComicImageBinaryStrict(
  url: string,
  customReferer?: string,
  timeoutMs = 8000
): Promise<{ data: Buffer; contentType: string } | null> {
  const referers = buildComicRefererCandidates(url, customReferer);
  for (const ref of referers) {
    let currentUrl = url;
    for (let hop = 0; hop < 3; hop += 1) {
      if (!isSafePublicHttpUrl(currentUrl)) break;
      let parsed: URL;
      try {
        parsed = new URL(currentUrl);
      } catch {
        break;
      }
      const publicIp = await resolvePublicDomain(parsed.hostname);
      if (!publicIp || isPrivateOrReservedIp(publicIp)) break;
      try {
        const headers: Record<string, string> = {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
        };
        if (ref) headers.Referer = ref;
        const resp = await axios.get<ArrayBuffer>(currentUrl, {
          timeout: timeoutMs,
          family: 4,
          maxRedirects: 0,
          maxContentLength: 10 * 1024 * 1024,
          responseType: 'arraybuffer',
          validateStatus: (status) => status >= 200 && status < 400,
          headers,
        });
        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers?.location;
          if (typeof loc !== 'string' || !loc.trim()) break;
          try {
            currentUrl = new URL(loc.trim(), currentUrl).toString();
          } catch {
            break;
          }
          continue;
        }
        const buf = Buffer.from(resp.data);
        if (buf.length < 100) break;
        const safeMime = normalizeSafeRasterImageMime(
          String(resp.headers?.['content-type'] || ''),
          buf
        );
        if (!safeMime) {
          break;
        }
        return {
          data: buf,
          contentType: safeMime,
        };
      } catch {
        break;
      }
    }
  }
  return null;
}

async function fetchComicSeriesFromProviderServer(
  provider: ComicProviderId,
  slug: string
): Promise<ComicSeriesDetail | null> {
  const clean = normalizeComicSlug(slug);
  if (!clean) return null;

  if (provider === 'sanka-komiku') {
    const json = await fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/comic/${encodeURIComponent(clean)}`, 8500);
    const parsed = normalizeSankaKomikuDetail(json, clean);
    if (parsed && parsed.chapters.length > 0) return parsed;
    const htmlFetched = await fetchPublicHtmlStrict(`${KOMIKU_WEB_BASE}/manga/${encodeURIComponent(clean)}/`, 8500);
    return htmlFetched ? parseDirectKomikuDetailHtml(htmlFetched.html, clean) : parsed;
  }
  if (provider === 'direct-komiku') {
    const htmlFetched = await fetchPublicHtmlStrict(`${KOMIKU_WEB_BASE}/manga/${encodeURIComponent(clean)}/`, 8500);
    return htmlFetched ? parseDirectKomikuDetailHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'sanka-komikindo') {
    const json = await fetchPublicJsonStrict(
      `${COMIC_SANKA_BASE}/comic/komikindo/detail/${encodeURIComponent(clean)}`,
      8500
    );
    const parsed = normalizeSankaKomikindoDetail(json, clean);
    if (parsed && parsed.chapters.length > 0) return parsed;
    const htmlFetched = await fetchPublicHtmlStrict(
      `${KOMIKINDO_WEB_BASE}/komik/${encodeURIComponent(clean)}/`,
      8500,
      `${KOMIKINDO_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectKomikindoDetailHtml(htmlFetched.html, clean) : parsed;
  }
  if (provider === 'direct-komikindo') {
    const htmlFetched = await fetchPublicHtmlStrict(
      `${KOMIKINDO_WEB_BASE}/komik/${encodeURIComponent(clean)}/`,
      8500,
      `${KOMIKINDO_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectKomikindoDetailHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'sanka-bacakomik') {
    const json = await fetchPublicJsonStrict(
      `${COMIC_SANKA_BASE}/comic/bacakomik/detail/${encodeURIComponent(clean)}`,
      8500
    );
    const parsed = normalizeSankaBacakomikDetail(json, clean);
    if (parsed && parsed.chapters.length > 0) return parsed;
    const htmlFetched = await fetchPublicHtmlStrict(
      `${BACAKOMIK_WEB_BASE}/komik/${encodeURIComponent(clean)}/`,
      8500,
      `${BACAKOMIK_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectBacakomikDetailHtml(htmlFetched.html, clean) : parsed;
  }
  if (provider === 'direct-bacakomik') {
    const htmlFetched = await fetchPublicHtmlStrict(
      `${BACAKOMIK_WEB_BASE}/komik/${encodeURIComponent(clean)}/`,
      8500,
      `${BACAKOMIK_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectBacakomikDetailHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'sanka-shinigami') {
    const json = await fetchPublicJsonStrict(
      `${COMIC_SANKA_BASE}/comic/shinigami/detail/${encodeURIComponent(clean)}`,
      7500
    );
    return normalizeSankaShinigamiDetail(json, clean);
  }
  return null;
}

async function fetchComicChapterFromProviderServer(
  provider: ComicProviderId,
  chSlug: string
): Promise<ComicChapterData | null> {
  const clean = normalizeComicSlug(chSlug);
  if (!clean) return null;

  if (provider === 'sanka-komiku') {
    const json = await fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/chapter/${encodeURIComponent(clean)}`, 8500);
    const parsed = normalizeSankaKomikuChapter(json, clean);
    if (parsed && parsed.images.length > 0) return parsed;
    const htmlFetched = await fetchPublicHtmlStrict(`${KOMIKU_WEB_BASE}/${encodeURIComponent(clean)}/`, 8500);
    return htmlFetched ? parseDirectKomikuChapterHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'direct-komiku') {
    const htmlFetched = await fetchPublicHtmlStrict(`${KOMIKU_WEB_BASE}/${encodeURIComponent(clean)}/`, 8500);
    return htmlFetched ? parseDirectKomikuChapterHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'sanka-komikindo') {
    const json = await fetchPublicJsonStrict(
      `${COMIC_SANKA_BASE}/comic/komikindo/chapter/${encodeURIComponent(clean)}`,
      8500
    );
    const parsed = normalizeSankaKomikindoChapter(json, clean);
    if (parsed && parsed.images.length > 0) return parsed;
    const htmlFetched = await fetchPublicHtmlStrict(
      `${KOMIKINDO_WEB_BASE}/${encodeURIComponent(clean)}/`,
      8500,
      `${KOMIKINDO_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectKomikindoChapterHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'direct-komikindo') {
    const htmlFetched = await fetchPublicHtmlStrict(
      `${KOMIKINDO_WEB_BASE}/${encodeURIComponent(clean)}/`,
      8500,
      `${KOMIKINDO_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectKomikindoChapterHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'sanka-bacakomik') {
    const json = await fetchPublicJsonStrict(
      `${COMIC_SANKA_BASE}/comic/bacakomik/chapter/${encodeURIComponent(clean)}`,
      8500
    );
    const parsed = normalizeSankaBacakomikChapter(json, clean);
    if (parsed && parsed.images.length > 0) return parsed;
    const htmlFetched = await fetchPublicHtmlStrict(
      `${BACAKOMIK_WEB_BASE}/${encodeURIComponent(clean)}/`,
      8500,
      `${BACAKOMIK_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectBacakomikChapterHtml(htmlFetched.html, clean) : null;
  }
  if (provider === 'direct-bacakomik') {
    const htmlFetched = await fetchPublicHtmlStrict(
      `${BACAKOMIK_WEB_BASE}/${encodeURIComponent(clean)}/`,
      8500,
      `${BACAKOMIK_WEB_BASE}/`
    );
    return htmlFetched ? parseDirectBacakomikChapterHtml(htmlFetched.html, clean) : null;
  }
  return null;
}

async function searchComicAcrossProvidersServer(q: string): Promise<ComicCardItem[][]> {
  const encoded = encodeURIComponent(q);
  const [komikuRes, kindoRes, bkRes] = await Promise.allSettled([
    fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/search?q=${encoded}`, 7500).then((j) =>
      normalizeSankaKomikuFeed(j)
    ),
    fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/komikindo/search/${encoded}`, 7500).then((j) =>
      normalizeSankaKomikindoFeed(j)
    ),
    fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/bacakomik/search/${encoded}`, 7500).then((j) =>
      normalizeSankaBacakomikFeed(j)
    ),
  ]);
  const buckets: ComicCardItem[][] = [];
  if (kindoRes.status === 'fulfilled' && kindoRes.value.length > 0) buckets.push(kindoRes.value);
  if (bkRes.status === 'fulfilled' && bkRes.value.length > 0) buckets.push(bkRes.value);
  if (komikuRes.status === 'fulfilled' && komikuRes.value.length > 0) buckets.push(komikuRes.value);
  return buckets;
}

async function comicBanGuardMiddleware(req: Request, res: Response, next: NextFunction) {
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

export function createComicRouter(): express.Router {
  const router = express.Router();

  router.get('/image-proxy', imageProxyLimiter, comicBanGuardMiddleware, async (req, res) => {
    const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
    const customRef = typeof req.query?.referer === 'string' ? req.query.referer.trim() : '';
    const safeInput = sanitizeComicImageUrl(rawUrl);
    if (!safeInput || !isSafePublicHttpUrl(safeInput)) {
      return res.status(400).end();
    }

    const candidates = buildComicCoverCandidates(safeInput);
    if (!candidates.includes(safeInput)) {
      candidates.unshift(safeInput);
    }

    for (const cand of candidates) {
      const fetched = await fetchComicImageBinaryStrict(cand, customRef, 8500);
      if (fetched) {
        res.setHeader('Content-Type', fetched.contentType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', 'sandbox');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        return res.send(fetched.data);
      }
    }

    return res.status(404).end();
  });

  router.get('/home', standardApiLimiter, comicBanGuardMiddleware, async (req, res) => {
    const pageNum = Math.max(1, Math.min(25, Math.floor(Number(req.query?.page) || 1)));
    const category = normalizeComicFilterParam(req.query?.category);
    const providerFilter = normalizeComicProviderParam(req.query?.provider);
    const genreSlug = normalizeComicGenreSlug(req.query?.genre);
    const statusFilter: ComicStatusFilter = normalizeComicStatusFilter(req.query?.status);
    const sortMode: ComicSortMode = normalizeComicSortMode(req.query?.sort);

    const cacheKey = `comic:home:${providerFilter || 'all'}:${category}:${genreSlug || 'all'}:${statusFilter}:${sortMode}:${pageNum}`;
    const cached = getCachedComicPayload<ComicHomePayload>(cacheKey);
    if (cached) return res.json(cached);

    try {
      const activeSources: string[] = [];
      const failedSources: string[] = [];
      const latestBuckets: ComicCardItem[][] = [];
      const popularBuckets: ComicCardItem[][] = [];

      const wantAll = !providerFilter;
      const wantKomiku = wantAll || providerFilter === 'sanka-komiku' || providerFilter === 'direct-komiku';
      const wantKindo = wantAll || providerFilter === 'sanka-komikindo' || providerFilter === 'direct-komikindo';
      const wantBacakomik =
        wantAll || providerFilter === 'sanka-bacakomik' || providerFilter === 'direct-bacakomik';
      const wantShinigami = providerFilter === 'sanka-shinigami';

      const genreOpt = genreSlug ? findComicGenreOption(genreSlug) : undefined;
      const komikuGenre = genreOpt?.komikuSlug || genreSlug;
      const kindoGenre = genreOpt?.komikindoSlug || genreSlug;
      const bkGenre = genreOpt?.bacakomikSlug || genreSlug;

      const komikuDirectTipe =
        category === 'Manhwa'
          ? 'manhwa'
          : category === 'Manga'
            ? 'manga'
            : category === 'Manhua'
              ? 'manhua'
              : '';
      const kindoType =
        category === 'Manhwa'
          ? 'Manhwa'
          : category === 'Manga'
            ? 'Manga'
            : category === 'Manhua'
              ? 'Manhua'
              : '';
      const kindoStatus =
        statusFilter === 'Tamat' ? 'Completed' : statusFilter === 'Ongoing' ? 'Ongoing' : '';

      const komikuDirectQs = new URLSearchParams();
      if (komikuDirectTipe) komikuDirectQs.set('tipe', komikuDirectTipe);
      if (komikuGenre) komikuDirectQs.set('genre', komikuGenre);
      if (statusFilter === 'Tamat') komikuDirectQs.set('status', 'completed');

      const kindoLibQs = new URLSearchParams({ page: String(pageNum) });
      if (kindoGenre) kindoLibQs.set('genre', kindoGenre);
      if (kindoType) kindoLibQs.set('type', kindoType);

      const kindoListQs = new URLSearchParams({ page: String(pageNum) });
      if (kindoGenre) kindoListQs.set('genre', kindoGenre);
      if (kindoType) kindoListQs.set('type', kindoType);
      if (kindoStatus) kindoListQs.set('status', kindoStatus);
      if (sortMode === 'popular') kindoListQs.set('order', 'popular');

      const needKindoList = Boolean(kindoStatus || sortMode === 'popular');
      const needKindoLib = Boolean(kindoGenre || kindoType || pageNum > 1);

      const [
        komikuLatestRes,
        komikuPopularRes,
        komikuDirectRes,
        kindoLatestRes,
        kindoPopularRes,
        kindoFilteredRes,
        bkLatestRes,
        bkPopularRes,
        shinigamiRes,
      ] = await Promise.allSettled([
        wantKomiku
          ? fetchPublicJsonStrict(
              komikuGenre
                ? `${COMIC_SANKA_BASE}/comic/genre/${encodeURIComponent(komikuGenre)}${pageNum > 1 ? `?page=${pageNum}` : ''}`
                : pageNum > 1
                  ? `${COMIC_SANKA_BASE}/comic/terbaru?page=${pageNum}`
                  : `${COMIC_SANKA_BASE}/comic/terbaru`,
              8000
            ).then((j) => normalizeSankaKomikuFeed(j, false))
          : Promise.resolve([]),
        wantKomiku && pageNum === 1 && !genreSlug
          ? fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/populer`, 7500).then((j) =>
              normalizeSankaKomikuFeed(j, true)
            )
          : Promise.resolve([]),
        wantKomiku && (komikuDirectTipe || komikuGenre || statusFilter === 'Tamat')
          ? fetchPublicHtmlStrict(
              `${KOMIKU_API_BASE}/manga/${pageNum > 1 ? `page/${pageNum}/` : ''}?${komikuDirectQs.toString()}`,
              8000,
              `${KOMIKU_WEB_BASE}/`
            ).then((f) =>
              f
                ? parseDirectKomikuListHtml(
                    f.html,
                    category === 'Manhwa' || category === 'Manga' || category === 'Manhua'
                      ? category
                      : undefined
                  )
                : []
            )
          : Promise.resolve([]),
        wantKindo && !genreSlug
          ? fetchPublicJsonStrict(
              pageNum > 1
                ? `${COMIC_SANKA_BASE}/comic/komikindo/latest?page=${pageNum}`
                : `${COMIC_SANKA_BASE}/comic/komikindo/latest`,
              8500
            ).then((j) => normalizeSankaKomikindoFeed(j))
          : Promise.resolve([]),
        wantKindo && pageNum === 1 && !genreSlug
          ? fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/komikindo/populer`, 7500).then((j) =>
              normalizeSankaKomikindoFeed(j)
            )
          : Promise.resolve([]),
        wantKindo && (needKindoList || needKindoLib)
          ? fetchPublicJsonStrict(
              needKindoList
                ? `${COMIC_SANKA_BASE}/comic/komikindo/list?${kindoListQs.toString()}`
                : `${COMIC_SANKA_BASE}/comic/komikindo/library?${kindoLibQs.toString()}`,
              8500
            ).then((j) => normalizeSankaKomikindoFeed(j))
          : Promise.resolve([]),
        wantBacakomik
          ? fetchPublicJsonStrict(
              bkGenre
                ? `${COMIC_SANKA_BASE}/comic/bacakomik/genre/${encodeURIComponent(bkGenre)}${pageNum > 1 ? `?page=${pageNum}` : ''}`
                : pageNum > 1
                  ? `${COMIC_SANKA_BASE}/comic/bacakomik/latest?page=${pageNum}`
                  : `${COMIC_SANKA_BASE}/comic/bacakomik/latest`,
              8500
            ).then((j) => normalizeSankaBacakomikFeed(j))
          : Promise.resolve([]),
        wantBacakomik && pageNum === 1 && !genreSlug
          ? fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/bacakomik/populer`, 7500).then((j) =>
              normalizeSankaBacakomikFeed(j)
            )
          : Promise.resolve([]),
        wantShinigami && pageNum === 1 && !genreSlug
          ? fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/shinigami/latest`, 6000).then((j) =>
              normalizeSankaShinigamiFeed(j)
            )
          : Promise.resolve([]),
      ]);

      if (wantKindo) {
        const latest = kindoLatestRes.status === 'fulfilled' ? kindoLatestRes.value : [];
        const filtered = kindoFilteredRes.status === 'fulfilled' ? kindoFilteredRes.value : [];
        const pop = kindoPopularRes.status === 'fulfilled' ? kindoPopularRes.value : [];
        if (filtered.length > 0 || latest.length > 0 || pop.length > 0) {
          activeSources.push('Komikindo');
          if (filtered.length > 0) latestBuckets.push(filtered);
          if (latest.length > 0) latestBuckets.push(latest);
          if (pop.length > 0) popularBuckets.push(pop);
        } else {
          failedSources.push('Komikindo');
        }
      }

      if (wantBacakomik) {
        const latest = bkLatestRes.status === 'fulfilled' ? bkLatestRes.value : [];
        const pop = bkPopularRes.status === 'fulfilled' ? bkPopularRes.value : [];
        if (latest.length > 0 || pop.length > 0) {
          activeSources.push('Bacakomik');
          if (latest.length > 0) latestBuckets.push(latest);
          if (pop.length > 0) popularBuckets.push(pop);
        } else {
          failedSources.push('Bacakomik');
        }
      }

      if (wantKomiku) {
        const directList = komikuDirectRes.status === 'fulfilled' ? komikuDirectRes.value : [];
        const latest = komikuLatestRes.status === 'fulfilled' ? komikuLatestRes.value : [];
        const pop = komikuPopularRes.status === 'fulfilled' ? komikuPopularRes.value : [];
        if (directList.length > 0 || latest.length > 0 || pop.length > 0) {
          activeSources.push('Komiku');
          if (directList.length > 0) latestBuckets.push(directList);
          if (latest.length > 0) latestBuckets.push(latest);
          if (pop.length > 0) popularBuckets.push(pop);
        } else {
          failedSources.push('Komiku');
        }
      }

      if (wantShinigami) {
        const sh = shinigamiRes.status === 'fulfilled' ? shinigamiRes.value : [];
        if (sh.length > 0) {
          activeSources.push('Shinigami');
          latestBuckets.push(sh);
        }
      }

      const combinedBuckets =
        sortMode === 'popular' && popularBuckets.length > 0
          ? [...popularBuckets, ...latestBuckets]
          : latestBuckets;

      const latest = interleaveComicCards(combinedBuckets, 60, category, statusFilter, sortMode);
      let popular = interleaveComicCards(popularBuckets, 20, category, statusFilter);
      if (popular.length === 0) {
        popular = latest.slice(0, 12);
      }

      if (latest.length === 0 && popular.length === 0 && !genreSlug && statusFilter === 'Semua') {
        return res.status(502).json({
          error: 'Semua sumber katalog komik sedang sibuk. Silakan klik Muat Ulang.',
        });
      }

      const payload: ComicHomePayload = {
        popular,
        latest,
        page: pageNum,
        hasNextPage: pageNum < 20 && latest.length >= 6,
        activeSources,
        failedSources,
        activeGenre: genreSlug || undefined,
        activeStatus: statusFilter,
        activeSort: sortMode,
      };
      if (latest.length > 0 || popular.length > 0) {
        setCachedComicPayload(cacheKey, payload);
      }
      return res.json(payload);
    } catch {
      return res.status(502).json({ error: 'COMIC_HOME_FAILED' });
    }
  });

  router.get('/search', standardApiLimiter, comicBanGuardMiddleware, async (req, res) => {
    const q = typeof req.query?.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const pageNum = Math.max(1, Math.min(10, Math.floor(Number(req.query?.page) || 1)));
    if (!q) {
      return res.status(400).json({ error: 'Kata kunci pencarian komik wajib diisi.' });
    }

    const cacheKey = `comic:search:${q.toLowerCase()}:${pageNum}`;
    const cached = getCachedComicPayload<ComicSearchPayload>(cacheKey);
    if (cached) return res.json(cached);

    try {
      const encoded = encodeURIComponent(q);
      const [kindoRes, bkRes, komikuRes, directKomikuRes] = await Promise.allSettled([
        fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/komikindo/search/${encoded}`, 8000).then((j) =>
          normalizeSankaKomikindoFeed(j)
        ),
        fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/bacakomik/search/${encoded}`, 8000).then((j) =>
          normalizeSankaBacakomikFeed(j)
        ),
        fetchPublicJsonStrict(`${COMIC_SANKA_BASE}/comic/search?q=${encoded}`, 8000).then((j) =>
          normalizeSankaKomikuFeed(j)
        ),
        fetchPublicHtmlStrict(
          `${KOMIKU_API_BASE}/?post_type=manga&s=${encoded}`,
          8000,
          `${KOMIKU_WEB_BASE}/`
        ).then((f) => (f ? parseDirectKomikuListHtml(f.html) : [])),
      ]);

      const buckets: ComicCardItem[][] = [];
      const activeSources: string[] = [];

      if (kindoRes.status === 'fulfilled' && kindoRes.value.length > 0) {
        activeSources.push('Komikindo');
        buckets.push(kindoRes.value);
      }
      if (bkRes.status === 'fulfilled' && bkRes.value.length > 0) {
        activeSources.push('Bacakomik');
        buckets.push(bkRes.value);
      }
      if (komikuRes.status === 'fulfilled' && komikuRes.value.length > 0) {
        activeSources.push('Komiku');
        buckets.push(komikuRes.value);
      } else if (directKomikuRes.status === 'fulfilled' && directKomikuRes.value.length > 0) {
        activeSources.push('Komiku Mirror');
        buckets.push(directKomikuRes.value);
      }

      const items = interleaveComicCards(buckets, 60);
      const payload: ComicSearchPayload = {
        items,
        query: q,
        page: pageNum,
        hasNextPage: false,
        activeSources,
      };
      if (items.length > 0) {
        setCachedComicPayload(cacheKey, payload);
      }
      return res.json(payload);
    } catch {
      return res.status(502).json({ error: 'COMIC_SEARCH_FAILED' });
    }
  });

  router.get('/series', standardApiLimiter, comicBanGuardMiddleware, async (req, res) => {
    const slug = normalizeComicSlug(req.query?.slug);
    const requestedProvider = normalizeComicProviderParam(req.query?.provider);
    const titleHint = typeof req.query?.title === 'string' ? cleanComicTitle(req.query.title) : '';
    if (!slug) {
      return res.status(400).json({ error: 'Slug komik tidak valid.' });
    }

    const cacheKey = `comic:series:${requestedProvider || 'auto'}:${slug}`;
    const cached = getCachedComicPayload<ComicSeriesDetail>(cacheKey);
    if (cached && cached.chapters.length > 0) return res.json(cached);

    try {
      const baseProviders: ComicProviderId[] = [
        'sanka-komikindo',
        'sanka-bacakomik',
        'sanka-komiku',
        'direct-komikindo',
        'direct-bacakomik',
        'direct-komiku',
      ];
      const providerOrder: ComicProviderId[] = requestedProvider
        ? [requestedProvider, ...baseProviders.filter((p) => p !== requestedProvider)]
        : baseProviders;

      let primary: ComicSeriesDetail | null = null;
      for (const prov of providerOrder) {
        const det = await fetchComicSeriesFromProviderServer(prov, slug);
        if (det && det.chapters.length > 0) {
          primary = det;
          break;
        }
        if (!primary && det) {
          primary = det;
        }
      }

      const effectiveTitle =
        titleHint ||
        primary?.title ||
        (!/^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(slug) ? slug.replace(/-/g, ' ') : '');
      if ((!primary || primary.chapters.length === 0) && effectiveTitle) {
        const buckets = await searchComicAcrossProvidersServer(effectiveTitle);
        const targetKey = normalizeTitleMatchKey(effectiveTitle);
        for (const bucket of buckets) {
          const candidates = bucket
            .filter((c) => {
              const k = normalizeTitleMatchKey(c.title);
              return k && targetKey && (k === targetKey || k.includes(targetKey) || targetKey.includes(k));
            })
            .slice(0, 2);
          const searchList = candidates.length > 0 ? candidates : bucket.slice(0, 1);
          for (const match of searchList) {
            const det = await fetchComicSeriesFromProviderServer(match.provider, match.slug);
            if (det && det.chapters.length > 0) {
              primary = primary ? mergeComicSeriesDetails(det, [primary]) : det;
              break;
            }
          }
          if (primary && primary.chapters.length > 0) break;
        }
      }

      if (!primary) {
        return res.status(404).json({ error: 'Komik tidak ditemukan di seluruh sumber.' });
      }

      const secondaryDetails: ComicSeriesDetail[] = [];
      const altProviders = (['sanka-komikindo', 'sanka-bacakomik', 'sanka-komiku'] as ComicProviderId[])
        .filter((p) => p !== primary!.provider)
        .slice(0, 2);
      const enrichSlugTasks = altProviders.map(async (prov) => {
        const directDet = await fetchComicSeriesFromProviderServer(prov, slug);
        if (directDet && directDet.chapters.length > 0) {
          const keyA = normalizeTitleMatchKey(primary!.title);
          const keyB = normalizeTitleMatchKey(directDet.title);
          if (keyA && keyB && (keyA === keyB || keyA.includes(keyB) || keyB.includes(keyA))) {
            return directDet;
          }
        }
        return null;
      });
      const enrichRes = await Promise.allSettled(enrichSlugTasks);
      for (const r of enrichRes) {
        if (r.status === 'fulfilled' && r.value) {
          secondaryDetails.push(r.value);
        }
      }

      const merged = mergeComicSeriesDetails(primary, secondaryDetails);
      if (merged.chapters.length > 0) {
        setCachedComicPayload(cacheKey, merged);
      }
      return res.json(merged);
    } catch {
      return res.status(502).json({ error: 'COMIC_SERIES_FAILED' });
    }
  });

  router.get('/chapter', standardApiLimiter, comicBanGuardMiddleware, async (req, res) => {
    const chSlug = normalizeComicSlug(req.query?.slug);
    const requestedProvider = normalizeComicProviderParam(req.query?.provider);
    const seriesSlugHint = normalizeComicSlug(req.query?.seriesSlug);
    const seriesTitleHint =
      typeof req.query?.seriesTitle === 'string' ? cleanComicTitle(req.query.seriesTitle) : '';
    const chNumHint = Number(req.query?.chNum || 0) || extractChapterNumeric('', chSlug);

    if (!chSlug) {
      return res.status(400).json({ error: 'Slug chapter komik tidak valid.' });
    }

    const cacheKey = `comic:chapter:${requestedProvider || 'auto'}:${chSlug}`;
    const cached = getCachedComicPayload<ComicChapterData>(cacheKey);
    if (cached && cached.images.length > 0) return res.json(cached);

    try {
      const defaultOrder: ComicProviderId[] = [
        'sanka-komikindo',
        'sanka-bacakomik',
        'sanka-komiku',
        'direct-komikindo',
        'direct-bacakomik',
        'direct-komiku',
      ];
      const order: ComicProviderId[] = requestedProvider
        ? [
            requestedProvider,
            ...(requestedProvider === 'sanka-komiku' ? (['direct-komiku'] as ComicProviderId[]) : []),
            ...(requestedProvider === 'sanka-komikindo' ? (['direct-komikindo'] as ComicProviderId[]) : []),
            ...(requestedProvider === 'sanka-bacakomik' ? (['direct-bacakomik'] as ComicProviderId[]) : []),
            ...defaultOrder.filter((p) => p !== requestedProvider),
          ]
        : defaultOrder;

      let chapterData: ComicChapterData | null = null;
      for (const prov of order) {
        const cand = await fetchComicChapterFromProviderServer(prov, chSlug);
        if (cand && cand.images.length > 0) {
          chapterData = cand;
          break;
        }
      }

      const effectiveSeriesTitle =
        seriesTitleHint ||
        (seriesSlugHint
          ? seriesSlugHint.replace(/-/g, ' ')
          : chSlug.replace(/-chapter-\d+.*$/i, '').replace(/-/g, ' '));
      if (!chapterData && effectiveSeriesTitle && chNumHint > 0) {
        const searchBuckets = await searchComicAcrossProvidersServer(effectiveSeriesTitle);
        const targetKey = normalizeTitleMatchKey(effectiveSeriesTitle);
        for (const bucket of searchBuckets) {
          const match =
            bucket.find((c) => {
              const k = normalizeTitleMatchKey(c.title);
              return k && targetKey && (k === targetKey || k.includes(targetKey) || targetKey.includes(k));
            }) || bucket[0];
          if (!match) continue;
          const det = await fetchComicSeriesFromProviderServer(match.provider, match.slug);
          if (!det) continue;
          const matchedCh = det.chapters.find((c) => Math.abs(c.chapterNumeric - chNumHint) < 0.01);
          if (!matchedCh) continue;
          const cand = await fetchComicChapterFromProviderServer(matchedCh.provider, matchedCh.slug);
          if (cand && cand.images.length > 0) {
            chapterData = {
              ...cand,
              chapters: det.chapters,
              coverUrl: cand.coverUrl || det.coverUrl,
            };
            break;
          }
        }
      }

      if (!chapterData || chapterData.images.length === 0) {
        return res.status(404).json({ error: 'Halaman chapter belum tersedia di seluruh sumber.' });
      }

      const effectiveSeriesSlug = chapterData.seriesSlug || seriesSlugHint;
      if (
        effectiveSeriesSlug &&
        (chapterData.chapters.length === 0 || !chapterData.prevChapterSlug || !chapterData.nextChapterSlug)
      ) {
        const seriesDet = await fetchComicSeriesFromProviderServer(
          chapterData.provider,
          effectiveSeriesSlug
        );
        if (seriesDet && seriesDet.chapters.length > 0) {
          const idx = seriesDet.chapters.findIndex(
            (c) =>
              c.slug === chSlug || (chNumHint > 0 && Math.abs(c.chapterNumeric - chNumHint) < 0.01)
          );
          const nextLink = idx > 0 ? seriesDet.chapters[idx - 1] : undefined;
          const prevLink =
            idx >= 0 && idx + 1 < seriesDet.chapters.length ? seriesDet.chapters[idx + 1] : undefined;
          const mirrors: ComicChapterMirrorInfo[] = [
            {
              provider: chapterData.provider,
              sourceLabel: COMIC_PROVIDER_LABELS[chapterData.provider],
              chapterSlug: chapterData.chapterSlug,
              imageCount: chapterData.images.length,
            },
          ];
          if (idx >= 0 && seriesDet.chapters[idx]?.alternateSources) {
            for (const alt of seriesDet.chapters[idx].alternateSources!) {
              mirrors.push({
                provider: alt.provider,
                sourceLabel: alt.sourceLabel,
                chapterSlug: alt.slug,
                imageCount: 0,
              });
            }
          }
          chapterData = {
            ...chapterData,
            seriesSlug: seriesDet.slug,
            seriesTitle: chapterData.seriesTitle || seriesDet.title,
            coverUrl: chapterData.coverUrl || seriesDet.coverUrl,
            chapters: seriesDet.chapters,
            prevChapterSlug: chapterData.prevChapterSlug || prevLink?.slug || '',
            prevChapterProvider: chapterData.prevChapterProvider || prevLink?.provider,
            nextChapterSlug: chapterData.nextChapterSlug || nextLink?.slug || '',
            nextChapterProvider: chapterData.nextChapterProvider || nextLink?.provider,
            mirrors,
          };
        }
      }

      setCachedComicPayload(cacheKey, chapterData);
      return res.json(chapterData);
    } catch {
      return res.status(502).json({ error: 'COMIC_CHAPTER_FAILED' });
    }
  });

  return router;
}
