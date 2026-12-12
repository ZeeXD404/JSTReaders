import axios from 'axios';
import * as cheerio from 'cheerio';
import type {
  ChapterItem,
  ChapterPagesResponse,
  ComicDetail,
  ComicSummary,
  ComicType,
} from '../types';

const BASE_URL = 'https://aquareader.net';

const headers = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
  Referer: `${BASE_URL}/`,
};

function proxyImg(url?: string): string {
  if (!url) return '';
  return `/api/image-proxy?url=${encodeURIComponent(url)}&provider=aquareader`;
}

function extractSlug(href: string): string {
  try {
    const u = new URL(href, BASE_URL);
    return u.pathname.replace(/^\/|\/$/g, '').replace(/^manga\//, '');
  } catch {
    return href.replace(/^\/|\/$/g, '');
  }
}

function inferType(href: string, text: string): ComicType {
  const combined = `${href} ${text}`.toLowerCase();
  if (combined.includes('manhwa')) return 'manhwa';
  if (combined.includes('manhua')) return 'manhua';
  return 'manga';
}

export async function getAquaReaderCatalog(page = 1): Promise<ComicSummary[]> {
  const url = page > 1 ? `${BASE_URL}/page/${page}/` : BASE_URL;
  const res = await axios.get<string>(url, { headers, timeout: 10000 });
  const $ = cheerio.load(res.data);

  const items: ComicSummary[] = [];
  const seen = new Set<string>();

  $('.slider__item, .item__wrap, .post-item, .manga-item, .page-item-detail').each(
    (_, el) => {
      const $item = $(el);
      const a = $item.find('h4 a, h3 a, .post-title a, a[href*="/manga/"]').first();
      const href = a.attr('href') || '';
      const title = a.text().trim() || $item.find('h4, h3, .post-title').first().text().trim();
      const rawCover =
        $item.find('img').first().attr('data-src') ||
        $item.find('img').first().attr('data-lazy-src') ||
        $item.find('img').first().attr('src') ||
        '';
      if (!title || !href || !href.includes('/manga/')) return;
      const slug = extractSlug(href);
      if (!slug || seen.has(slug)) return;
      seen.add(slug);

      const chMatch = $item.text().match(/Ch\.?\s*([\d.]+)|Chapter\s*([\d.]+)/i);
      const chNum = chMatch ? chMatch[1] || chMatch[2] : undefined;

      items.push({
        id: `aquareader:${slug}`,
        rawId: slug,
        provider: 'aquareader',
        title,
        coverUrl: proxyImg(rawCover),
        type: inferType(href, $item.text()),
        genres: [],
        latestChapter: chNum ? `Ch. ${chNum}` : undefined,
        latestChapterNumber: chNum,
      });
    }
  );

  if (!items.length) {
    throw new Error('AquaReader catalog empty or blocked');
  }
  return items;
}

export async function searchAquaReader(keyword: string): Promise<ComicSummary[]> {
  const url = `${BASE_URL}/?s=${encodeURIComponent(keyword)}&post_type=wp-manga`;
  const res = await axios.get<string>(url, { headers, timeout: 10000 });
  const $ = cheerio.load(res.data);

  const items: ComicSummary[] = [];
  const seen = new Set<string>();

  $('.c-tabs-item__content, .row.c-tabs-item__content, .post-item').each((_, el) => {
    const $item = $(el);
    const a = $item.find('.post-title a, h3 a, h4 a, a[href*="/manga/"]').first();
    const href = a.attr('href') || '';
    const title = a.text().trim();
    const rawCover =
      $item.find('img').first().attr('data-src') ||
      $item.find('img').first().attr('src') ||
      '';
    const slug = extractSlug(href);
    if (!title || !slug || seen.has(slug)) return;
    seen.add(slug);
    items.push({
      id: `aquareader:${slug}`,
      rawId: slug,
      provider: 'aquareader',
      title,
      coverUrl: proxyImg(rawCover),
      type: inferType(href, $item.text()),
      genres: [],
    });
  });

  return items;
}

export async function getAquaReaderDetail(slug: string): Promise<ComicDetail> {
  const cleanSlug = slug.replace(/^aquareader:/, '');
  const url = `${BASE_URL}/manga/${cleanSlug}/`;
  const res = await axios.get<string>(url, { headers, timeout: 10000 });
  const $ = cheerio.load(res.data);

  const title = $('.post-title h1, h1').first().text().trim();
  if (!title) throw new Error('AquaReader detail not found');

  const rawCover =
    $('.summary_image img').first().attr('data-src') ||
    $('.summary_image img').first().attr('src') ||
    '';
  const description = $('.summary__content p, .description-summary p')
    .map((_, el) => $(el).text().trim())
    .get()
    .join('\n')
    .trim();
  const genres = $('.genres-content a')
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);

  const chapters: ChapterItem[] = [];
  $('li.wp-manga-chapter').each((_, el) => {
    const a = $(el).find('a').first();
    const chUrl = a.attr('href') || '';
    const chSlug = extractSlug(chUrl).replace(/\//g, '__');
    const text = a.text().trim();
    const numMatch = text.match(/([\d]+(?:\.\d+)?)/);
    const num = numMatch ? numMatch[1] : '0';
    if (!chSlug) return;
    chapters.push({
      id: `aquareader:${chSlug}`,
      rawId: chSlug,
      provider: 'aquareader',
      number: num,
      numericOrder: parseFloat(num) || 0,
      title: text || `Chapter ${num}`,
      uploadedAt: $(el).find('.chapter-release-date').text().trim() || undefined,
      scanlator: 'Tim JST Readers',
    });
  });

  chapters.sort((a, b) => b.numericOrder - a.numericOrder);

  return {
    id: `aquareader:${cleanSlug}`,
    rawId: cleanSlug,
    provider: 'aquareader',
    title,
    coverUrl: proxyImg(rawCover),
    type: inferType(url, genres.join(' ')),
    genres,
    status: 'Berlangsung',
    description: description || '',
    chapters,
  };
}

export async function getAquaReaderChapterPages(
  rawChapterId: string
): Promise<ChapterPagesResponse> {
  const cleanPath = rawChapterId.replace(/^aquareader:/, '').replace(/__/g, '/');
  const url = `${BASE_URL}/manga/${cleanPath}/`;
  const res = await axios.get<string>(url, { headers, timeout: 12000 });
  const $ = cheerio.load(res.data);

  const pages: ChapterPagesResponse['pages'] = [];
  $('.reading-content img.wp-manga-chapter-img, .reading-content img').each((_, el) => {
    const src = (
      $(el).attr('data-src') ||
      $(el).attr('data-lazy-src') ||
      $(el).attr('src') ||
      ''
    ).trim();
    if (src && !src.startsWith('data:')) {
      pages.push({
        index: pages.length,
        url: proxyImg(src),
      });
    }
  });

  if (!pages.length) {
    throw new Error('Halaman chapter AquaReader kosong');
  }

  const parts = cleanPath.split('/').filter(Boolean);
  const comicSlug = parts[0] || '';
  const chText = $('h1#chapter-heading, h1').first().text().trim() || parts[1] || '1';
  const numMatch = chText.match(/([\d]+(?:\.\d+)?)/);

  return {
    chapterId: `aquareader:${rawChapterId}`,
    provider: 'aquareader',
    comicTitle: comicSlug.replace(/-/g, ' '),
    comicId: `aquareader:${comicSlug}`,
    chapterNumber: numMatch ? numMatch[1] : '1',
    chapterTitle: chText,
    pages,
    prevChapterId: null,
    nextChapterId: null,
  };
}
