export function decodeHtmlEntities(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—");
}

export function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(raw.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

import type {
  ComicCardItem,
  ComicChapterData,
  ComicChapterLink,
  ComicGenreOption,
  ComicKindFilter,
  ComicMediaKind,
  ComicPageImage,
  ComicProviderId,
  ComicSeriesDetail,
  ComicSortMode,
  ComicStatusFilter
} from './comicTypes.js';

export const COMIC_SANKA_BASE = 'https://www.sankavollerei.web.id';
export const KOMIKU_API_BASE = 'https://api.komiku.org';
export const KOMIKU_WEB_BASE = 'https://komiku.org';
export const BACAKOMIK_WEB_BASE = 'https://bacakomik.my';
export const KOMIKINDO_WEB_BASE = 'https://komikindo.ch';

export const COMIC_PROVIDER_LABELS: Record<ComicProviderId, string> = {
  'sanka-komiku': 'Komiku',
  'direct-komiku': 'Komiku Mirror',
  'sanka-komikindo': 'Komikindo',
  'direct-komikindo': 'Komikindo Mirror',
  'sanka-bacakomik': 'Bacakomik',
  'direct-bacakomik': 'Bacakomik Mirror',
  'sanka-shinigami': 'Shinigami'
};

export const COMIC_GENRE_CATALOG: ComicGenreOption[] = [
  { slug: 'action', label: 'Action', komikuSlug: 'action', komikindoSlug: 'action', bacakomikSlug: 'action' },
  { slug: 'fantasy', label: 'Fantasy', komikuSlug: 'fantasy', komikindoSlug: 'fantasy', bacakomikSlug: 'fantasy' },
  { slug: 'adventure', label: 'Adventure', komikuSlug: 'adventure', komikindoSlug: 'adventure', bacakomikSlug: 'adventure' },
  { slug: 'isekai', label: 'Isekai', komikuSlug: 'isekai', komikindoSlug: 'isekai', bacakomikSlug: 'isekai' },
  { slug: 'martial-arts', label: 'Martial Arts', komikuSlug: 'martial-arts', komikindoSlug: 'martial-arts', bacakomikSlug: 'martial-arts' },
  { slug: 'reincarnation', label: 'Reincarnation', komikuSlug: 'isekai', komikindoSlug: 'reincarnation', bacakomikSlug: 'reincarnation' },
  { slug: 'romance', label: 'Romance', komikuSlug: 'romance', komikindoSlug: 'romance', bacakomikSlug: 'romance' },
  { slug: 'comedy', label: 'Comedy', komikuSlug: 'comedy', komikindoSlug: 'comedy', bacakomikSlug: 'comedy' },
  { slug: 'drama', label: 'Drama', komikuSlug: 'drama', komikindoSlug: 'drama', bacakomikSlug: 'drama' },
  { slug: 'wuxia', label: 'Murim / Wuxia', komikuSlug: 'martial-arts', komikindoSlug: 'wuxia', bacakomikSlug: 'wuxia' },
  { slug: 'magic', label: 'Magic', komikuSlug: 'fantasy', komikindoSlug: 'magic', bacakomikSlug: 'magic' },
  { slug: 'supernatural', label: 'Supernatural', komikuSlug: 'supernatural', komikindoSlug: 'supernatural', bacakomikSlug: 'supernatural' },
  { slug: 'mystery', label: 'Mystery', komikuSlug: 'mystery', komikindoSlug: 'mystery', bacakomikSlug: 'mystery' },
  { slug: 'psychological', label: 'Psychological', komikuSlug: 'psychological', komikindoSlug: 'psychological', bacakomikSlug: 'psychological' },
  { slug: 'horror', label: 'Horror', komikuSlug: 'horror', komikindoSlug: 'horror', bacakomikSlug: 'horror' },
  { slug: 'thriller', label: 'Thriller', komikuSlug: 'thriller', komikindoSlug: 'thriller', bacakomikSlug: 'thriller' },
  { slug: 'sci-fi', label: 'Sci-Fi', komikuSlug: 'sci-fi', komikindoSlug: 'sci-fi', bacakomikSlug: 'sci-fi' },
  { slug: 'school-life', label: 'School Life', komikuSlug: 'school-life', komikindoSlug: 'school-life', bacakomikSlug: 'school-life' },
  { slug: 'slice-of-life', label: 'Slice of Life', komikuSlug: 'slice-of-life', komikindoSlug: 'slice-of-life', bacakomikSlug: 'slice-of-life' },
  { slug: 'game', label: 'Game / Sistem', komikuSlug: 'fantasy', komikindoSlug: 'game', bacakomikSlug: 'game' },
  { slug: 'demons', label: 'Demons', komikuSlug: 'supernatural', komikindoSlug: 'demons', bacakomikSlug: 'demons' },
  { slug: 'monsters', label: 'Monsters', komikuSlug: 'action', komikindoSlug: 'monsters', bacakomikSlug: 'monsters' },
  { slug: 'villainess', label: 'Villainess', komikuSlug: 'romance', komikindoSlug: 'villainess', bacakomikSlug: 'romance' },
  { slug: 'time-travel', label: 'Time Travel', komikuSlug: 'fantasy', komikindoSlug: 'time-travel', bacakomikSlug: 'fantasy' },
  { slug: 'shounen', label: 'Shounen', komikuSlug: 'shounen', komikindoSlug: 'shounen', bacakomikSlug: 'shounen' },
  { slug: 'seinen', label: 'Seinen', komikuSlug: 'seinen', komikindoSlug: 'seinen', bacakomikSlug: 'seinen' },
  { slug: 'shoujo', label: 'Shoujo', komikuSlug: 'shoujo', komikindoSlug: 'shoujo', bacakomikSlug: 'shoujo' },
  { slug: 'josei', label: 'Josei', komikuSlug: 'romance', komikindoSlug: 'josei', bacakomikSlug: 'josei' },
  { slug: 'harem', label: 'Harem', komikuSlug: 'harem', komikindoSlug: 'harem', bacakomikSlug: 'harem' },
  { slug: 'historical', label: 'Historical', komikuSlug: 'historical', komikindoSlug: 'historical', bacakomikSlug: 'historical' },
  { slug: 'sports', label: 'Sports', komikuSlug: 'sports', komikindoSlug: 'sports', bacakomikSlug: 'sports' },
  { slug: 'mecha', label: 'Mecha', komikuSlug: 'mecha', komikindoSlug: 'mecha', bacakomikSlug: 'mecha' },
  { slug: 'survival', label: 'Survival', komikuSlug: 'thriller', komikindoSlug: 'survival', bacakomikSlug: 'thriller' },
  { slug: 'military', label: 'Military', komikuSlug: 'action', komikindoSlug: 'military', bacakomikSlug: 'military' },
  { slug: 'tragedy', label: 'Tragedy', komikuSlug: 'drama', komikindoSlug: 'tragedy', bacakomikSlug: 'tragedy' }
];

export function normalizeComicGenreSlug(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') : '';
  if (!s || s === 'semua' || s === 'all') return '';
  return s;
}

export function findComicGenreOption(rawSlug: string): ComicGenreOption | undefined {
  const clean = normalizeComicGenreSlug(rawSlug);
  if (!clean) return undefined;
  return COMIC_GENRE_CATALOG.find((g) => g.slug === clean);
}

export function normalizeComicStatusFilter(raw: unknown): ComicStatusFilter {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'ongoing' || s === 'berjalan') return 'Ongoing';
  if (s === 'tamat' || s === 'completed' || s === 'end' || s === 'selesai') return 'Tamat';
  return 'Semua';
}

export function normalizeComicSortMode(raw: unknown): ComicSortMode {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'popular' || s === 'populer') return 'popular';
  if (s === 'rating' || s === 'score' || s === 'skor') return 'rating';
  if (s === 'title' || s === 'az' || s === 'a-z') return 'title';
  return 'latest';
}

const HARD_AD_OR_PLACEHOLDER_REGEX =
  /(?:komiku\.org\/asset\/img\/(?:opening|closing)\.|\/(?:ads?|banner|iklan|promo|sponsor|trakteer|saweria|discord-join|whatsapp-join|telegram-join|slot|gacor)\b|placeholder\.(?:png|jpg|webp|gif)|no-image|\/themes?\/.*\/images\/)/i;

const GIF_EXT_REGEX = /\.gif(?:$|[?#])/i;

export function isComicPromoOrAdImage(rawUrl: string, allowGif = false): boolean {
  const s = String(rawUrl || '').trim();
  if (!s) return true;
  if (s.startsWith('data:image/svg') || s.startsWith('data:image/gif')) return true;
  if (HARD_AD_OR_PLACEHOLDER_REGEX.test(s)) return true;
  if (!allowGif && GIF_EXT_REGEX.test(s)) return true;
  return false;
}

export function sanitizeComicImageUrl(rawUrl: unknown, baseOrigin?: string): string {
  const raw = decodeHtmlEntities(String(rawUrl || '')).trim();
  if (!raw) return '';
  if (/^(javascript|data|vbscript|file):/i.test(raw)) return '';

  let normalized = raw.replace(/\s+/g, '%20');
  if (normalized.startsWith('//')) {
    normalized = `https:${normalized}`;
  } else if (normalized.startsWith('/') && baseOrigin) {
    normalized = `${baseOrigin.replace(/\/+$/, '')}${normalized}`;
  }

  try {
    const u = new URL(normalized);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return '';
    }
    if (u.protocol === 'http:') {
      u.protocol = 'https:';
    }
    return u.toString();
  } catch {
    return '';
  }
}

export function upgradeComicCoverUrl(rawUrl: string): string {
  const clean = sanitizeComicImageUrl(rawUrl);
  if (!clean) return '';
  try {
    const u = new URL(clean);
    // Komiku thumbnail URLs often carry ?resize=450,235 horizontal crop -> strip resize for full crisp cover
    if (u.hostname.includes('thumbnail.komiku.org') && u.searchParams.has('resize')) {
      u.searchParams.delete('resize');
      u.searchParams.delete('w');
      u.searchParams.delete('h');
      return u.toString();
    }
    // WordPress Photon i0/i1/i2.wp.com can keep resize or fallback to origin if needed
    return u.toString();
  } catch {
    return clean;
  }
}

export function buildComicCoverCandidates(rawUrl: string): string[] {
  const clean = sanitizeComicImageUrl(rawUrl);
  if (!clean) return [];
  const out: string[] = [];
  const upgraded = upgradeComicCoverUrl(clean);
  if (upgraded && !out.includes(upgraded)) out.push(upgraded);
  if (!out.includes(clean)) out.push(clean);

  try {
    const u = new URL(clean);
    // Strip WP Photon proxy i2.wp.com/domain/... -> https://domain/...
    const photonMatch = u.hostname.match(/^i[0-3]\.wp\.com$/i);
    if (photonMatch) {
      const originPath = u.pathname.replace(/^\/+/, '');
      if (originPath.includes('/')) {
        const direct = sanitizeComicImageUrl(`https://${originPath}`);
        if (direct && !out.includes(direct)) out.push(direct);
      }
    }
  } catch {
    // ignore
  }
  return out;
}

export function cleanComicTitle(raw: unknown): string {
  let s = stripHtmlTags(String(raw || ''))
    .replace(/\s+/g, ' ')
    .trim();
  // Komikindo prepends "Komik " to detail titles
  s = s.replace(/^Komik\s+/i, '').trim();
  // Remove trailing " Bahasa Indonesia" noise
  s = s.replace(/\s+Bahasa Indonesia$/i, '').trim();
  return s || 'Judul Komik';
}

export function normalizeComicType(raw: unknown, titleHint = ''): Exclude<ComicMediaKind, 'Semua'> {
  const s = `${String(raw || '')} ${titleHint}`.toLowerCase();
  if (s.includes('manhwa') || s.includes('korea') || s.includes('webtoon')) return 'Manhwa';
  if (s.includes('manhua') || s.includes('china') || s.includes('tiongkok')) return 'Manhua';
  if (s.includes('manga') || s.includes('jepang')) return 'Manga';
  return 'Manga';
}

export function normalizeComicSlug(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  let path = s;
  if (/^https?:\/\//i.test(s)) {
    try {
      path = new URL(s).pathname;
    } catch {
      path = s;
    }
  }
  const parts = path
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean);
  const filtered = parts.filter((p) => !/^(manga|komik|comic|series|chapter|baca)$/i.test(p));
  const candidate = filtered[filtered.length - 1] || parts[parts.length - 1] || '';
  return candidate.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 160);
}

export function normalizeTitleMatchKey(title: string): string {
  return cleanComicTitle(title)
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\b(komik|baca|manga|manhwa|manhua|sub|indo|indonesia|bahasa|chapter|ch)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

export function slugifyComicTitle(title: string): string {
  return cleanComicTitle(title)
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

export function extractGenreNames(rawGenres: unknown): string[] {
  if (!Array.isArray(rawGenres)) return [];
  const out: string[] = [];
  for (const item of rawGenres) {
    let text = '';
    if (typeof item === 'string') {
      text = stripHtmlTags(item);
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      text = stripHtmlTags(String(obj.name ?? obj.title ?? obj.genre ?? obj.label ?? ''));
    }
    if (text && text !== '[object Object]' && !out.includes(text)) {
      out.push(text);
    }
  }
  return out;
}

function collectChapterImagesFromHtml(
  html: string,
  baseUrl: string,
  refererHint: string,
  preferredScopeSelectors: RegExp[]
): ComicPageImage[] {
  const strippedHtml = html.replace(/<!--[\s\S]*?-->/g, ' ');

  // 1. Check MangaStream / Madara ts_reader.run JSON payload first if present
  const tsMatch = strippedHtml.match(/ts_reader\.run\s*\(\s*(\{[\s\S]*?\})\s*\)\s*;?/i);
  if (tsMatch?.[1]) {
    try {
      const tsJson = JSON.parse(tsMatch[1]);
      const firstSrc = Array.isArray(tsJson?.sources) ? tsJson.sources[0] : null;
      const rawArr = Array.isArray(firstSrc?.images) ? firstSrc.images : [];
      const tsImages: ComicPageImage[] = [];
      for (const raw of rawArr) {
        const u = sanitizeComicImageUrl(raw, baseUrl);
        if (!u || isComicPromoOrAdImage(u, false)) continue;
        if (tsImages.some((x) => x.url === u)) continue;
        tsImages.push({
          index: tsImages.length + 1,
          url: u,
          fallbackUrls: buildComicCoverCandidates(u),
          refererHint
        });
      }
      if (tsImages.length > 0) return tsImages;
    } catch {
      // fallback to DOM tag scan below
    }
  }

  // 2. Scope HTML safely without cutting off on nested <div> tags
  let scope = '';
  for (const selRegex of preferredScopeSelectors) {
    const m = strippedHtml.match(selRegex);
    if (m && typeof m.index === 'number') {
      const tail = strippedHtml.slice(m.index, m.index + 160_000);
      const stopMatch = tail.match(
        /(?:<\/section>|<\/article>|id=["'](?:comments?|komentar|respond|footer|sidebar)["']|class=["'][^"']*\b(?:nextprev|navig|chapter-nav|social-share|related-komik|baca-juga)\b)/i
      );
      scope = stopMatch && typeof stopMatch.index === 'number' && stopMatch.index > 80
        ? tail.slice(0, stopMatch.index)
        : tail;
      break;
    }
  }
  if (!scope) {
    scope = strippedHtml;
  }

  const extractPass = (allowGif: boolean): ComicPageImage[] => {
    const found: ComicPageImage[] = [];
    const imgMatches = scope.matchAll(/<img\b[^>]+>/gi);
    for (const im of imgMatches) {
      const tag = im[0];
      // When scanning full-page fallback, skip obvious site chrome/avatars/icons
      if (
        scope === strippedHtml &&
        /(?:wp-content\/themes|avatar|gravatar|logo|icon|emoji|badge|reaction)/i.test(tag)
      ) {
        continue;
      }

      const candRawUrls: string[] = [];
      for (const attrRe of [
        /\bdata-lazy-src=["']([^"']+)["']/i,
        /\bdata-src=["']([^"']+)["']/i,
        /\bdata-original=["']([^"']+)["']/i,
        /\bdata-cfsrc=["']([^"']+)["']/i,
        /\bsrc=["']([^"']+)["']/i
      ]) {
        const m = tag.match(attrRe);
        if (m?.[1]) candRawUrls.push(m[1]);
      }

      const fallbacksMatch = tag.match(/\bdata-fallbacks=(["'])([\s\S]*?)\1/i);
      if (fallbacksMatch?.[2]) {
        try {
          const decodedArr = JSON.parse(decodeHtmlEntities(fallbacksMatch[2]));
          if (Array.isArray(decodedArr)) {
            for (const f of decodedArr) {
              if (typeof f === 'string') candRawUrls.push(f);
            }
          }
        } catch {
          // ignore malformed fallback json
        }
      }

      const cleanUrls: string[] = [];
      for (const raw of candRawUrls) {
        const u = sanitizeComicImageUrl(raw, baseUrl);
        if (!u || isComicPromoOrAdImage(u, allowGif)) continue;
        if (!cleanUrls.includes(u)) cleanUrls.push(u);
      }
      if (cleanUrls.length === 0) continue;

      const primary = cleanUrls[0];
      if (found.some((x) => x.url === primary)) continue;

      const fallbackSet = new Set<string>();
      for (const u of cleanUrls) {
        for (const cand of buildComicCoverCandidates(u)) {
          fallbackSet.add(cand);
        }
      }
      found.push({
        index: found.length + 1,
        url: primary,
        fallbackUrls: Array.from(fallbackSet),
        refererHint
      });
    }
    return found;
  };

  const strictPass = extractPass(false);
  if (strictPass.length > 0) return strictPass;
  return extractPass(true);
}

export function extractChapterNumeric(rawLabel: unknown, slugHint = ''): number {
  const text = `${String(rawLabel || '')} ${slugHint}`.trim();
  // Match chapter number after "chapter", "ch.", or standalone number
  const mExplicit =
    text.match(/(?:chapter|ch\.?)\s*[-:_]?\s*(\d+(?:[.,]\d+)?)/i) ||
    text.match(/(\d+(?:[.,]\d+)?)\s*(?:end|tamat|fix)?$/i) ||
    text.match(/(\d+(?:[.,]\d+)?)/);
  if (!mExplicit?.[1]) return 0;
  const num = Number(mExplicit[1].replace(',', '.'));
  return Number.isFinite(num) ? num : 0;
}

export function formatChapterNumberLabel(rawLabel: unknown, slugHint = ''): string {
  const cleaned = stripHtmlTags(String(rawLabel || '')).trim();
  const num = extractChapterNumeric(cleaned, slugHint);
  if (num > 0) {
    const isInt = Math.abs(num - Math.round(num)) < 1e-6;
    return isInt ? String(Math.round(num)) : String(num);
  }
  return cleaned.replace(/^chapter\s*/i, '').trim() || '1';
}

export function sortAndDedupeChapters(chapters: ComicChapterLink[]): ComicChapterLink[] {
  const byKey = new Map<string, ComicChapterLink>();
  for (const ch of chapters) {
    if (!ch.slug) continue;
    const key =
      ch.chapterNumeric > 0
        ? `num:${ch.chapterNumeric}`
        : `slug:${ch.slug.toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, ch);
    } else if (ch.provider !== existing.provider) {
      const alts = existing.alternateSources ? [...existing.alternateSources] : [];
      if (!alts.some((a) => a.provider === ch.provider && a.slug === ch.slug)) {
        alts.push({
          provider: ch.provider,
          slug: ch.slug,
          sourceLabel: ch.sourceLabel || COMIC_PROVIDER_LABELS[ch.provider]
        });
      }
      byKey.set(key, { ...existing, alternateSources: alts });
    }
  }
  return Array.from(byKey.values()).sort((a, b) => {
    if (b.chapterNumeric !== a.chapterNumeric) return b.chapterNumeric - a.chapterNumeric;
    return b.slug.localeCompare(a.slug);
  });
}

export function mergeComicSeriesDetails(
  primary: ComicSeriesDetail,
  secondaries: ComicSeriesDetail[]
): ComicSeriesDetail {
  const allChapters: ComicChapterLink[] = [...primary.chapters];
  const coverFallbacks = new Set<string>(buildComicCoverCandidates(primary.coverUrl));
  if (primary.fallbackCoverUrls) {
    primary.fallbackCoverUrls.forEach((u) => coverFallbacks.add(u));
  }

  const mirrors: NonNullable<ComicSeriesDetail['availableMirrors']> = [
    {
      provider: primary.provider,
      sourceLabel: primary.sourceLabel,
      slug: primary.slug,
      chapterCount: primary.chapters.length
    }
  ];

  let bestCover = primary.coverUrl;
  let bestSynopsis = primary.synopsis;
  let bestType = primary.type;
  let bestAuthor = primary.author;
  let bestRating = primary.rating;
  const genreSet = new Set<string>(primary.genres);

  for (const sec of secondaries) {
    if (!sec) continue;
    allChapters.push(...sec.chapters);
    buildComicCoverCandidates(sec.coverUrl).forEach((u) => coverFallbacks.add(u));
    if (!bestCover || bestCover.includes('resize=450,235')) {
      if (sec.coverUrl && !sec.coverUrl.includes('resize=450,235')) {
        bestCover = sec.coverUrl;
      }
    }
    if ((!bestSynopsis || bestSynopsis === 'Sinopsis belum tersedia.') && sec.synopsis && sec.synopsis !== 'Sinopsis belum tersedia.') {
      bestSynopsis = sec.synopsis;
    }
    if (bestAuthor === 'Tidak diketahui' && sec.author && sec.author !== 'Tidak diketahui') {
      bestAuthor = sec.author;
    }
    if ((!bestRating || bestRating === '-') && sec.rating && sec.rating !== '-') {
      bestRating = sec.rating;
    }
    if (bestType === 'Manga' && sec.type !== 'Manga') {
      bestType = sec.type;
    }
    sec.genres.forEach((g) => genreSet.add(g));
    if (!mirrors.some((m) => m.provider === sec.provider && m.slug === sec.slug)) {
      mirrors.push({
        provider: sec.provider,
        sourceLabel: sec.sourceLabel,
        slug: sec.slug,
        chapterCount: sec.chapters.length
      });
    }
  }

  return {
    ...primary,
    coverUrl: bestCover || Array.from(coverFallbacks)[0] || '',
    fallbackCoverUrls: Array.from(coverFallbacks),
    synopsis: bestSynopsis || 'Sinopsis belum tersedia.',
    type: bestType,
    author: bestAuthor || 'Tidak diketahui',
    rating: bestRating || '-',
    genres: Array.from(genreSet).slice(0, 12),
    chapters: sortAndDedupeChapters(allChapters),
    availableMirrors: mirrors
  };
}

export function interleaveComicCards(
  buckets: ComicCardItem[][],
  maxItems = 60,
  filter?: ComicKindFilter,
  statusFilter?: ComicStatusFilter,
  sortMode?: ComicSortMode
): ComicCardItem[] {
  const seenKey = new Set<string>();
  const out: ComicCardItem[] = [];
  const cursors = buckets.map(() => 0);
  let progressed = true;

  while (progressed && out.length < maxItems * 2) {
    progressed = false;
    for (let i = 0; i < buckets.length; i += 1) {
      const list = buckets[i];
      while (cursors[i] < list.length) {
        const item = list[cursors[i]];
        cursors[i] += 1;
        progressed = true;

        if (!item.slug || !item.title) continue;
        if (filter && filter !== 'Semua') {
          if (filter === 'Berwarna') {
            if (!item.isColored && item.type === 'Manga') continue;
          } else if (item.type !== filter) {
            continue;
          }
        }
        if (statusFilter && statusFilter !== 'Semua') {
          const st = (item.status || 'Ongoing').toLowerCase();
          const isDone = st.includes('completed') || st.includes('tamat') || st.includes('end') || st.includes('selesai');
          if (statusFilter === 'Tamat' && !isDone) continue;
          if (statusFilter === 'Ongoing' && isDone) continue;
        }

        const key = normalizeTitleMatchKey(item.title) || `${item.provider}:${item.slug}`;
        if (seenKey.has(key)) continue;
        seenKey.add(key);
        out.push(item);
        break;
      }
      if (out.length >= maxItems * 2) break;
    }
  }

  let finalList = out;
  if (sortMode === 'rating') {
    finalList = [...out].sort((a, b) => {
      const ra = Number.parseFloat(String(a.rating || '0')) || 0;
      const rb = Number.parseFloat(String(b.rating || '0')) || 0;
      return rb - ra;
    });
  } else if (sortMode === 'title') {
    finalList = [...out].sort((a, b) => a.title.localeCompare(b.title, 'id'));
  }

  return finalList.slice(0, maxItems);
}

// ==================== 1. SANKA KOMIKU NORMALIZERS ====================

export function normalizeSankaKomikuFeed(json: any, isPopular = false): ComicCardItem[] {
  const list = Array.isArray(json?.comics)
    ? json.comics
    : Array.isArray(json?.data)
      ? json.data
      : [];
  const out: ComicCardItem[] = [];

  for (const row of list) {
    const slug = normalizeComicSlug(row?.slug || row?.link || row?.href);
    const title = cleanComicTitle(row?.title);
    if (!slug || !title) continue;
    const rawImg = sanitizeComicImageUrl(row?.image || row?.thumbnail || row?.cover);
    const upgradedCover = upgradeComicCoverUrl(rawImg);
    const chapterText = stripHtmlTags(String(row?.chapter || 'Ch. Baru'));
    const type = normalizeComicType(row?.type || row?.concept, title);

    out.push({
      slug,
      title,
      altTitle: row?.altTitle ? cleanComicTitle(row.altTitle) : undefined,
      type,
      status: 'Ongoing',
      latestChapter: chapterText || (isPopular ? 'Populer' : 'Terbaru'),
      coverUrl: upgradedCover || rawImg,
      fallbackCoverUrls: buildComicCoverCandidates(rawImg),
      rating: row?.rating ? String(row.rating) : '-',
      isColored: /berwarna|warna|full color/i.test(`${title} ${row?.type || ''} ${row?.description || ''}`) || type !== 'Manga',
      updatedAtLabel: row?.time_ago ? String(row.time_ago) : undefined,
      genres: typeof row?.genre === 'string'
        ? row.genre.split(',').map((g: string) => g.trim()).filter(Boolean)
        : undefined,
      provider: 'sanka-komiku',
      sourceLabel: 'Komiku',
      sourceBaseUrl: KOMIKU_WEB_BASE
    });
  }
  return out;
}

export function normalizeSankaKomikuDetail(json: any, fallbackSlug: string): ComicSeriesDetail | null {
  if (!json || typeof json !== 'object' || !json.title) return null;
  const slug = normalizeComicSlug(json.slug || fallbackSlug);
  const title = cleanComicTitle(json.title);
  const altTitle = json.title_indonesian ? cleanComicTitle(json.title_indonesian) : '';
  const rawImg = sanitizeComicImageUrl(json.image);
  const coverUrl = upgradeComicCoverUrl(rawImg) || rawImg;
  const meta = json.metadata && typeof json.metadata === 'object' ? json.metadata : {};
  const type = normalizeComicType(meta.type, title);
  const rawChapters = Array.isArray(json.chapters) ? json.chapters : [];

  const chapters: ComicChapterLink[] = [];
  for (const ch of rawChapters) {
    const chSlug = normalizeComicSlug(ch?.slug || ch?.link);
    if (!chSlug) continue;
    const chRawTitle = stripHtmlTags(String(ch?.chapter || ch?.title || 'Chapter'));
    const chNumNum = extractChapterNumeric(chRawTitle, chSlug);
    const chNumStr = formatChapterNumberLabel(chRawTitle, chSlug);
    chapters.push({
      slug: chSlug,
      chapterNumber: chNumStr,
      chapterNumeric: chNumNum,
      title: chRawTitle.startsWith('Chapter') ? chRawTitle : `Chapter ${chNumStr}`,
      releaseDate: stripHtmlTags(String(ch?.date || '')),
      provider: 'sanka-komiku',
      sourceLabel: 'Komiku'
    });
  }

  return {
    slug,
    title,
    altTitle,
    coverUrl,
    fallbackCoverUrls: buildComicCoverCandidates(rawImg),
    synopsis: stripHtmlTags(String(json.synopsis_full || json.synopsis || json.summary || '')) || 'Sinopsis belum tersedia.',
    status: stripHtmlTags(String(meta.status || 'Ongoing')) || 'Ongoing',
    type,
    author: stripHtmlTags(String(meta.author || 'Tidak diketahui')) || 'Tidak diketahui',
    rating: '-',
    genres: Array.isArray(json.genres) ? json.genres.map((g: unknown) => stripHtmlTags(String(g))).filter(Boolean) : [],
    isColored: type !== 'Manga',
    chapters: sortAndDedupeChapters(chapters),
    provider: 'sanka-komiku',
    sourceLabel: 'Komiku',
    sourceBaseUrl: KOMIKU_WEB_BASE
  };
}

export function normalizeSankaKomikuChapter(json: any, fallbackSlug: string): ComicChapterData | null {
  if (!json || typeof json !== 'object') return null;
  const rawImgs = Array.isArray(json.images) ? json.images : [];
  const images: ComicPageImage[] = [];
  rawImgs.forEach((raw: unknown) => {
    const u = sanitizeComicImageUrl(raw, KOMIKU_WEB_BASE);
    if (!u || isComicPromoOrAdImage(u)) return;
    images.push({
      index: images.length + 1,
      url: u,
      fallbackUrls: buildComicCoverCandidates(u),
      refererHint: KOMIKU_WEB_BASE
    });
  });

  if (images.length === 0) return null;

  const nav = json.navigation && typeof json.navigation === 'object' ? json.navigation : {};
  const seriesTitle = cleanComicTitle(json.manga_title || json.title || 'Komik');
  const chapterTitle = stripHtmlTags(String(json.chapter_title || 'Chapter')) || 'Chapter';
  const seriesSlug = normalizeComicSlug(nav.chapterList || '');
  const prevChapterSlug = normalizeComicSlug(nav.previousChapter || '');
  const nextChapterSlug = normalizeComicSlug(nav.nextChapter || '');

  return {
    chapterSlug: fallbackSlug,
    seriesSlug,
    seriesTitle,
    chapterTitle,
    chapterNumber: formatChapterNumberLabel(chapterTitle, fallbackSlug),
    coverUrl: '',
    images,
    prevChapterSlug,
    prevChapterProvider: prevChapterSlug ? 'sanka-komiku' : undefined,
    nextChapterSlug,
    nextChapterProvider: nextChapterSlug ? 'sanka-komiku' : undefined,
    chapters: [],
    provider: 'sanka-komiku',
    sourceLabel: 'Komiku',
    sourceBaseUrl: KOMIKU_WEB_BASE
  };
}

// ==================== 2. DIRECT KOMIKU HTML PARSERS ====================

export function parseDirectKomikuListHtml(html: string, kindHint?: Exclude<ComicMediaKind, 'Semua'>): ComicCardItem[] {
  const blocks = html.split(/<div\b[^>]*class=["'][^"']*\bbge\b[^"']*["'][^>]*>/i).slice(1);
  const out: ComicCardItem[] = [];

  for (const blk of blocks) {
    const hrefMatch = blk.match(/<a\b[^>]*href=["']([^"']*\/manga\/[^"']+)["'][^>]*>/i);
    if (!hrefMatch?.[1]) continue;
    const slug = normalizeComicSlug(hrefMatch[1]);
    if (!slug) continue;

    const imgMatch =
      blk.match(/<img\b[^>]*data-src=["']([^"']+)["']/i) ||
      blk.match(/<img\b[^>]*src=["']([^"']+)["']/i);
    const rawImg = sanitizeComicImageUrl(imgMatch?.[1] || '', KOMIKU_WEB_BASE);
    const coverUrl = upgradeComicCoverUrl(rawImg) || rawImg;

    const titleMatch = blk.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    const title = cleanComicTitle(titleMatch?.[1] || slug.replace(/-/g, ' '));
    const typeMatch = blk.match(/class=["'][^"']*\btpe1_inf\b[^"']*["'][^>]*>[\s\S]*?<b[^>]*>([\s\S]*?)<\/b>/i);
    const type = kindHint || normalizeComicType(typeMatch?.[1] || '', title);
    const chMatch = blk.match(/<div\b[^>]*class=["'][^"']*\bnew1\b[^"']*["'][^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>\s*<\/a>/i)
      || blk.match(/Chapter\s*\d+(?:\.\d+)?/i);
    const latestChapter = stripHtmlTags(chMatch?.[1] || chMatch?.[0] || 'Terbaru');

    out.push({
      slug,
      title,
      type,
      status: 'Ongoing',
      latestChapter: latestChapter || 'Terbaru',
      coverUrl,
      fallbackCoverUrls: buildComicCoverCandidates(rawImg),
      rating: '-',
      isColored: type !== 'Manga' || /warna|berwarna/i.test(blk),
      provider: 'direct-komiku',
      sourceLabel: 'Komiku Mirror',
      sourceBaseUrl: KOMIKU_WEB_BASE
    });
  }
  return out;
}

export function parseDirectKomikuDetailHtml(html: string, slug: string): ComicSeriesDetail | null {
  const titleMatch =
    html.match(/<span\b[^>]*itemprop=["']name["'][^>]*>([\s\S]*?)<\/span>/i) ||
    html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (!titleMatch?.[1]) return null;
  const title = cleanComicTitle(titleMatch[1]);

  const coverMatch =
    html.match(/<div\b[^>]*class=["'][^"']*\bims\b[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*src=["']([^"']+)["']/i) ||
    html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
  const rawImg = sanitizeComicImageUrl(coverMatch?.[1] || '', KOMIKU_WEB_BASE);
  const coverUrl = upgradeComicCoverUrl(rawImg) || rawImg;

  const synMatch = html.match(/<p\b[^>]*class=["'][^"']*\bdesc\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  const synopsis = stripHtmlTags(synMatch?.[1] || '') || 'Sinopsis belum tersedia.';

  const typeCell = html.match(/Jenis Komik[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>/i);
  const authorCell = html.match(/Pengarang[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>/i);
  const statusCell = html.match(/Status[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>/i);
  const type = normalizeComicType(stripHtmlTags(typeCell?.[1] || ''), title);

  const genres: string[] = [];
  const genreSection = html.match(/<ul\b[^>]*class=["'][^"']*\bgenre\b[^"']*["'][^>]*>([\s\S]*?)<\/ul>/i);
  if (genreSection?.[1]) {
    const gMatches = genreSection[1].matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi);
    for (const gm of gMatches) {
      const g = stripHtmlTags(gm[1]);
      if (g) genres.push(g);
    }
  }

  const chapters: ComicChapterLink[] = [];
  const chTable = html.match(/id=["']Daftar_Chapter["'][\s\S]*?<\/table>/i);
  if (chTable?.[0]) {
    const rows = chTable[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
    for (const r of rows) {
      const rowHtml = r[1];
      const aMatch = rowHtml.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
      if (!aMatch?.[1]) continue;
      const chSlug = normalizeComicSlug(aMatch[1]);
      if (!chSlug) continue;
      const chText = stripHtmlTags(aMatch[2]);
      const dateMatch = rowHtml.match(/<td\b[^>]*class=["'][^"']*\btanggalseries\b[^"']*["'][^>]*>([\s\S]*?)<\/td>/i);
      chapters.push({
        slug: chSlug,
        chapterNumber: formatChapterNumberLabel(chText, chSlug),
        chapterNumeric: extractChapterNumeric(chText, chSlug),
        title: chText || `Chapter ${formatChapterNumberLabel(chText, chSlug)}`,
        releaseDate: stripHtmlTags(dateMatch?.[1] || ''),
        provider: 'direct-komiku',
        sourceLabel: 'Komiku Mirror'
      });
    }
  }

  return {
    slug,
    title,
    altTitle: '',
    coverUrl,
    fallbackCoverUrls: buildComicCoverCandidates(rawImg),
    synopsis,
    status: stripHtmlTags(statusCell?.[1] || 'Ongoing') || 'Ongoing',
    type,
    author: stripHtmlTags(authorCell?.[1] || 'Tidak diketahui') || 'Tidak diketahui',
    rating: '-',
    genres,
    isColored: type !== 'Manga',
    chapters: sortAndDedupeChapters(chapters),
    provider: 'direct-komiku',
    sourceLabel: 'Komiku Mirror',
    sourceBaseUrl: KOMIKU_WEB_BASE
  };
}

export function parseDirectKomikuChapterHtml(html: string, chapterSlug: string): ComicChapterData | null {
  const images = collectChapterImagesFromHtml(html, KOMIKU_WEB_BASE, KOMIKU_WEB_BASE, [
    /<div\b[^>]*id=["']Baca_Komik["'][^>]*>/i,
    /<section\b[^>]*id=["']Baca_Komik["'][^>]*>/i,
    /\bid=["']Baca_Komik["']/i
  ]);
  if (images.length === 0) return null;

  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const fullTitle = cleanComicTitle(h1Match?.[1] || chapterSlug.replace(/-/g, ' '));
  const seriesLink = html.match(/href=["']https?:\/\/komiku\.org\/manga\/([^/"']+)\/?["']/i);
  const seriesSlug = normalizeComicSlug(seriesLink?.[1] || '');
  const prevMatch = html.match(/rel=["']prev["'][^>]*href=["']([^"']+)["']/i)
    || html.match(/<a[^>]*aria-label=["']Prev["'][^>]*href=["']([^"']+)["']/i);
  const nextMatch = html.match(/rel=["']next["'][^>]*href=["']([^"']+)["']/i)
    || html.match(/<a[^>]*aria-label=["']Next["'][^>]*href=["']([^"']+)["']/i);

  const prevChapterSlug = normalizeComicSlug(prevMatch?.[1] || '');
  const nextChapterSlug = normalizeComicSlug(nextMatch?.[1] || '');
  const chapterNumber = formatChapterNumberLabel(fullTitle, chapterSlug);

  return {
    chapterSlug,
    seriesSlug,
    seriesTitle: fullTitle.replace(/\s+Chapter\s+\d+.*$/i, '').trim() || fullTitle,
    chapterTitle: `Chapter ${chapterNumber}`,
    chapterNumber,
    coverUrl: '',
    images,
    prevChapterSlug,
    prevChapterProvider: prevChapterSlug ? 'direct-komiku' : undefined,
    nextChapterSlug,
    nextChapterProvider: nextChapterSlug ? 'direct-komiku' : undefined,
    chapters: [],
    provider: 'direct-komiku',
    sourceLabel: 'Komiku Mirror',
    sourceBaseUrl: KOMIKU_WEB_BASE
  };
}

// ==================== 3. SANKA KOMIKINDO NORMALIZERS ====================

export function normalizeSankaKomikindoFeed(json: any): ComicCardItem[] {
  const list = Array.isArray(json?.komikList)
    ? json.komikList
    : Array.isArray(json?.data)
      ? json.data
      : [];
  const out: ComicCardItem[] = [];

  for (const row of list) {
    const title = cleanComicTitle(row?.title);
    if (!title) continue;

    let slug = normalizeComicSlug(row?.slug || '');
    if (!slug && typeof row?.url === 'string' && !row.url.includes('?page=')) {
      slug = normalizeComicSlug(row.url);
    }
    if (!slug) {
      slug = slugifyComicTitle(title);
    }
    if (!slug) continue;

    const rawImg = sanitizeComicImageUrl(row?.image || row?.img);
    const type = normalizeComicType(row?.type, title);
    const firstCh = Array.isArray(row?.chapters) ? row.chapters[0] : null;
    const rawCh = firstCh?.title || (row?.chapter ? `Chapter ${String(row.chapter).replace(/^chapter\s*/i, '')}` : '');
    const latestChapter = stripHtmlTags(String(rawCh || 'Terbaru'));
    const latestChapterSlug = firstCh?.slug ? normalizeComicSlug(firstCh.slug) : undefined;
    const ratingRaw = row?.rating || row?.score;
    const genres = extractGenreNames(row?.genre);

    out.push({
      slug,
      title,
      type,
      status: stripHtmlTags(String(row?.status || 'Ongoing')) || 'Ongoing',
      latestChapter: latestChapter || 'Terbaru',
      latestChapterSlug,
      coverUrl: rawImg,
      fallbackCoverUrls: buildComicCoverCandidates(rawImg),
      rating: ratingRaw ? String(ratingRaw) : '-',
      isColored:
        /warna|berwarna/i.test(String(row?.color || '')) ||
        String(row?.colorized || '') === '1' ||
        type !== 'Manga',
      genres,
      provider: 'sanka-komikindo',
      sourceLabel: 'Komikindo',
      sourceBaseUrl: KOMIKINDO_WEB_BASE
    });
  }
  return out;
}

export function normalizeSankaKomikindoDetail(json: any, fallbackSlug: string): ComicSeriesDetail | null {
  const d = json?.data;
  if (!d || typeof d !== 'object' || !d.title) return null;
  const slug = normalizeComicSlug(fallbackSlug);
  const title = cleanComicTitle(d.title);
  const meta = d.detail && typeof d.detail === 'object' ? d.detail : {};
  const rawImg = sanitizeComicImageUrl(d.image);
  const type = normalizeComicType(meta.type, title);

  const rawChapters = Array.isArray(d.chapters) ? d.chapters : [];
  const chapters: ComicChapterLink[] = [];
  for (const ch of rawChapters) {
    const chSlug = normalizeComicSlug(ch?.slug);
    if (!chSlug) continue;
    const chTitle = stripHtmlTags(String(ch?.title || 'Chapter'));
    const chNum = extractChapterNumeric(chTitle, chSlug);
    const chNumStr = formatChapterNumberLabel(chTitle, chSlug);
    chapters.push({
      slug: chSlug,
      chapterNumber: chNumStr,
      chapterNumeric: chNum,
      title: chTitle || `Chapter ${chNumStr}`,
      releaseDate: stripHtmlTags(String(ch?.releaseTime || '')),
      provider: 'sanka-komikindo',
      sourceLabel: 'Komikindo'
    });
  }

  return {
    slug,
    title,
    altTitle: stripHtmlTags(String(meta.alternativeTitle || '')),
    coverUrl: rawImg,
    fallbackCoverUrls: buildComicCoverCandidates(rawImg),
    synopsis: stripHtmlTags(String(d.description || '')) || 'Sinopsis belum tersedia.',
    status: stripHtmlTags(String(meta.status || 'Ongoing')) || 'Ongoing',
    type,
    author: stripHtmlTags(String(meta.author || 'Tidak diketahui')) || 'Tidak diketahui',
    illustrator: stripHtmlTags(String(meta.illustrator || '')),
    rating: d.rating ? String(d.rating) : '-',
    genres: extractGenreNames(d.genres),
    isColored: type !== 'Manga',
    chapters: sortAndDedupeChapters(chapters),
    provider: 'sanka-komikindo',
    sourceLabel: 'Komikindo',
    sourceBaseUrl: KOMIKINDO_WEB_BASE
  };
}

export function normalizeSankaKomikindoChapter(json: any, fallbackSlug: string): ComicChapterData | null {
  const d = json?.data;
  if (!d || typeof d !== 'object') return null;
  const rawImgs = Array.isArray(d.images) ? d.images : [];
  const images: ComicPageImage[] = [];

  for (const item of rawImgs) {
    const rawUrl = typeof item === 'string' ? item : item?.url;
    const u = sanitizeComicImageUrl(rawUrl, KOMIKINDO_WEB_BASE);
    if (!u || isComicPromoOrAdImage(u)) continue;
    images.push({
      index: images.length + 1,
      url: u,
      fallbackUrls: buildComicCoverCandidates(u),
      refererHint: KOMIKINDO_WEB_BASE
    });
  }

  if (images.length === 0) return null;

  const fullTitle = cleanComicTitle(d.title || 'Komik');
  const chNum = formatChapterNumberLabel(fullTitle, fallbackSlug);
  const seriesTitle = fullTitle.replace(/\s+Chapter\s+[\d.]+.*$/i, '').trim() || fullTitle;
  const nav = d.navigation && typeof d.navigation === 'object' ? d.navigation : {};
  const prevChapterSlug = normalizeComicSlug(nav.prev || '');
  const nextChapterSlug = normalizeComicSlug(nav.next || '');
  const seriesSlug = normalizeComicSlug(d.allChapterSlug || d.komikInfo?.slug || '');
  const coverUrl = sanitizeComicImageUrl(d.thumbnail || '');

  return {
    chapterSlug: fallbackSlug,
    seriesSlug,
    seriesTitle,
    chapterTitle: `Chapter ${chNum}`,
    chapterNumber: chNum,
    coverUrl,
    images,
    prevChapterSlug,
    prevChapterProvider: prevChapterSlug ? 'sanka-komikindo' : undefined,
    nextChapterSlug,
    nextChapterProvider: nextChapterSlug ? 'sanka-komikindo' : undefined,
    chapters: [],
    provider: 'sanka-komikindo',
    sourceLabel: 'Komikindo',
    sourceBaseUrl: KOMIKINDO_WEB_BASE
  };
}

// ==================== 4. SANKA BACAKOMIK + DIRECT BACAKOMIK ====================

export function normalizeSankaBacakomikFeed(json: any): ComicCardItem[] {
  const list = Array.isArray(json?.komikList) ? json.komikList : [];
  const out: ComicCardItem[] = [];
  for (const row of list) {
    const slug = normalizeComicSlug(row?.slug || row?.url);
    const title = cleanComicTitle(row?.title);
    if (!slug || !title) continue;
    const rawImg = sanitizeComicImageUrl(row?.cover || row?.image);
    const type = normalizeComicType(row?.type, title);

    out.push({
      slug,
      title,
      type,
      status: 'Ongoing',
      latestChapter: stripHtmlTags(String(row?.chapter || 'Terbaru')) || 'Terbaru',
      coverUrl: rawImg,
      fallbackCoverUrls: buildComicCoverCandidates(rawImg),
      rating: row?.rating ? String(row.rating) : '-',
      isColored: type !== 'Manga' || /warna|berwarna/i.test(title),
      updatedAtLabel: row?.date ? String(row.date) : undefined,
      provider: 'sanka-bacakomik',
      sourceLabel: 'Bacakomik',
      sourceBaseUrl: BACAKOMIK_WEB_BASE
    });
  }
  return out;
}

export function normalizeSankaBacakomikDetail(json: any, fallbackSlug: string): ComicSeriesDetail | null {
  const d = json?.detail;
  if (!d || typeof d !== 'object' || !d.title) return null;
  const slug = normalizeComicSlug(fallbackSlug);
  const title = cleanComicTitle(d.title);
  const rawImg = sanitizeComicImageUrl(d.cover || d.image);
  const type = normalizeComicType(d.type, title);
  const rawChapters = Array.isArray(d.chapters) ? d.chapters : [];

  const chapters: ComicChapterLink[] = [];
  for (const ch of rawChapters) {
    const chSlug = normalizeComicSlug(ch?.slug);
    if (!chSlug) continue;
    const chTitle = stripHtmlTags(String(ch?.title || 'Chapter'));
    chapters.push({
      slug: chSlug,
      chapterNumber: formatChapterNumberLabel(chTitle, chSlug),
      chapterNumeric: extractChapterNumeric(chTitle, chSlug),
      title: chTitle || `Chapter ${formatChapterNumberLabel(chTitle, chSlug)}`,
      releaseDate: stripHtmlTags(String(ch?.date || '')),
      provider: 'sanka-bacakomik',
      sourceLabel: 'Bacakomik'
    });
  }

  return {
    slug,
    title,
    altTitle: stripHtmlTags(String(d.otherTitle || '')),
    coverUrl: rawImg,
    fallbackCoverUrls: buildComicCoverCandidates(rawImg),
    synopsis: stripHtmlTags(String(d.synopsis || '')) || 'Sinopsis belum tersedia.',
    status: stripHtmlTags(String(d.status || 'Ongoing')) || 'Ongoing',
    type,
    author: stripHtmlTags(String(d.author || 'Tidak diketahui')) || 'Tidak diketahui',
    illustrator: stripHtmlTags(String(d.artist || '')),
    released: stripHtmlTags(String(d.release || '')),
    rating: d.rating ? String(d.rating) : '-',
    genres: extractGenreNames(d.genres),
    isColored: type !== 'Manga',
    chapters: sortAndDedupeChapters(chapters),
    provider: 'sanka-bacakomik',
    sourceLabel: 'Bacakomik',
    sourceBaseUrl: BACAKOMIK_WEB_BASE
  };
}

export function normalizeSankaBacakomikChapter(json: any, fallbackSlug: string): ComicChapterData | null {
  if (!json || typeof json !== 'object') return null;
  const rawImgs = Array.isArray(json.images) ? json.images : [];
  const images: ComicPageImage[] = [];

  for (const raw of rawImgs) {
    const u = sanitizeComicImageUrl(raw, BACAKOMIK_WEB_BASE);
    if (!u || isComicPromoOrAdImage(u)) continue;
    images.push({
      index: images.length + 1,
      url: u,
      fallbackUrls: buildComicCoverCandidates(u),
      refererHint: BACAKOMIK_WEB_BASE
    });
  }

  if (images.length === 0) return null;

  const fullTitle = cleanComicTitle(json.title || 'Komik');
  const chNum = formatChapterNumberLabel(fullTitle, fallbackSlug);
  const seriesTitle = fullTitle.replace(/\s+Chapter\s+[\d.]+.*$/i, '').trim() || fullTitle;

  return {
    chapterSlug: fallbackSlug,
    seriesSlug: '',
    seriesTitle,
    chapterTitle: `Chapter ${chNum}`,
    chapterNumber: chNum,
    coverUrl: '',
    images,
    prevChapterSlug: '',
    nextChapterSlug: '',
    chapters: [],
    provider: 'sanka-bacakomik',
    sourceLabel: 'Bacakomik',
    sourceBaseUrl: BACAKOMIK_WEB_BASE
  };
}

function parseDirectMangaStreamDetailHtml(
  html: string,
  slug: string,
  provider: 'direct-komikindo' | 'direct-bacakomik',
  baseOrigin: string,
  sourceLabel: string
): ComicSeriesDetail | null {
  const titleMatch =
    html.match(/<h1[^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i) ||
    html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (!titleMatch?.[1]) return null;
  const title = cleanComicTitle(titleMatch[1]);

  const coverMatch =
    html.match(/<div\b[^>]*class=["'][^"']*\bthumb\b[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*src=["']([^"']+)["']/i) ||
    html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
  const rawImg = sanitizeComicImageUrl(coverMatch?.[1] || '', baseOrigin);
  const coverUrl = upgradeComicCoverUrl(rawImg) || rawImg;

  const synMatch =
    html.match(/<div\b[^>]*class=["'][^"']*\bentry-content\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
    html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
  const synopsis = stripHtmlTags(synMatch?.[1] || '') || 'Sinopsis belum tersedia.';

  const typeMatch = html.match(/Jenis Komik\s*:?\s*<\/b>\s*([^<\n]+)/i) || html.match(/Type\s*:?\s*<\/b>\s*([^<\n]+)/i);
  const statusMatch = html.match(/Status\s*:?\s*<\/b>\s*([^<\n]+)/i);
  const authorMatch = html.match(/Pengarang\s*:?\s*<\/b>\s*([^<\n]+)/i) || html.match(/Author\s*:?\s*<\/b>\s*([^<\n]+)/i);
  const type = normalizeComicType(stripHtmlTags(typeMatch?.[1] || ''), title);

  const genres: string[] = [];
  const genreSec = html.match(/<div\b[^>]*class=["'][^"']*\bgenre-info\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  if (genreSec?.[1]) {
    for (const gm of genreSec[1].matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)) {
      const g = stripHtmlTags(gm[1]);
      if (g && !genres.includes(g)) genres.push(g);
    }
  }

  const chapters: ComicChapterLink[] = [];
  const chListIdx = html.search(/id=["']chapter_list["']/i);
  const chScope = chListIdx >= 0 ? html.slice(chListIdx, chListIdx + 240_000) : '';
  const chEndIdx = chScope.search(/<\/div>\s*(?:<\/div>|<!--|<div\b[^>]*id=["'](?:comments?|related))/i);
  const chBox = chEndIdx > 0 ? chScope.slice(0, chEndIdx) : chScope;
  if (chBox) {
    const liMatches = chBox.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi);
    for (const li of liMatches) {
      const liHtml = li[1];
      const aMatch = liHtml.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
      if (!aMatch?.[1]) continue;
      const chSlug = normalizeComicSlug(aMatch[1]);
      if (!chSlug) continue;
      const chText = stripHtmlTags(aMatch[2]).replace(/\s+/g, ' ').trim();
      const dtMatch = liHtml.match(/<span\b[^>]*class=["'][^"']*\bdt\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
      const chNumStr = formatChapterNumberLabel(chText, chSlug);
      chapters.push({
        slug: chSlug,
        chapterNumber: chNumStr,
        chapterNumeric: extractChapterNumeric(chText, chSlug),
        title: chText || `Chapter ${chNumStr}`,
        releaseDate: stripHtmlTags(dtMatch?.[1] || ''),
        provider,
        sourceLabel
      });
    }
  }

  return {
    slug,
    title,
    altTitle: '',
    coverUrl,
    fallbackCoverUrls: buildComicCoverCandidates(rawImg),
    synopsis,
    status: stripHtmlTags(statusMatch?.[1] || 'Ongoing') || 'Ongoing',
    type,
    author: stripHtmlTags(authorMatch?.[1] || 'Tidak diketahui') || 'Tidak diketahui',
    rating: '-',
    genres,
    isColored: type !== 'Manga',
    chapters: sortAndDedupeChapters(chapters),
    provider,
    sourceLabel,
    sourceBaseUrl: baseOrigin
  };
}

export function parseDirectKomikindoDetailHtml(html: string, slug: string): ComicSeriesDetail | null {
  return parseDirectMangaStreamDetailHtml(html, slug, 'direct-komikindo', KOMIKINDO_WEB_BASE, 'Komikindo Mirror');
}

export function parseDirectBacakomikDetailHtml(html: string, slug: string): ComicSeriesDetail | null {
  return parseDirectMangaStreamDetailHtml(html, slug, 'direct-bacakomik', BACAKOMIK_WEB_BASE, 'Bacakomik Mirror');
}

function parseDirectMangaStreamChapterHtml(
  html: string,
  chapterSlug: string,
  provider: 'direct-komikindo' | 'direct-bacakomik',
  baseOrigin: string,
  sourceLabel: string
): ComicChapterData | null {
  const images = collectChapterImagesFromHtml(html, baseOrigin, `${baseOrigin}/`, [
    /id=["']chimg-auh["']/i,
    /class=["'][^"']*\bmain-reading-area\b[^"']*["']/i,
    /class=["'][^"']*\breader-area\b[^"']*["']/i,
    /id=["']readerarea["']/i
  ]);
  if (images.length === 0) return null;

  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const fullTitle = cleanComicTitle(h1Match?.[1] || chapterSlug.replace(/-/g, ' '));
  const chNum = formatChapterNumberLabel(fullTitle, chapterSlug);
  const seriesLink =
    html.match(/<div\b[^>]*class=["'][^"']*\ballc\b[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*href=["']([^"']+)["']/i) ||
    html.match(/href=["']https?:\/\/(?:komikindo\.ch|bacakomik\.my)\/komik\/([^/"']+)\/?["']/i);
  const seriesSlug = normalizeComicSlug(seriesLink?.[1] || '');
  const prevMatch = html.match(/rel=["']prev["'][^>]*href=["']([^"']+)["']/i)
    || html.match(/<a[^>]*class=["'][^"']*\bch-prev-btn\b[^"']*["'][^>]*href=["']([^"']+)["']/i);
  const nextMatch = html.match(/rel=["']next["'][^>]*href=["']([^"']+)["']/i)
    || html.match(/<a[^>]*class=["'][^"']*\bch-next-btn\b[^"']*["'][^>]*href=["']([^"']+)["']/i);

  const prevChapterSlug = normalizeComicSlug(prevMatch?.[1] || '');
  const nextChapterSlug = normalizeComicSlug(nextMatch?.[1] || '');

  return {
    chapterSlug,
    seriesSlug,
    seriesTitle: fullTitle.replace(/\s+Chapter\s+[\d.]+.*$/i, '').trim() || fullTitle,
    chapterTitle: `Chapter ${chNum}`,
    chapterNumber: chNum,
    coverUrl: '',
    images,
    prevChapterSlug,
    prevChapterProvider: prevChapterSlug ? provider : undefined,
    nextChapterSlug,
    nextChapterProvider: nextChapterSlug ? provider : undefined,
    chapters: [],
    provider,
    sourceLabel,
    sourceBaseUrl: baseOrigin
  };
}

export function parseDirectKomikindoChapterHtml(html: string, chapterSlug: string): ComicChapterData | null {
  return parseDirectMangaStreamChapterHtml(html, chapterSlug, 'direct-komikindo', KOMIKINDO_WEB_BASE, 'Komikindo Mirror');
}

export function parseDirectBacakomikChapterHtml(html: string, chapterSlug: string): ComicChapterData | null {
  return parseDirectMangaStreamChapterHtml(html, chapterSlug, 'direct-bacakomik', BACAKOMIK_WEB_BASE, 'Bacakomik Mirror');
}

// ==================== 5. SANKA SHINIGAMI OPTIONAL FEED ====================

export function normalizeSankaShinigamiFeed(json: any): ComicCardItem[] {
  const list = Array.isArray(json?.data) ? json.data : Array.isArray(json?.komikList) ? json.komikList : [];
  const out: ComicCardItem[] = [];
  for (const row of list) {
    const slug = normalizeComicSlug(row?.manga_id || row?.slug || row?.id);
    const title = cleanComicTitle(row?.title);
    if (!slug || !title) continue;
    const rawImg = sanitizeComicImageUrl(
      row?.cover_image_url || row?.cover_portrait_url || row?.cover_portrait || row?.cover || row?.image
    );
    const type = normalizeComicType(row?.country_id === 'KR' || row?.country === 'KR' ? 'Manhwa' : row?.country_id === 'CN' || row?.country === 'CN' ? 'Manhua' : row?.type, title);
    const chNum = row?.latest_chapter_number
      ? `Chapter ${row.latest_chapter_number}`
      : row?.latest_chapter?.chapter_number
        ? `Chapter ${row.latest_chapter.chapter_number}`
        : String(row?.chapter || 'Terbaru');

    out.push({
      slug,
      title,
      type,
      status: 'Ongoing',
      latestChapter: chNum,
      coverUrl: rawImg,
      fallbackCoverUrls: buildComicCoverCandidates(rawImg),
      rating: row?.user_rate ? String(row.user_rate) : row?.rating ? String(row.rating) : '-',
      isColored: type !== 'Manga',
      provider: 'sanka-shinigami',
      sourceLabel: 'Shinigami',
      sourceBaseUrl: 'https://shinigami.asia'
    });
  }
  return out;
}

export function normalizeSankaShinigamiDetail(json: any, fallbackSlug: string): ComicSeriesDetail | null {
  const d = json?.data || json;
  if (!d || typeof d !== 'object' || !d.title) return null;
  const slug = normalizeComicSlug(d.manga_id || fallbackSlug);
  const title = cleanComicTitle(d.title);
  const rawImg = sanitizeComicImageUrl(
    d.cover_portrait || d.cover || d.cover_image_url || d.cover_portrait_url || d.image
  );
  const country = String(d.country_id || d.country || '').toUpperCase();
  const type = normalizeComicType(country === 'KR' ? 'Manhwa' : country === 'CN' ? 'Manhua' : d.type || d.format, title);

  const rawChapters = Array.isArray(d.chapters) ? d.chapters : [];
  const chapters: ComicChapterLink[] = [];
  for (const ch of rawChapters) {
    const chSlug = normalizeComicSlug(ch?.chapter_id || ch?.slug);
    if (!chSlug) continue;
    const chNum = ch?.chapter_number ?? extractChapterNumeric(ch?.chapter_title || '', chSlug);
    const chNumStr = String(chNum || '1');
    chapters.push({
      slug: chSlug,
      chapterNumber: chNumStr,
      chapterNumeric: Number(chNum) || 0,
      title: stripHtmlTags(String(ch?.chapter_title || `Chapter ${chNumStr}`)),
      releaseDate: stripHtmlTags(String(ch?.release_date || '')),
      provider: 'sanka-shinigami',
      sourceLabel: 'Shinigami'
    });
  }

  const authorList = Array.isArray(d.authors)
    ? extractGenreNames(d.authors)
    : Array.isArray(d.taxonomy?.Author)
      ? extractGenreNames(d.taxonomy.Author)
      : [];
  const statusRaw = String(d.status ?? '').toLowerCase();
  const status =
    d.status === 1 || statusRaw === 'ongoing' || statusRaw === 'publishing'
      ? 'Ongoing'
      : statusRaw === 'completed' || statusRaw === 'finished' || d.status === 2
        ? 'Completed'
        : 'Ongoing';

  return {
    slug,
    title,
    altTitle: stripHtmlTags(String(d.alternative_title || '')),
    coverUrl: rawImg,
    fallbackCoverUrls: buildComicCoverCandidates(rawImg),
    synopsis: stripHtmlTags(String(d.description || '')) || 'Sinopsis belum tersedia.',
    status,
    type,
    author: authorList.join(', ') || 'Tidak diketahui',
    rating: d.user_rate ? String(d.user_rate) : d.rating ? String(d.rating) : '-',
    genres: extractGenreNames(d.genres || d.taxonomy?.Genre),
    isColored: type !== 'Manga',
    chapters: sortAndDedupeChapters(chapters),
    provider: 'sanka-shinigami',
    sourceLabel: 'Shinigami',
    sourceBaseUrl: 'https://shinigami.asia'
  };
}
