import axios from 'axios';
import type {
  ChapterItem,
  ChapterPagesResponse,
  ComicDetail,
  ComicSummary,
  ComicType,
} from '../types';

const BASE_URL = 'https://app.shinigami.asia';
const API_URL = 'https://api.shngm.io';
const CDN_URL = 'https://storage.shngm.id';

function randomToken(len = 12): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function getApiHeaders(): Record<string, string> {
  return {
    Accept: 'application/json',
    DNT: '1',
    Origin: BASE_URL,
    Referer: `${BASE_URL}/`,
    'Sec-GPC': '1',
    'X-Requested-With': randomToken(14),
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  };
}

function proxyImg(url?: string): string {
  if (!url) return '';
  return `/api/image-proxy?url=${encodeURIComponent(url)}&provider=shinigami`;
}

function inferType(formatStr?: string): ComicType {
  const lower = (formatStr || '').toLowerCase();
  if (lower.includes('manhua')) return 'manhua';
  if (lower.includes('manhwa')) return 'manhwa';
  if (lower.includes('manga')) return 'manga';
  return 'manhwa';
}

export async function getShinigamiCatalog(options: {
  sort?: 'popular' | 'latest' | 'colored';
  page?: number;
}): Promise<ComicSummary[]> {
  const { sort = 'popular', page = 1 } = options;
  const res = await axios.get(`${API_URL}/v1/manga/list`, {
    params: {
      page,
      page_size: 24,
      sort: sort === 'latest' ? 'latest' : 'popularity',
    },
    headers: getApiHeaders(),
    timeout: 9000,
  });

  const rows = res.data?.data;
  if (!Array.isArray(rows)) {
    throw new Error('Shinigami API returned invalid payload');
  }

  return rows.map((item: any) => ({
    id: `shinigami:${item.manga_id}`,
    rawId: String(item.manga_id),
    provider: 'shinigami' as const,
    title: item.title || 'Tanpa Judul',
    coverUrl: proxyImg(item.cover_image_url || item.cover_portrait_url || ''),
    type: inferType(item.country_id || item.format),
    genres: Array.isArray(item.taxonomy?.Genre)
      ? item.taxonomy.Genre.map((g: any) => g.name).filter(Boolean)
      : [],
    status: item.status === 2 ? 'Tamat' : 'Berlangsung',
    latestChapter: item.latest_chapter_number
      ? `Ch. ${item.latest_chapter_number}`
      : undefined,
    latestChapterNumber: item.latest_chapter_number
      ? String(item.latest_chapter_number)
      : undefined,
  }));
}

export async function searchShinigami(keyword: string): Promise<ComicSummary[]> {
  const res = await axios.get(`${API_URL}/v1/manga/list`, {
    params: {
      page: 1,
      page_size: 24,
      q: keyword,
    },
    headers: getApiHeaders(),
    timeout: 9000,
  });

  const rows = res.data?.data;
  if (!Array.isArray(rows)) return [];

  return rows.map((item: any) => ({
    id: `shinigami:${item.manga_id}`,
    rawId: String(item.manga_id),
    provider: 'shinigami' as const,
    title: item.title || 'Tanpa Judul',
    coverUrl: proxyImg(item.cover_image_url || item.cover_portrait_url || ''),
    type: inferType(item.country_id || item.format),
    genres: [],
  }));
}

export async function getShinigamiDetail(mangaId: string): Promise<ComicDetail> {
  const cleanId = mangaId.replace(/^shinigami:/, '');
  const [detailRes, chRes] = await Promise.all([
    axios.get(`${API_URL}/v1/manga/detail/${cleanId}`, {
      headers: getApiHeaders(),
      timeout: 10000,
    }),
    axios.get(`${API_URL}/v1/chapter/${cleanId}/list`, {
      params: { page_size: 3000 },
      headers: getApiHeaders(),
      timeout: 10000,
    }),
  ]);

  const data = detailRes.data?.data;
  if (!data) throw new Error('Shinigami detail not found');

  const taxonomy = data.taxonomy || {};
  const authors = (taxonomy.Author || []).map((a: any) => a.name).join(', ');
  const artists = (taxonomy.Artist || []).map((a: any) => a.name).join(', ');
  const genres = (taxonomy.Genre || []).map((g: any) => g.name).filter(Boolean);
  const format = (taxonomy.Format || []).map((f: any) => f.name).join(', ');

  const rawChapters =
    (Array.isArray(chRes.data) && chRes.data) ||
    chRes.data?.chapter_list ||
    chRes.data?.data ||
    [];

  const chapters: ChapterItem[] = rawChapters.map((item: any) => {
    const num = String(item.chapter_number || item.number || item.name || '0').replace(
      /\.0$/,
      ''
    );
    const chId = String(item.chapter_id || item.id);
    const chTitle = item.chapter_title || item.title;
    return {
      id: `shinigami:${chId}`,
      rawId: chId,
      provider: 'shinigami' as const,
      number: num,
      numericOrder: parseFloat(num) || 0,
      title: chTitle ? `Ch. ${num} · ${chTitle}` : `Chapter ${num}`,
      uploadedAt: item.release_date
        ? new Date(item.release_date).toLocaleDateString('id-ID')
        : undefined,
      scanlator: 'Tim JST Readers',
    };
  });

  chapters.sort((a, b) => b.numericOrder - a.numericOrder);

  return {
    id: `shinigami:${cleanId}`,
    rawId: cleanId,
    provider: 'shinigami',
    title: data.title || 'Tanpa Judul',
    coverUrl: proxyImg(data.cover_image_url || data.cover_portrait_url || ''),
    type: inferType(format),
    genres,
    status: data.status === 2 ? 'Tamat' : 'Berlangsung',
    author: authors || 'Tidak Diketahui',
    artist: artists || undefined,
    description: data.description || '',
    chapters,
  };
}

export async function getShinigamiChapterPages(
  chapterId: string
): Promise<ChapterPagesResponse> {
  const cleanId = chapterId.replace(/^shinigami:/, '');
  const res = await axios.get(`${API_URL}/v1/chapter/detail/${cleanId}`, {
    headers: getApiHeaders(),
    timeout: 12000,
  });

  const d = res.data?.data;
  let baseUrl = CDN_URL;
  let path = '';
  let pages: string[] = [];

  if (d?.chapter) {
    baseUrl = d.base_url || d.base_url_low || CDN_URL;
    path = d.chapter.path || '';
    pages = d.chapter.data || [];
  } else if (res.data?.page_list?.chapter_page) {
    const pl = res.data.page_list.chapter_page;
    path = pl.path || '';
    pages = pl.pages || [];
  }

  if (!pages.length) {
    throw new Error('Halaman chapter tidak tersedia');
  }

  return {
    chapterId: `shinigami:${cleanId}`,
    provider: 'shinigami',
    comicTitle: d?.manga_title || 'Komik',
    comicId: d?.manga_id ? `shinigami:${d.manga_id}` : '',
    chapterNumber: String(d?.chapter_number || '1'),
    chapterTitle: `Chapter ${d?.chapter_number || '1'}`,
    pages: pages.map((file, index) => ({
      index,
      url: proxyImg(`${baseUrl}${path}${file}`),
    })),
    prevChapterId: d?.prev_chapter_id ? `shinigami:${d.prev_chapter_id}` : null,
    nextChapterId: d?.next_chapter_id ? `shinigami:${d.next_chapter_id}` : null,
  };
}
