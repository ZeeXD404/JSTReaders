import axios from 'axios';
import { registerAllowedImageHost } from '../cache';
import { getActiveSourceConfig, validateExternalApiUrl } from '../config-store';
import type {
  ChapterItem,
  ChapterPagesResponse,
  ComicDetail,
  ComicSummary,
  ComicType,
} from '../types';

function getValidatedBaseUrl(): string {
  const cfg = getActiveSourceConfig();
  const check = validateExternalApiUrl(cfg.customApiUrl);
  if (!check.valid) {
    throw new Error(check.error || 'URL API kustom belum dikonfigurasi oleh Owner.');
  }
  return check.normalized;
}

function proxyImg(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/api/image-proxy')) return url;
  if (/^https?:\/\//i.test(url)) {
    registerAllowedImageHost(url);
    return `/api/image-proxy?url=${encodeURIComponent(url)}&provider=custom`;
  }
  return url;
}

function inferType(raw?: string): ComicType {
  const lower = String(raw || '').toLowerCase();
  if (lower.includes('manhwa')) return 'manhwa';
  if (lower.includes('manhua')) return 'manhua';
  if (lower.includes('manga')) return 'manga';
  return 'manga';
}

function pickArray(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.comics)) return payload.comics;
  if (Array.isArray(payload?.manga)) return payload.manga;
  return [];
}

function mapRawToSummary(item: any): ComicSummary | null {
  const title = String(item.title || item.name || '').trim();
  const rawId = String(item.slug || item.id || item.manga_id || item.endpoint || '')
    .replace(/^custom:/, '')
    .replace(/^\/+|\/+$/g, '')
    .trim();
  if (!title || !rawId) return null;

  const coverRaw = String(
    item.coverUrl || item.cover || item.thumbnail || item.image || item.cover_image_url || ''
  ).trim();

  const chLabel = item.latestChapter || item.chapter || item.last_chapter;
  return {
    id: `custom:${rawId}`,
    rawId,
    provider: 'custom',
    title,
    coverUrl: proxyImg(coverRaw),
    type: inferType(item.type || item.format || item.country_id),
    genres: Array.isArray(item.genres)
      ? item.genres.map((g: any) => (typeof g === 'string' ? g : g?.name)).filter(Boolean)
      : [],
    status: item.status || 'Berlangsung',
    latestChapter: chLabel ? String(chLabel) : undefined,
    description: item.description || item.synopsis || item.sinopsis || undefined,
  };
}

async function tryGetJson(candidates: string[]): Promise<any> {
  let lastErr: any = null;
  for (const url of candidates) {
    try {
      const res = await axios.get(url, {
        timeout: 10000,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'JST-Readers/1.0',
        },
      });
      if (res.data) return res.data;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('API kustom tidak merespons.');
}

export async function getCustomCatalog(options: {
  sort: 'popular' | 'latest' | 'colored';
  type: ComicType | 'all';
  page: number;
}): Promise<ComicSummary[]> {
  const base = getValidatedBaseUrl();
  const typeSeg = options.type === 'all' ? 'manga' : options.type;
  const candidates =
    options.sort === 'latest'
      ? [
          `${base}/api/comics?sort=latest&type=${options.type}&page=${options.page}`,
          `${base}/terbaru?page=${options.page}`,
          `${base}/latest?page=${options.page}`,
          `${base}/komik-populer/${typeSeg}?page=${options.page}`,
          `${base}/v1/manga/list?sort=latest&page=${options.page}`,
          base,
        ]
      : [
          `${base}/api/comics?sort=${options.sort}&type=${options.type}&page=${options.page}`,
          `${base}/komik-populer/${typeSeg}?page=${options.page}`,
          `${base}/popular?page=${options.page}`,
          `${base}/v1/manga/list?sort=popularity&page=${options.page}`,
          base,
        ];

  const payload = await tryGetJson(candidates);
  const rows = pickArray(payload);
  const items = rows.map(mapRawToSummary).filter((x): x is ComicSummary => Boolean(x));
  if (!items.length) {
    throw new Error('Katalog API kustom kosong atau format endpoint tidak cocok.');
  }
  return items;
}

export async function searchCustomComics(keyword: string): Promise<ComicSummary[]> {
  const base = getValidatedBaseUrl();
  const q = encodeURIComponent(keyword);
  const payload = await tryGetJson([
    `${base}/api/search?q=${q}`,
    `${base}/search?q=${q}`,
    `${base}/cari?q=${q}`,
    `${base}/v1/manga/list?q=${q}`,
  ]);
  const rows = pickArray(payload);
  return rows.map(mapRawToSummary).filter((x): x is ComicSummary => Boolean(x));
}

export async function getCustomComicDetail(rawId: string): Promise<ComicDetail> {
  const base = getValidatedBaseUrl();
  const clean = encodeURIComponent(rawId.replace(/^custom:/, ''));
  const payload = await tryGetJson([
    `${base}/api/comics/${clean}`,
    `${base}/komik/${clean}`,
    `${base}/manga/${clean}`,
    `${base}/detail/${clean}`,
    `${base}/v1/manga/detail/${clean}`,
  ]);

  const d = payload?.data || payload;
  const title = String(d?.title || d?.name || rawId).trim();
  const rawChapters = Array.isArray(d?.chapters)
    ? d.chapters
    : Array.isArray(d?.chapter_list)
    ? d.chapter_list
    : [];

  const chapters: ChapterItem[] = rawChapters.map((c: any, idx: number) => {
    const numStr = String(c.number || c.chapter_number || c.chapter || idx + 1);
    const chRawId = String(c.id || c.slug || c.endpoint || `${rawId}__${numStr}`)
      .replace(/^custom:/, '');
    return {
      id: `custom:${chRawId}`,
      rawId: chRawId,
      provider: 'custom' as const,
      number: numStr,
      numericOrder: parseFloat(numStr) || idx + 1,
      title: String(c.title || `Chapter ${numStr}`),
      uploadedAt: c.uploadedAt || c.release_date || undefined,
      scanlator: 'Tim JST Readers',
    };
  });

  chapters.sort((a, b) => b.numericOrder - a.numericOrder);

  return {
    id: `custom:${rawId}`,
    rawId,
    provider: 'custom',
    title,
    coverUrl: proxyImg(d?.coverUrl || d?.cover || d?.thumbnail || d?.cover_image_url || ''),
    type: inferType(d?.type || d?.format),
    genres: Array.isArray(d?.genres)
      ? d.genres.map((g: any) => (typeof g === 'string' ? g : g?.name)).filter(Boolean)
      : [],
    status: d?.status || 'Berlangsung',
    author: d?.author || 'Tidak Diketahui',
    description: d?.description || d?.synopsis || d?.sinopsis || '',
    chapters,
  };
}

export async function getCustomChapterPages(rawChapterId: string): Promise<ChapterPagesResponse> {
  const base = getValidatedBaseUrl();
  const clean = rawChapterId.replace(/^custom:/, '');
  const parts = clean.split('__');
  const slugPart = encodeURIComponent(parts[0] || clean);
  const chPart = encodeURIComponent(parts[1] || '1');

  const payload = await tryGetJson([
    `${base}/api/chapters/${encodeURIComponent(clean)}`,
    `${base}/baca-chapter/${slugPart}/${chPart}`,
    `${base}/chapter/${encodeURIComponent(clean)}`,
    `${base}/v1/chapter/detail/${encodeURIComponent(clean)}`,
  ]);

  const d = payload?.data || payload;
  const rawPages: string[] = Array.isArray(d?.pages)
    ? d.pages.map((p: any) => (typeof p === 'string' ? p : p?.url || p?.image)).filter(Boolean)
    : Array.isArray(d?.images)
    ? d.images.filter(Boolean)
    : [];

  if (!rawPages.length) {
    throw new Error('Halaman chapter dari API kustom tidak tersedia.');
  }

  return {
    chapterId: `custom:${clean}`,
    provider: 'custom',
    comicTitle: String(d?.comicTitle || d?.manga_title || parts[0] || 'Komik'),
    comicId: `custom:${d?.comicId || parts[0] || ''}`,
    chapterNumber: String(d?.chapterNumber || d?.chapter_number || chPart),
    chapterTitle: String(d?.chapterTitle || `Chapter ${chPart}`),
    pages: rawPages.map((url, index) => ({
      index,
      url: proxyImg(url),
    })),
    prevChapterId: d?.prevChapterId ? `custom:${String(d.prevChapterId).replace(/^custom:/, '')}` : null,
    nextChapterId: d?.nextChapterId ? `custom:${String(d.nextChapterId).replace(/^custom:/, '')}` : null,
  };
}
