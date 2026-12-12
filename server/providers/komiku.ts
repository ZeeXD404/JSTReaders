import https from 'https';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { registerAllowedImageHost } from '../cache';
import type {
  ChapterItem,
  ChapterPagesResponse,
  ComicDetail,
  ComicSummary,
  ComicType,
} from '../types';

const BASE_URL = 'https://komiku.org';
const PLACEHOLDER_IMAGE_RE = /\/asset\/img\/lazy\.jpg/i;

export const komikuHttpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
});

export const komikuHeaders: Record<string, string> = {
  'User-Agent':
    process.env.SCRAPER_USER_AGENT ||
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'Cache-Control': 'no-cache',
};

if (process.env.CF_CLEARANCE) {
  komikuHeaders['Cookie'] = `cf_clearance=${process.env.CF_CLEARANCE}`;
}

function getAbsoluteUrl(url?: string | null, baseUrl = BASE_URL): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return null;
  }
}

function normalizeText(value?: string | null): string {
  return (value || '').replace(/\s+/g, ' ').trim();
}

function cleanTitle(value?: string | null): string {
  return normalizeText(value)
    .replace(/^Baca\s+(Komik|Manga|Manhwa|Manhua)?\s*/i, '')
    .replace(/^Komik\s+/i, '')
    .trim();
}

function getSrcsetUrl(srcset?: string | null): string | null {
  if (!srcset) return null;
  const first = srcset.split(',')[0]?.trim().split(/\s+/)[0];
  return first || null;
}

function getImageUrl($: cheerio.CheerioAPI, imgEl: cheerio.Cheerio<any>): string | null {
  if (!imgEl || !imgEl.length) return null;
  const src =
    imgEl.attr('data-src') ||
    imgEl.attr('data-lazy-src') ||
    imgEl.attr('data-original') ||
    getSrcsetUrl(imgEl.attr('data-srcset') || imgEl.attr('srcset')) ||
    imgEl.attr('src');
  const abs = getAbsoluteUrl(src);
  if (!abs || PLACEHOLDER_IMAGE_RE.test(abs)) return null;
  return abs.replace(/thumbnail\.komiku\.to/gi, 'thumbnail.komiku.org');
}

function extractMangaSlug(url?: string | null): string {
  if (!url) return '';
  try {
    const { pathname } = new URL(url, BASE_URL);
    return pathname.match(/\/manga\/([^/]+)/i)?.[1] || '';
  } catch {
    return String(url).match(/\/manga\/([^/]+)/i)?.[1] || '';
  }
}

function extractChapterNumber(url?: string | null): string {
  if (!url) return '';
  const match = String(url).match(/-chapter-([\d]+(?:[.-]\d+)*)/i);
  if (!match) return '';
  return match[1].replace(/-/g, '.');
}

function extractChapterSlug(url?: string | null): string {
  if (!url) return '';
  try {
    const { pathname } = new URL(url, BASE_URL);
    const seg = pathname.replace(/^\/|\/$/g, '').split('/')[0] || '';
    return seg.replace(/-chapter-[\d]+(?:[.-]\d+)*.*/i, '');
  } catch {
    return '';
  }
}

function parseComicType(raw?: string | null): ComicType {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('manhwa')) return 'manhwa';
  if (lower.includes('manhua')) return 'manhua';
  if (lower.includes('manga')) return 'manga';
  return 'unknown';
}

function parseNumericOrder(ch: string): number {
  const val = parseFloat(String(ch || '0').replace(/-/g, '.'));
  return Number.isNaN(val) ? 0 : val;
}

function proxyImg(url: string | null): string {
  if (!url) return '';
  return `/api/image-proxy?url=${encodeURIComponent(url)}&provider=komiku`;
}

async function fetchHtml(
  url: string,
  extraHeaders: Record<string, string> = {},
  retries = 1
): Promise<string> {
  const abs = getAbsoluteUrl(url);
  if (!abs) throw new Error('Invalid Komiku URL');
  try {
    const res = await axios.get<string>(abs, {
      httpsAgent: komikuHttpsAgent,
      headers: {
        ...komikuHeaders,
        Referer: `${BASE_URL}/`,
        ...extraHeaders,
      },
      timeout: 12000,
    });
    return res.data;
  } catch (err: any) {
    if (
      retries > 0 &&
      (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT')
    ) {
      await new Promise((r) => setTimeout(r, 500));
      return fetchHtml(url, extraHeaders, retries - 1);
    }
    throw err;
  }
}

function parseListCards($: cheerio.CheerioAPI, defaultType?: ComicType): ComicSummary[] {
  const elements = $(
    '.bge:has(a[href*="/manga/"]), article:has(a[href*="/manga/"]), .ls2:has(a[href*="/manga/"]), .ls4:has(a[href*="/manga/"])'
  ).toArray();

  const seen = new Set<string>();
  const results: ComicSummary[] = [];

  for (const el of elements) {
    const card = $(el);
    const linkEl = card
      .find('h1 a[href*="/manga/"], h2 a[href*="/manga/"], h3 a[href*="/manga/"], h4 a[href*="/manga/"]')
      .first().length
      ? card
          .find('h1 a[href*="/manga/"], h2 a[href*="/manga/"], h3 a[href*="/manga/"], h4 a[href*="/manga/"]')
          .first()
      : card.find('a[href*="/manga/"]').first();

    const href = getAbsoluteUrl(linkEl.attr('href'));
    const slug = extractMangaSlug(href);
    if (!slug || seen.has(slug)) continue;

    const img = card.find('a[href*="/manga/"] img, img').first();
    const rawCover = getImageUrl($, img);
    const title =
      cleanTitle(card.find('h3, h2, h4').first().text()) ||
      cleanTitle(linkEl.attr('title')) ||
      cleanTitle(img.attr('alt'));

    if (!title || title === 'Judul Tidak Tersedia') continue;

    const typeText = normalizeText(card.find('.tpe1_inf b, .tpe1_inf strong').first().text());
    const typeGenreText = normalizeText(card.find('.tpe1_inf').first().text());
    const flagSrc = card.find('img.flag').attr('src') || '';
    const flagType: ComicType = flagSrc.includes('/kr.')
      ? 'manhwa'
      : flagSrc.includes('/cn.')
      ? 'manhua'
      : flagSrc.includes('/jp.')
      ? 'manga'
      : 'unknown';
    const parsedType = parseComicType(typeText || linkEl.attr('title') || img.attr('alt') || card.text());
    const finalType =
      parsedType !== 'unknown'
        ? parsedType
        : flagType !== 'unknown'
        ? flagType
        : defaultType || 'manga';

    const chapterLinks = card.find('a[href*="chapter"]').toArray();
    const latestEl = chapterLinks.length ? $(chapterLinks[chapterLinks.length - 1]) : null;
    const latestLink = latestEl ? getAbsoluteUrl(latestEl.attr('href')) : null;
    const latestNum = extractChapterNumber(latestLink);
    const latestTitle = latestEl
      ? normalizeText(latestEl.attr('title')) || normalizeText(latestEl.text())
      : undefined;

    const genrePart = typeGenreText.replace(typeText, '').trim();
    const genres = genrePart
      ? genrePart
          .split(/[,·|/]+/)
          .map((g) => g.trim())
          .filter(Boolean)
      : [];

    const desc = normalizeText(card.find('p').first().text());
    const stats = normalizeText(card.find('.judul2, .up, .ls4s, .ls2t').first().text());

    seen.add(slug);
    results.push({
      id: `komiku:${slug}`,
      rawId: slug,
      provider: 'komiku',
      title,
      coverUrl: proxyImg(rawCover),
      fallbackCoverUrl: rawCover
        ? proxyImg(rawCover.replace('thumbnail.komiku.org', 'cdn.komiku.org'))
        : undefined,
      type: finalType,
      genres,
      latestChapter: latestTitle || (latestNum ? `Ch. ${latestNum}` : undefined),
      latestChapterNumber: latestNum || undefined,
      updatedAt: stats || undefined,
      description: desc || undefined,
      isColored: /\b(berwarna|color|colored)\b/i.test(card.text()),
    });
  }

  return results;
}

export async function getKomikuCatalog(options: {
  sort?: 'popular' | 'latest' | 'colored';
  type?: ComicType | 'all';
  page?: number;
}): Promise<ComicSummary[]> {
  const { sort = 'popular', type = 'all', page = 1 } = options;

  let apiFragmentUrl = `https://api.komiku.org/manga/page/${page}/`;
  if (sort === 'colored') {
    apiFragmentUrl = `https://api.komiku.org/manga/page/${page}/?status=&orderby=meta_value_num&genre=&genre2=&tipe=${type !== 'all' && type !== 'unknown' ? type : ''}`;
  } else if (sort === 'popular') {
    const tipeParam = type !== 'all' && type !== 'unknown' ? `&tipe=${type}` : '';
    apiFragmentUrl = `https://api.komiku.org/manga/page/${page}/?orderby=meta_value_num${tipeParam}`;
  } else if (sort === 'latest') {
    const tipeParam = type !== 'all' && type !== 'unknown' ? `?tipe=${type}` : '';
    apiFragmentUrl = `https://api.komiku.org/manga/page/${page}/${tipeParam}`;
  }

  let items: ComicSummary[] = [];
  try {
    const fragHtml = await fetchHtml(apiFragmentUrl, {
      'HX-Request': 'true',
      Referer: `${BASE_URL}/pustaka/`,
    });
    const $frag = cheerio.load(fragHtml);
    items = parseListCards($frag, type !== 'all' ? type : undefined);
  } catch {
    // fallback to homepage below
  }

  if (items.length === 0) {
    const homeHtml = await fetchHtml(`${BASE_URL}/`);
    const $home = cheerio.load(homeHtml);
    items = parseListCards($home, type !== 'all' ? type : undefined);
  }

  if (type !== 'all' && type !== 'unknown') {
    const filtered = items.filter((item) => item.type === type);
    if (filtered.length > 0) return filtered;
  }

  return items;
}

export async function searchKomiku(keyword: string): Promise<ComicSummary[]> {
  const apiSearchUrl = `https://api.komiku.org/?post_type=manga&s=${encodeURIComponent(keyword)}`;
  try {
    const fragHtml = await fetchHtml(apiSearchUrl, {
      'HX-Request': 'true',
      Referer: `${BASE_URL}/?s=${encodeURIComponent(keyword)}&post_type=manga`,
    });
    const $frag = cheerio.load(fragHtml);
    const items = parseListCards($frag);
    if (items.length > 0) return items;
  } catch {
    // fallback to main search page
  }

  const searchUrl = `${BASE_URL}/?s=${encodeURIComponent(keyword)}&post_type=manga`;
  const html = await fetchHtml(searchUrl);
  const $ = cheerio.load(html);
  const htmxUrl = $('[hx-get*="api.komiku.org"], [data-hx-get*="api.komiku.org"]')
    .first()
    .attr('hx-get') || $('[hx-get*="api.komiku.org"], [data-hx-get*="api.komiku.org"]')
    .first()
    .attr('data-hx-get');
  if (htmxUrl) {
    const abs = getAbsoluteUrl(htmxUrl);
    if (abs) {
      const frag = await fetchHtml(abs, { 'HX-Request': 'true', Referer: searchUrl });
      return parseListCards(cheerio.load(frag));
    }
  }
  return parseListCards($);
}

export async function getKomikuDetail(slug: string): Promise<ComicDetail> {
  const cleanSlug = slug.replace(/^komiku:/, '');
  const url = `${BASE_URL}/manga/${cleanSlug}/`;
  const html = await fetchHtml(url);
  const $ = cheerio.load(html);

  const title =
    normalizeText($("h1 [itemprop='name']").first().text()) ||
    normalizeText($('h1').first().text());
  const alternativeTitle = normalizeText($('p.j2').first().text());
  const sinopsis =
    normalizeText($('section#Sinopsis p').first().text()) ||
    normalizeText($('p.desc').first().text());
  const rawCover =
    getImageUrl($, $('section#Informasi img').first()) ||
    getAbsoluteUrl($("meta[itemprop='image']").attr('content')) ||
    getImageUrl($, $('article img').first());

  const infoTable: Record<string, string> = {};
  $('section#Informasi table tr, section#Informasi .inftable tr').each((_, el) => {
    const cells = $(el).find('td, th');
    const key = normalizeText(cells.first().text()).replace(/:$/, '');
    const value = normalizeText(cells.last().text());
    if (key && value && key !== value) {
      infoTable[key.toLowerCase()] = value;
    }
  });

  const genres = [
    ...new Set(
      [
        ...$("section#Informasi a[href*='/genre/'], section#Informasi ul.genre li")
          .toArray()
          .map((el) => normalizeText($(el).text())),
        ...$("meta[itemprop='genre']")
          .toArray()
          .map((el) => normalizeText($(el).attr('content'))),
      ].filter(Boolean)
    ),
  ];

  const chapters: ChapterItem[] = [];
  const seenCh = new Set<string>();

  $('section#Chapter table tr, table#Daftar_Chapter tr')
    .toArray()
    .filter((el) => $(el).find('a[href*="chapter"]').length > 0)
    .forEach((el) => {
      const row = $(el);
      const a = row.find('a[href*="chapter"]').first();
      const chLink = getAbsoluteUrl(a.attr('href'));
      const chNum = extractChapterNumber(chLink);
      const chSlug = extractChapterSlug(chLink) || cleanSlug;
      if (!chNum) return;

      const rawId = `${chSlug}__${chNum}`;
      if (seenCh.has(rawId)) return;
      seenCh.add(rawId);

      const chTitle =
        normalizeText(a.find('span').last().text()) ||
        normalizeText(a.text()) ||
        `Chapter ${chNum}`;
      const cells = row.find('td');
      const uploadedAt =
        normalizeText(row.find('.tanggalseries').first().text()) ||
        normalizeText(cells.last().text());

      chapters.push({
        id: `komiku:${rawId}`,
        rawId,
        provider: 'komiku',
        number: chNum,
        numericOrder: parseNumericOrder(chNum),
        title: chTitle,
        uploadedAt: uploadedAt || undefined,
        scanlator: 'Tim JST Readers',
      });
    });

  chapters.sort((a, b) => b.numericOrder - a.numericOrder);

  const type = parseComicType(infoTable['jenis komik'] || infoTable['tipe'] || '');
  const status = infoTable['status'] || 'Berlangsung';
  const author = infoTable['pengarang'] || infoTable['author'] || 'Tidak Diketahui';

  const similarComics: ComicSummary[] = [];
  $("section#Terkait article, section#Terkait .grd, .mirip article")
    .toArray()
    .slice(0, 8)
    .forEach((el) => {
      const card = $(el);
      const a = card.find('a[href*="/manga/"]').first();
      const s = extractMangaSlug(getAbsoluteUrl(a.attr('href')));
      const img = getImageUrl($, card.find('img').first());
      const t = cleanTitle(card.find('h3, h4, .judul').first().text() || a.attr('title'));
      if (s && t && !similarComics.some((x) => x.rawId === s)) {
        similarComics.push({
          id: `komiku:${s}`,
          rawId: s,
          provider: 'komiku',
          title: t,
          coverUrl: proxyImg(img),
          type: type !== 'unknown' ? type : 'manga',
          genres: [],
        });
      }
    });

  if (!title) {
    throw new Error('Komiku detail not found or empty');
  }

  return {
    id: `komiku:${cleanSlug}`,
    rawId: cleanSlug,
    provider: 'komiku',
    title: cleanTitle(title),
    alternativeTitle: alternativeTitle || undefined,
    coverUrl: proxyImg(rawCover),
    type: type !== 'unknown' ? type : 'manga',
    genres,
    status,
    author,
    description: sinopsis || '',
    latestChapter: chapters[0]?.title,
    latestChapterNumber: chapters[0]?.number,
    chapters,
    similarComics,
  };
}

function getChapterUrlCandidates(slug: string, chapter: string): string[] {
  const rawCh = String(chapter).trim();
  const normCh = rawCh.replace(/\./g, '-');
  const isNum = /^\d+$/.test(normCh);
  const unpadded = isNum ? String(parseInt(normCh, 10)) : normCh;
  const padded = isNum && unpadded.length === 1 ? unpadded.padStart(2, '0') : normCh;
  const chCandidates = [...new Set([rawCh, normCh, padded, unpadded])];

  const clean = slug.toLowerCase();
  const slugCandidates = [
    ...new Set([
      clean,
      clean.replace(/^komik-/i, ''),
      clean.replace(/-indo$/i, ''),
      clean.replace(/^komik-/i, '').replace(/-indo$/i, ''),
    ]),
  ].filter(Boolean);

  const urls: string[] = [];
  for (const s of slugCandidates) {
    for (const c of chCandidates) {
      urls.push(`${BASE_URL}/${s}-chapter-${c}/`);
    }
  }
  return urls;
}

export async function getKomikuChapterPages(rawChapterId: string): Promise<ChapterPagesResponse> {
  const [slug, chapter] = rawChapterId.split('__');
  if (!slug || !chapter) {
    throw new Error('Invalid Komiku chapter ID');
  }

  const candidates = getChapterUrlCandidates(slug, chapter);
  let html = '';
  let usedUrl = '';
  let lastError: any = null;

  for (const url of candidates) {
    try {
      html = await fetchHtml(url);
      usedUrl = url;
      break;
    } catch (err: any) {
      lastError = err;
      if (err.response?.status !== 404 && err.response?.status !== 403) {
        throw err;
      }
    }
  }

  if (!html) {
    throw lastError || new Error('Chapter Komiku tidak ditemukan');
  }

  const $ = cheerio.load(html);
  const title =
    normalizeText($('#Judul h1').first().text()) ||
    normalizeText($('h1').first().text());

  const mangaAnchor = $('#Judul a[href*="/manga/"], a[href*="/manga/"]').first();
  const comicTitle =
    cleanTitle(mangaAnchor.find('b').first().text()) ||
    cleanTitle(mangaAnchor.text()) ||
    cleanTitle(title);
  const comicSlug = extractMangaSlug(getAbsoluteUrl(mangaAnchor.attr('href'))) || slug;

  const images: ChapterPagesResponse['pages'] = [];
  const seenSrc = new Set<string>();

  $('#Baca_Komik img, img.ww').each((_, el) => {
    const img = $(el);
    const src = getImageUrl($, img);
    const id = normalizeText(img.attr('id'));
    const isOpeningOrBanner =
      !src ||
      /\/asset\/img\/(opening|lazy|loading|iklan)/i.test(src) ||
      /banner|iklan|ads/i.test(img.attr('alt') || '');

    if (!isOpeningOrBanner && (!id || /^\d+$/.test(id)) && !seenSrc.has(src)) {
      seenSrc.add(src);
      registerAllowedImageHost(src);
      const fallbackRaw = src.replace('cdn.komiku.org', 'img.komiku.org');
      if (fallbackRaw !== src) registerAllowedImageHost(fallbackRaw);
      images.push({
        index: images.length,
        url: proxyImg(src),
        fallbackUrl: fallbackRaw !== src ? proxyImg(fallbackRaw) : undefined,
      });
    }
  });

  if (!images.length) {
    throw new Error('Gambar chapter Komiku kosong atau terblokir');
  }

  const currentNum = parseNumericOrder(chapter);
  const navLinks = $('#Judul')
    .parent()
    .find('a[href*="chapter"]')
    .toArray()
    .map((el) => getAbsoluteUrl($(el).attr('href')))
    .filter((u): u is string => Boolean(u));

  const siblings = [...new Set(navLinks)]
    .map((link) => ({
      slug: extractChapterSlug(link) || slug,
      num: extractChapterNumber(link),
    }))
    .filter((item) => item.num && item.num !== chapter)
    .map((item) => ({ ...item, order: parseNumericOrder(item.num) }));

  const prev = siblings
    .filter((x) => x.order < currentNum)
    .sort((a, b) => b.order - a.order)[0];
  const next = siblings
    .filter((x) => x.order > currentNum)
    .sort((a, b) => a.order - b.order)[0];

  return {
    chapterId: `komiku:${rawChapterId}`,
    provider: 'komiku',
    comicTitle,
    comicId: `komiku:${comicSlug}`,
    chapterNumber: extractChapterNumber(usedUrl) || chapter,
    chapterTitle: title || `Chapter ${chapter}`,
    pages: images,
    prevChapterId: prev ? `komiku:${prev.slug}__${prev.num}` : null,
    nextChapterId: next ? `komiku:${next.slug}__${next.num}` : null,
  };
}
