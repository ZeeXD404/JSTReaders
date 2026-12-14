export type ComicMediaKind = 'Manga' | 'Manhua' | 'Manhwa' | 'Semua';

export type ComicKindFilter = 'Semua' | 'Manhwa' | 'Manga' | 'Manhua' | 'Berwarna';

export type ComicStatusFilter = 'Semua' | 'Ongoing' | 'Tamat';

export type ComicSortMode = 'latest' | 'popular' | 'rating' | 'title';

export type ComicLibraryCategory = 'Semua' | 'Sedang Dibaca' | 'Selesai' | 'Manhwa' | 'Manga' | 'Manhua';

export interface ComicGenreOption {
  slug: string;
  label: string;
  komikuSlug?: string;
  komikindoSlug?: string;
  bacakomikSlug?: string;
}

export type ComicProviderId =
  | 'sanka-komiku'
  | 'direct-komiku'
  | 'sanka-komikindo'
  | 'direct-komikindo'
  | 'sanka-bacakomik'
  | 'direct-bacakomik'
  | 'sanka-shinigami';

export type ComicReadingMode = 'webtoon' | 'paged-ltr' | 'paged-rtl';

export type ComicReaderBgTone = 'amoled' | 'dark' | 'sepia';

export interface ComicCardItem {
  slug: string;
  title: string;
  altTitle?: string;
  type: Exclude<ComicMediaKind, 'Semua'>;
  status: string;
  latestChapter: string;
  latestChapterSlug?: string;
  coverUrl: string;
  fallbackCoverUrls?: string[];
  rating: string;
  isColored?: boolean;
  updatedAtLabel?: string;
  genres?: string[];
  provider: ComicProviderId;
  sourceLabel: string;
  sourceBaseUrl: string;
}

export interface ComicHomePayload {
  popular: ComicCardItem[];
  latest: ComicCardItem[];
  page: number;
  hasNextPage: boolean;
  activeSources: string[];
  failedSources: string[];
  activeGenre?: string;
  activeStatus?: ComicStatusFilter;
  activeSort?: ComicSortMode;
}

export interface ComicSearchPayload {
  items: ComicCardItem[];
  query: string;
  page: number;
  hasNextPage: boolean;
  activeSources: string[];
}

export interface ComicChapterLink {
  slug: string;
  chapterNumber: string;
  chapterNumeric: number;
  title: string;
  releaseDate: string;
  provider: ComicProviderId;
  sourceLabel?: string;
  alternateSources?: Array<{
    provider: ComicProviderId;
    slug: string;
    sourceLabel: string;
  }>;
}

export interface ComicSeriesMirror {
  provider: ComicProviderId;
  sourceLabel: string;
  slug: string;
  chapterCount: number;
}

export interface ComicSeriesDetail {
  slug: string;
  title: string;
  altTitle: string;
  coverUrl: string;
  fallbackCoverUrls?: string[];
  synopsis: string;
  status: string;
  type: Exclude<ComicMediaKind, 'Semua'>;
  author: string;
  illustrator?: string;
  released?: string;
  rating: string;
  genres: string[];
  isColored?: boolean;
  chapters: ComicChapterLink[];
  provider: ComicProviderId;
  sourceLabel: string;
  sourceBaseUrl: string;
  availableMirrors?: ComicSeriesMirror[];
}

export interface ComicPageImage {
  index: number;
  url: string;
  fallbackUrls: string[];
  refererHint?: string;
}

export interface ComicChapterMirrorInfo {
  provider: ComicProviderId;
  sourceLabel: string;
  chapterSlug: string;
  imageCount: number;
}

export interface ComicChapterData {
  chapterSlug: string;
  seriesSlug: string;
  seriesTitle: string;
  chapterTitle: string;
  chapterNumber: string;
  coverUrl: string;
  images: ComicPageImage[];
  prevChapterSlug: string;
  prevChapterProvider?: ComicProviderId;
  nextChapterSlug: string;
  nextChapterProvider?: ComicProviderId;
  chapters: ComicChapterLink[];
  provider: ComicProviderId;
  sourceLabel: string;
  sourceBaseUrl: string;
  mirrors?: ComicChapterMirrorInfo[];
}

export interface ComicLibraryEntry {
  key: string;
  slug: string;
  provider: ComicProviderId;
  title: string;
  coverUrl: string;
  type: Exclude<ComicMediaKind, 'Semua'>;
  status?: string;
  genres?: string[];
  category?: Exclude<ComicLibraryCategory, 'Semua' | 'Manhwa' | 'Manga' | 'Manhua'>;
  latestChapter: string;
  addedAtMs: number;
}

export interface ComicHistoryEntry {
  key: string;
  seriesSlug: string;
  provider: ComicProviderId;
  seriesTitle: string;
  coverUrl: string;
  type: Exclude<ComicMediaKind, 'Semua'>;
  lastChapterSlug: string;
  lastChapterTitle: string;
  lastChapterProvider: ComicProviderId;
  pageIndex: number;
  totalPages: number;
  updatedAtMs: number;
}

export interface ComicReaderSettings {
  mode: ComicReadingMode;
  widthPercent: number;
  bgTone: ComicReaderBgTone;
  showPageIndicator: boolean;
}
