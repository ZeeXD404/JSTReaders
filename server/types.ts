export type ComicType = 'manga' | 'manhwa' | 'manhua' | 'unknown';
export type ProviderId = 'komiku' | 'mangadex' | 'shinigami' | 'aquareader' | 'custom';
export type ProviderSelection = 'auto' | ProviderId;

export interface AppSourceConfig {
  activeProvider: ProviderSelection;
  customApiUrl: string;
  updatedAt: number;
  updatedBy: string;
}

export interface ComicSummary {
  id: string; // "<provider>:<rawId>"
  rawId: string;
  provider: ProviderId;
  title: string;
  coverUrl: string;
  fallbackCoverUrl?: string;
  type: ComicType;
  genres: string[];
  status?: string;
  latestChapter?: string;
  latestChapterNumber?: string;
  updatedAt?: string;
  description?: string;
  isColored?: boolean;
  rating?: string;
}

export interface ChapterItem {
  id: string; // "<provider>:<rawChapterId>"
  rawId: string;
  provider: ProviderId;
  number: string;
  numericOrder: number;
  title: string;
  uploadedAt?: string;
  scanlator?: string;
  pagesCount?: number;
}

export interface ComicDetail extends ComicSummary {
  alternativeTitle?: string;
  author?: string;
  artist?: string;
  chapters: ChapterItem[];
  mergedProviders?: ProviderId[];
  similarComics?: ComicSummary[];
}

export interface ChapterPageImage {
  index: number;
  url: string;
  fallbackUrl?: string;
  dataSaverUrl?: string;
}

export interface ChapterPagesResponse {
  chapterId: string;
  provider: ProviderId;
  comicTitle: string;
  comicId: string;
  chapterNumber: string;
  chapterTitle: string;
  pages: ChapterPageImage[];
  prevChapterId: string | null;
  nextChapterId: string | null;
  expiresAt?: number;
}

export interface ProviderHealth {
  id: ProviderId;
  name: string;
  status: 'healthy' | 'degraded' | 'cooldown';
  lastSuccessAt: number | null;
  lastError: string | null;
  cooldownUntil: number | null;
  latencyMs: number | null;
}
