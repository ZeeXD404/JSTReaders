import https from 'https';
import axios from 'axios';
import {
  apiCache,
  getAllProviderHealth,
  isDynamicHostAllowed,
  isProviderAvailable,
  recordProviderFailure,
  recordProviderSuccess,
} from './cache';
import { getActiveSourceConfig, isPrivateOrLoopbackHost } from './config-store';
import {
  getAquaReaderCatalog,
  getAquaReaderChapterPages,
  getAquaReaderDetail,
  searchAquaReader,
} from './providers/aquareader';
import {
  getCustomCatalog,
  getCustomChapterPages,
  getCustomComicDetail,
  searchCustomComics,
} from './providers/custom';
import {
  getKomikuCatalog,
  getKomikuChapterPages,
  getKomikuDetail,
  komikuHeaders,
  komikuHttpsAgent,
  searchKomiku,
} from './providers/komiku';
import {
  getMangaDexCatalog,
  getMangaDexChapterPages,
  getMangaDexDetail,
  searchMangaDex,
} from './providers/mangadex';
import {
  getShinigamiCatalog,
  getShinigamiChapterPages,
  getShinigamiDetail,
  searchShinigami,
} from './providers/shinigami';
import type {
  ChapterItem,
  ChapterPagesResponse,
  ComicDetail,
  ComicSummary,
  ComicType,
  ProviderId,
  ProviderSelection,
} from './types';

const STATIC_ALLOWED_IMAGE_HOSTS = [
  /(^|\.)komiku\.(org|to|id|me|co)$/i,
  /(^|\.)mangadex\.(org|network)$/i,
  /(^|\.)shngm\.(id|io)$/i,
  /(^|\.)shinigami\.asia$/i,
  /(^|\.)aquareader\.net$/i,
  /(^|\.)wp\.com$/i,
];

export function isAllowedImageTarget(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      return null;
    }
    const matchesStatic = STATIC_ALLOWED_IMAGE_HOSTS.some((re) =>
      re.test(parsed.hostname)
    );
    if (matchesStatic || isDynamicHostAllowed(parsed.hostname)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function getProviderReferer(provider: string, targetHost: string): string {
  if (provider === 'shinigami' || targetHost.includes('shngm')) {
    return 'https://app.shinigami.asia/';
  }
  if (provider === 'aquareader' || targetHost.includes('aquareader')) {
    return 'https://aquareader.net/';
  }
  if (provider === 'mangadex' || targetHost.includes('mangadex')) {
    return 'https://mangadex.org/';
  }
  if (provider === 'custom') {
    const customUrl = getActiveSourceConfig().customApiUrl;
    if (customUrl) return `${customUrl}/`;
  }
  return 'https://komiku.org/';
}

const genericHttpsAgent = new https.Agent({ keepAlive: true });

export async function streamProxiedImage(
  rawUrl: string,
  provider: string
): Promise<{ contentType: string; buffer: Buffer }> {
  let normalizedUrl = rawUrl.trim();
  normalizedUrl = normalizedUrl.replace(/thumbnail\.komiku\.to/gi, 'thumbnail.komiku.org');

  const validated = isAllowedImageTarget(normalizedUrl);
  if (!validated) {
    throw new Error('Domain gambar tidak diizinkan oleh kebijakan keamanan proxy.');
  }

  const isMangaDexHost =
    provider === 'mangadex' ||
    validated.hostname.includes('mangadex.org') ||
    validated.hostname.includes('mangadex.network');

  const agent = validated.hostname.includes('komiku')
    ? komikuHttpsAgent
    : genericHttpsAgent;

  const fetchOnce = async (target: string) => {
    const headers: Record<string, string> = isMangaDexHost
      ? {
          'User-Agent': 'JST-Readers/1.0 (https://github.com/komikku-app/komikku)',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        }
      : {
          ...komikuHeaders,
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          Referer: getProviderReferer(provider, validated.hostname),
        };

    const response = await axios.get<ArrayBuffer>(target, {
      httpsAgent: agent,
      responseType: 'arraybuffer',
      timeout: 15000,
      headers,
    });
    const ct = String(response.headers['content-type'] || 'image/jpeg');
    if (ct.includes('text/html')) {
      throw new Error('Upstream returned HTML instead of image');
    }
    return {
      contentType: ct,
      buffer: Buffer.from(response.data),
    };
  };

  try {
    return await fetchOnce(validated.toString());
  } catch (err) {
    if (validated.hostname === 'cdn.komiku.org') {
      const mirror = validated.toString().replace('cdn.komiku.org', 'img.komiku.org');
      if (isAllowedImageTarget(mirror)) {
        return await fetchOnce(mirror);
      }
    }
    throw err;
  }
}

async function runWithTelemetry<T>(
  id: ProviderId,
  fn: () => Promise<T>
): Promise<T> {
  const start = Date.now();
  try {
    const result = await fn();
    recordProviderSuccess(id, Date.now() - start);
    return result;
  } catch (err: any) {
    recordProviderFailure(id, err?.message || 'Unknown error');
    throw err;
  }
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function deduplicateComics(list: ComicSummary[]): ComicSummary[] {
  const seen = new Set<string>();
  const out: ComicSummary[] = [];
  for (const item of list) {
    const cleanTitle = (item.title || '').trim();
    const key = normalizeTitleKey(cleanTitle);
    if (!key || cleanTitle.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function buildFallbackSynopsis(detail: {
  title: string;
  type: ComicType;
  genres: string[];
  status?: string;
}): string {
  const typeLabel =
    detail.type === 'manhwa'
      ? 'Manhwa'
      : detail.type === 'manhua'
      ? 'Manhua'
      : 'Manga';
  const genreStr = detail.genres.length
    ? ` yang mengangkat tema ${detail.genres.slice(0, 4).join(', ')}`
    : '';
  const statusStr = detail.status
    ? ` Seri ini berstatus ${detail.status.toLowerCase()} dan tersedia lengkap dalam terjemahan Bahasa Indonesia.`
    : ' Tersedia dalam terjemahan Bahasa Indonesia dengan pembaruan chapter berkala.';
  return `${detail.title} adalah serial ${typeLabel}${genreStr}.${statusStr}`;
}

export async function getUnifiedCatalog(options: {
  sort: 'popular' | 'latest' | 'colored';
  type: ComicType | 'all';
  page: number;
}): Promise<{ items: ComicSummary[] }> {
  const sourceCfg = getActiveSourceConfig();
  const provider: ProviderSelection = sourceCfg.activeProvider || 'auto';
  const { sort, type, page } = options;

  const cacheKey = `catalog:${provider}:${sourceCfg.customApiUrl}:${sort}:${type}:${page}`;
  const cached = apiCache.get<{ items: ComicSummary[] }>(cacheKey);
  if (cached) return cached;

  const tryProvider = async (pid: ProviderId): Promise<ComicSummary[]> => {
    switch (pid) {
      case 'komiku':
        return runWithTelemetry('komiku', () => getKomikuCatalog({ sort, type, page }));
      case 'mangadex':
        return runWithTelemetry('mangadex', () => getMangaDexCatalog({ sort, type, page }));
      case 'shinigami':
        return runWithTelemetry('shinigami', () => getShinigamiCatalog({ sort, page }));
      case 'aquareader':
        return runWithTelemetry('aquareader', () => getAquaReaderCatalog(page));
      case 'custom':
        return runWithTelemetry('custom', () => getCustomCatalog({ sort, type, page }));
    }
  };

  if (provider !== 'auto') {
    try {
      const rawItems = await tryProvider(provider);
      const items = deduplicateComics(rawItems);
      const result = { items };
      if (items.length > 0) apiCache.set(cacheKey, result, 180_000);
      return result;
    } catch {
      // Multi-fallback if owner-picked provider temporarily fails
      for (const backup of ['komiku', 'mangadex', 'shinigami', 'aquareader'] as ProviderId[]) {
        if (backup === provider) continue;
        try {
          const items = deduplicateComics(await tryProvider(backup));
          if (items.length > 0) {
            const result = { items };
            apiCache.set(cacheKey, result, 120_000);
            return result;
          }
        } catch {
          // try next
        }
      }
      throw new Error('Katalog komik sedang tidak tersedia sementara.');
    }
  }

  // Auto multi-fallback mode
  const merged: ComicSummary[] = [];
  const tasks: Promise<void>[] = [];

  if (isProviderAvailable('komiku')) {
    tasks.push(
      tryProvider('komiku')
        .then((res) => {
          if (res.length) merged.push(...res);
        })
        .catch(() => {})
    );
  }

  if (isProviderAvailable('mangadex')) {
    tasks.push(
      tryProvider('mangadex')
        .then((res) => {
          if (res.length) merged.push(...res);
        })
        .catch(() => {})
    );
  }

  await Promise.all(tasks);

  if (merged.length === 0) {
    const backupOrder: ProviderId[] = ['mangadex', 'komiku', 'shinigami', 'aquareader'];
    for (const pid of backupOrder) {
      try {
        const res = await tryProvider(pid);
        if (res.length) {
          merged.push(...res);
          break;
        }
      } catch {
        // continue
      }
    }
  }

  const items = deduplicateComics(merged);
  const result = { items };
  if (items.length > 0) {
    apiCache.set(cacheKey, result, 180_000);
  }
  return result;
}

export async function searchUnifiedComics(options: {
  q: string;
  type: ComicType | 'all';
}): Promise<{ items: ComicSummary[] }> {
  const sourceCfg = getActiveSourceConfig();
  const provider: ProviderSelection = sourceCfg.activeProvider || 'auto';
  const { q, type } = options;

  const cacheKey = `search:${provider}:${sourceCfg.customApiUrl}:${type}:${q.toLowerCase().trim()}`;
  const cached = apiCache.get<{ items: ComicSummary[] }>(cacheKey);
  if (cached) return cached;

  const combined: ComicSummary[] = [];

  const fnMap: Record<ProviderId, () => Promise<ComicSummary[]>> = {
    komiku: () => searchKomiku(q),
    mangadex: () => searchMangaDex(q, type),
    shinigami: () => searchShinigami(q),
    aquareader: () => searchAquaReader(q),
    custom: () => searchCustomComics(q),
  };

  if (provider === 'auto') {
    const tasks: Promise<void>[] = [];
    if (isProviderAvailable('komiku')) {
      tasks.push(
        runWithTelemetry('komiku', fnMap.komiku)
          .then((res) => {
            if (res.length) combined.push(...res);
          })
          .catch(() => {})
      );
    }
    if (isProviderAvailable('mangadex')) {
      tasks.push(
        runWithTelemetry('mangadex', fnMap.mangadex)
          .then((res) => {
            if (res.length) combined.push(...res);
          })
          .catch(() => {})
      );
    }
    await Promise.all(tasks);

    if (combined.length === 0) {
      for (const pid of ['shinigami', 'aquareader'] as ProviderId[]) {
        try {
          const res = await runWithTelemetry(pid, fnMap[pid]);
          if (res.length) {
            combined.push(...res);
            break;
          }
        } catch {
          // continue
        }
      }
    }
  } else {
    try {
      const res = await runWithTelemetry(provider, fnMap[provider]);
      combined.push(...res);
    } catch {
      const fallback = await runWithTelemetry('mangadex', fnMap.mangadex).catch(() => []);
      combined.push(...fallback);
    }
  }

  let items = deduplicateComics(combined);
  if (type !== 'all' && type !== 'unknown') {
    const typed = items.filter((item) => item.type === type);
    if (typed.length) items = typed;
  }

  const result = { items };
  if (items.length > 0) {
    apiCache.set(cacheKey, result, 120_000);
  }
  return result;
}

function parseCompoundId(compoundId: string): { provider: ProviderId; rawId: string } {
  const idx = compoundId.indexOf(':');
  if (idx === -1) {
    return { provider: 'komiku', rawId: compoundId };
  }
  const prefix = compoundId.slice(0, idx) as ProviderId;
  const rawId = compoundId.slice(idx + 1);
  if (['komiku', 'mangadex', 'shinigami', 'aquareader', 'custom'].includes(prefix)) {
    return { provider: prefix, rawId };
  }
  return { provider: 'komiku', rawId: compoundId };
}

function mergeChaptersByNumber(
  primary: ChapterItem[],
  secondary: ChapterItem[]
): { chapters: ChapterItem[]; addedFromSecondary: boolean } {
  const existingNums = new Set(primary.map((c) => String(c.numericOrder)));
  const merged = [...primary];
  let added = false;

  for (const ch of secondary) {
    const key = String(ch.numericOrder);
    if (!existingNums.has(key)) {
      existingNums.add(key);
      merged.push(ch);
      added = true;
    }
  }

  merged.sort((a, b) => b.numericOrder - a.numericOrder);
  return { chapters: merged, addedFromSecondary: added };
}

async function fetchDetailByProvider(provider: ProviderId, rawId: string): Promise<ComicDetail> {
  switch (provider) {
    case 'komiku':
      return runWithTelemetry('komiku', () => getKomikuDetail(rawId));
    case 'mangadex':
      return runWithTelemetry('mangadex', () => getMangaDexDetail(rawId));
    case 'shinigami':
      return runWithTelemetry('shinigami', () => getShinigamiDetail(rawId));
    case 'aquareader':
      return runWithTelemetry('aquareader', () => getAquaReaderDetail(rawId));
    case 'custom':
      return runWithTelemetry('custom', () => getCustomComicDetail(rawId));
  }
}

async function searchBackupMatches(pid: ProviderId, title: string): Promise<ComicSummary[]> {
  switch (pid) {
    case 'komiku':
      return searchKomiku(title);
    case 'mangadex':
      return searchMangaDex(title, 'all');
    case 'shinigami':
      return searchShinigami(title);
    case 'aquareader':
      return searchAquaReader(title);
    case 'custom':
      return searchCustomComics(title);
  }
}

function needsSynopsis(desc?: string): boolean {
  const clean = (desc || '').trim();
  if (!clean) return true;
  if (/^belum ada sinopsis/i.test(clean)) return true;
  if (clean.length < 25) return true;
  return false;
}

export async function getUnifiedComicDetail(
  compoundId: string,
  mergeBackup = true
): Promise<ComicDetail> {
  const cacheKey = `detail:${compoundId}:${mergeBackup}`;
  const cached = apiCache.get<ComicDetail>(cacheKey);
  if (cached) return cached;

  const { provider, rawId } = parseCompoundId(compoundId);
  const detail = await fetchDetailByProvider(provider, rawId);

  // Always clean scanlator labels before returning
  detail.chapters = detail.chapters.map((ch) => ({
    ...ch,
    scanlator:
      ch.scanlator && /komiku|mangadex|shinigami|aquareader|komunitas/i.test(ch.scanlator)
        ? 'Tim JST Readers'
        : ch.scanlator || 'Tim JST Readers',
  }));

  // Multi-provider patching to guarantee full chapters & full synopsis
  if (mergeBackup && detail.title) {
    const backupCandidates: ProviderId[] = (
      ['komiku', 'mangadex', 'shinigami', 'aquareader'] as ProviderId[]
    ).filter((p) => p !== provider && isProviderAvailable(p));

    const normTarget = normalizeTitleKey(detail.title);
    const normAlt = detail.alternativeTitle
      ? normalizeTitleKey(detail.alternativeTitle)
      : '';

    for (const backupProvider of backupCandidates) {
      // Stop searching once we have both chapters and a proper synopsis
      if (detail.chapters.length > 0 && !needsSynopsis(detail.description)) {
        // Still try primary Komiku <-> MangaDex merge once if primary had < 5 chapters
        if (detail.chapters.length >= 5) break;
      }

      try {
        let matches = await searchBackupMatches(backupProvider, detail.title);
        if (!matches.length && detail.alternativeTitle) {
          matches = await searchBackupMatches(backupProvider, detail.alternativeTitle);
        }
        if (!matches.length) continue;

        const bestMatch =
          matches.find((m) => {
            const k = normalizeTitleKey(m.title);
            return (
              k === normTarget ||
              k.includes(normTarget) ||
              normTarget.includes(k) ||
              (normAlt && (k.includes(normAlt) || normAlt.includes(k)))
            );
          }) || (detail.chapters.length === 0 ? matches[0] : undefined);

        if (!bestMatch) continue;

        const backupDetail = await fetchDetailByProvider(backupProvider, bestMatch.rawId);
        const cleanedBackupChapters = backupDetail.chapters.map((ch) => ({
          ...ch,
          scanlator: 'Tim JST Readers',
        }));

        const { chapters } = mergeChaptersByNumber(
          detail.chapters,
          cleanedBackupChapters
        );
        detail.chapters = chapters;

        if (needsSynopsis(detail.description) && !needsSynopsis(backupDetail.description)) {
          detail.description = backupDetail.description;
        }
        if (!detail.coverUrl && backupDetail.coverUrl) {
          detail.coverUrl = backupDetail.coverUrl;
        }
        if (!detail.fallbackCoverUrl && backupDetail.coverUrl) {
          detail.fallbackCoverUrl = backupDetail.coverUrl;
        }
        if ((!detail.genres || detail.genres.length === 0) && backupDetail.genres.length > 0) {
          detail.genres = backupDetail.genres;
        }
        if ((!detail.author || detail.author === 'Tidak Diketahui') && backupDetail.author) {
          detail.author = backupDetail.author;
        }
      } catch {
        // Non-fatal: continue trying next provider
      }
    }
  }

  // Guaranteed non-empty Indonesian synopsis fallback
  if (needsSynopsis(detail.description)) {
    detail.description = buildFallbackSynopsis({
      title: detail.title,
      type: detail.type,
      genres: detail.genres || [],
      status: detail.status,
    });
  }

  // Strip internal source attribution field from public detail response
  delete detail.mergedProviders;

  apiCache.set(cacheKey, detail, 300_000);
  return detail;
}

export async function getUnifiedChapterPages(
  compoundChapterId: string
): Promise<ChapterPagesResponse> {
  const { provider, rawId } = parseCompoundId(compoundChapterId);
  const cacheKey = `chapter:${compoundChapterId}`;
  const cached = apiCache.get<ChapterPagesResponse>(cacheKey);

  if (cached && (!cached.expiresAt || Date.now() < cached.expiresAt - 60_000)) {
    return cached;
  }

  let data: ChapterPagesResponse;
  switch (provider) {
    case 'komiku':
      data = await runWithTelemetry('komiku', () => getKomikuChapterPages(rawId));
      break;
    case 'mangadex':
      data = await runWithTelemetry('mangadex', () => getMangaDexChapterPages(rawId));
      break;
    case 'shinigami':
      data = await runWithTelemetry('shinigami', () => getShinigamiChapterPages(rawId));
      break;
    case 'aquareader':
      data = await runWithTelemetry('aquareader', () => getAquaReaderChapterPages(rawId));
      break;
    case 'custom':
      data = await runWithTelemetry('custom', () => getCustomChapterPages(rawId));
      break;
  }

  const ttl = provider === 'mangadex' ? 600_000 : 900_000;
  apiCache.set(cacheKey, data, ttl);
  return data;
}

export function getGatewayHealth() {
  return getAllProviderHealth();
}
