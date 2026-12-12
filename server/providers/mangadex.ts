import axios from 'axios';
import { registerAllowedImageHost } from '../cache';
import type {
  ChapterItem,
  ChapterPagesResponse,
  ComicDetail,
  ComicSummary,
  ComicType,
} from '../types';

const API_BASE_URL = 'https://api.mangadex.org';
const COVER_BASE_URL = 'https://uploads.mangadex.org/covers';

let lastRequestTime = 0;
const MIN_INTERVAL_MS = 210;

async function mdRequest<T = any>(endpoint: string, params: Record<string, any> = {}): Promise<T> {
  const now = Date.now();
  const wait = MIN_INTERVAL_MS - (now - lastRequestTime);
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait));
  }
  lastRequestTime = Date.now();

  const searchParams = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      for (const item of val) {
        searchParams.append(key, String(item));
      }
    } else {
      searchParams.append(key, String(val));
    }
  }

  const queryStr = searchParams.toString();
  const url = `${API_BASE_URL}${endpoint}${queryStr ? `?${queryStr}` : ''}`;

  const res = await axios.get<T>(url, {
    headers: {
      'User-Agent': 'JST-Readers/1.0 (https://github.com/komikku-app/komikku)',
      Accept: 'application/json',
    },
    timeout: 15000,
  });

  return res.data;
}

function mapOriginalLangToType(lang?: string): ComicType {
  if (lang === 'ko') return 'manhwa';
  if (lang === 'zh' || lang === 'zh-hk') return 'manhua';
  if (lang === 'ja') return 'manga';
  return 'manga';
}

function mapTypeToOriginalLangs(type?: ComicType | 'all'): string[] | undefined {
  if (type === 'manhwa') return ['ko'];
  if (type === 'manhua') return ['zh', 'zh-hk'];
  if (type === 'manga') return ['ja'];
  return undefined;
}

function getLocalizedTitle(attr: any): string {
  if (!attr?.title) return 'Tanpa Judul';
  const t = attr.title;
  const altId = Array.isArray(attr.altTitles)
    ? attr.altTitles.find((a: any) => a.id)?.id
    : undefined;
  return altId || t.id || t.en || t['ja-ro'] || t.ko || Object.values(t)[0] || 'Tanpa Judul';
}

function getLocalizedDescription(attr: any): string {
  const desc = attr?.description;
  if (!desc) return '';
  return desc.id || desc.en || Object.values(desc)[0] || '';
}

function proxyImg(url: string): string {
  if (!url) return '';
  return `/api/image-proxy?url=${encodeURIComponent(url)}&provider=mangadex`;
}

function extractCoverUrls(manga: any): { main: string; fallback?: string } {
  const coverArt = manga.relationships?.find((r: any) => r.type === 'cover_art');
  const fileName = coverArt?.attributes?.fileName;
  if (!fileName) return { main: '' };
  const raw512 = `${COVER_BASE_URL}/${manga.id}/${fileName}.512.jpg`;
  const rawOrig = `${COVER_BASE_URL}/${manga.id}/${fileName}`;
  return {
    main: proxyImg(raw512),
    fallback: proxyImg(rawOrig),
  };
}

function extractGenres(attr: any): string[] {
  if (!Array.isArray(attr?.tags)) return [];
  return attr.tags
    .filter((t: any) => t.attributes?.group === 'genre' || t.attributes?.group === 'theme')
    .slice(0, 6)
    .map((t: any) => t.attributes?.name?.id || t.attributes?.name?.en)
    .filter(Boolean);
}

function mapStatusId(status?: string): string {
  switch (status) {
    case 'ongoing':
      return 'Berlangsung';
    case 'completed':
      return 'Tamat';
    case 'hiatus':
      return 'Hiatus';
    case 'cancelled':
      return 'Dibatalkan';
    default:
      return 'Berlangsung';
  }
}

function mapMangaToSummary(manga: any): ComicSummary {
  const attr = manga.attributes || {};
  const covers = extractCoverUrls(manga);
  return {
    id: `mangadex:${manga.id}`,
    rawId: manga.id,
    provider: 'mangadex',
    title: getLocalizedTitle(attr),
    coverUrl: covers.main,
    fallbackCoverUrl: covers.fallback,
    type: mapOriginalLangToType(attr.originalLanguage),
    genres: extractGenres(attr),
    status: mapStatusId(attr.status),
    latestChapter: attr.lastChapter ? `Ch. ${attr.lastChapter}` : undefined,
    latestChapterNumber: attr.lastChapter || undefined,
    updatedAt: attr.updatedAt ? new Date(attr.updatedAt).toLocaleDateString('id-ID') : undefined,
    description: getLocalizedDescription(attr),
  };
}

export async function getMangaDexCatalog(options: {
  sort?: 'popular' | 'latest' | 'colored';
  type?: ComicType | 'all';
  page?: number;
  limit?: number;
}): Promise<ComicSummary[]> {
  const { sort = 'popular', type = 'all', page = 1, limit = 24 } = options;
  const offset = Math.max(0, (page - 1) * limit);

  const params: Record<string, any> = {
    limit,
    offset,
    'availableTranslatedLanguage[]': ['id'],
    'includes[]': ['cover_art'],
    'contentRating[]': ['safe', 'suggestive'],
    hasAvailableChapters: 'true',
  };

  const origLangs = mapTypeToOriginalLangs(type);
  if (origLangs) {
    params['originalLanguage[]'] = origLangs;
  }

  if (sort === 'latest') {
    params['order[latestUploadedChapter]'] = 'desc';
  } else {
    params['order[latestUploadedChapter]'] = 'desc';
    params['order[followedCount]'] = 'desc';
  }

  const data = await mdRequest('/manga', params);
  return (data.data || []).map(mapMangaToSummary);
}

export async function searchMangaDex(
  keyword: string,
  type: ComicType | 'all' = 'all'
): Promise<ComicSummary[]> {
  const params: Record<string, any> = {
    title: keyword,
    limit: 24,
    'availableTranslatedLanguage[]': ['id'],
    'includes[]': ['cover_art'],
    'contentRating[]': ['safe', 'suggestive'],
    'order[relevance]': 'desc',
  };

  const origLangs = mapTypeToOriginalLangs(type);
  if (origLangs) {
    params['originalLanguage[]'] = origLangs;
  }

  const data = await mdRequest('/manga', params);
  return (data.data || []).map(mapMangaToSummary);
}

export async function getMangaDexDetail(mangaId: string): Promise<ComicDetail> {
  const cleanId = mangaId.replace(/^mangadex:/, '');

  const [mangaRes, feedRes] = await Promise.all([
    mdRequest(`/manga/${cleanId}`, {
      'includes[]': ['cover_art', 'author', 'artist'],
    }),
    mdRequest(`/manga/${cleanId}/feed`, {
      'translatedLanguage[]': ['id'],
      'order[chapter]': 'desc',
      limit: 500,
      'includes[]': ['scanlation_group'],
      'contentRating[]': ['safe', 'suggestive', 'erotica'],
    }),
  ]);

  const manga = mangaRes.data;
  const base = mapMangaToSummary(manga);
  const authorRel = manga.relationships?.find((r: any) => r.type === 'author');
  const artistRel = manga.relationships?.find((r: any) => r.type === 'artist');
  const altEn = Array.isArray(manga.attributes?.altTitles)
    ? manga.attributes.altTitles.find((a: any) => a.en)?.en ||
      manga.attributes.title?.en ||
      manga.attributes.title?.['ja-ro']
    : undefined;

  const chapters: ChapterItem[] = (feedRes.data || [])
    .filter((ch: any) => !ch.attributes?.externalUrl) // skip locked external links
    .map((ch: any) => {
      const attr = ch.attributes || {};
      const chNum = attr.chapter || '0';
      const group = ch.relationships?.find((r: any) => r.type === 'scanlation_group');
      return {
        id: `mangadex:${ch.id}`,
        rawId: ch.id,
        provider: 'mangadex' as const,
        number: chNum,
        numericOrder: parseFloat(chNum) || 0,
        title: attr.title ? `Ch. ${chNum} · ${attr.title}` : `Chapter ${chNum}`,
        uploadedAt: attr.publishAt
          ? new Date(attr.publishAt).toLocaleDateString('id-ID')
          : undefined,
        scanlator: group?.attributes?.name || 'Tim JST Readers',
        pagesCount: attr.pages || undefined,
      };
    });

  chapters.sort((a, b) => b.numericOrder - a.numericOrder);

  return {
    ...base,
    alternativeTitle: altEn || undefined,
    author: authorRel?.attributes?.name || 'Tidak Diketahui',
    artist: artistRel?.attributes?.name || undefined,
    chapters,
  };
}

export async function getMangaDexChapterPages(
  chapterId: string
): Promise<ChapterPagesResponse> {
  const cleanId = chapterId.replace(/^mangadex:/, '');

  const [chapterMetaRes, atHomeRes] = await Promise.all([
    mdRequest(`/chapter/${cleanId}`, { 'includes[]': ['manga'] }),
    mdRequest(`/at-home/server/${cleanId}`),
  ]);

  const chData = chapterMetaRes.data;
  const mangaRel = chData?.relationships?.find((r: any) => r.type === 'manga');
  const mangaId = mangaRel?.id || '';
  const comicTitle = mangaRel ? getLocalizedTitle(mangaRel.attributes) : 'Komik';
  const chNum = chData?.attributes?.chapter || '1';
  const chTitle = chData?.attributes?.title
    ? `Ch. ${chNum} · ${chData.attributes.title}`
    : `Chapter ${chNum}`;

  const baseUrl: string = atHomeRes.baseUrl;
  const hash: string = atHomeRes.chapter?.hash || '';
  const dataFiles: string[] = atHomeRes.chapter?.data || [];
  const dataSaverFiles: string[] = atHomeRes.chapter?.dataSaver || [];

  registerAllowedImageHost(baseUrl);

  const pages = dataFiles.map((file, index) => {
    const rawMain = `${baseUrl}/data/${hash}/${file}`;
    const saverFile = dataSaverFiles[index] || file;
    const rawSaver = `${baseUrl}/data-saver/${hash}/${saverFile}`;
    return {
      index,
      url: proxyImg(rawMain),
      fallbackUrl: proxyImg(rawSaver),
      dataSaverUrl: proxyImg(rawSaver),
    };
  });

  // Resolve prev / next chapter IDs in Indonesian feed
  let prevChapterId: string | null = null;
  let nextChapterId: string | null = null;
  if (mangaId) {
    try {
      const feedRes = await mdRequest(`/manga/${mangaId}/feed`, {
        'translatedLanguage[]': ['id'],
        'order[chapter]': 'asc',
        limit: 500,
      });
      const usable = (feedRes.data || []).filter((c: any) => !c.attributes?.externalUrl);
      const idx = usable.findIndex((c: any) => c.id === cleanId);
      if (idx > 0) prevChapterId = `mangadex:${usable[idx - 1].id}`;
      if (idx >= 0 && idx < usable.length - 1) {
        nextChapterId = `mangadex:${usable[idx + 1].id}`;
      }
    } catch {
      // non-fatal navigation lookup
    }
  }

  return {
    chapterId: `mangadex:${cleanId}`,
    provider: 'mangadex',
    comicTitle,
    comicId: `mangadex:${mangaId}`,
    chapterNumber: chNum,
    chapterTitle: chTitle,
    pages,
    prevChapterId,
    nextChapterId,
    expiresAt: Date.now() + 14 * 60 * 1000, // 14-min safe window (< 15 min MangaDex@Home TTL)
  };
}
