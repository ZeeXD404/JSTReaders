export type ComicType = 'manga' | 'manhwa' | 'manhua' | 'unknown';
export type ProviderId = 'komiku' | 'mangadex' | 'shinigami' | 'aquareader' | 'custom';
export type ProviderSelection = 'auto' | ProviderId;
export type LibraryCategory = 'reading' | 'plan' | 'completed' | 'favorites' | 'hidden';
export type NavTab = 'library' | 'updates' | 'browse' | 'history' | 'settings' | 'owner';

export interface AppSourceConfig {
  activeProvider: ProviderSelection;
  customApiUrl: string;
  updatedAt?: number;
  updatedBy?: string;
}

export interface ComicSummary {
  id: string;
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
  id: string;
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

export interface LibraryEntry {
  comicId: string;
  title: string;
  coverUrl: string;
  provider: ProviderId;
  type: ComicType;
  category: LibraryCategory;
  latestChapter?: string;
  addedAtMs: number;
  updatedAtMs: number;
}

export interface ReadingHistoryItem {
  comicId: string;
  title: string;
  coverUrl: string;
  provider: ProviderId;
  type: ComicType;
  lastChapterId: string;
  lastChapterNumber: string;
  lastChapterTitle: string;
  lastPageIndex: number;
  totalPages: number;
  scrollRatio: number;
  recentChapterIds: string[];
  updatedAtMs: number;
}

export interface UserPreferences {
  theme: 'dark' | 'light';
  readerMode: 'auto' | 'vertical' | 'single' | 'double';
  readingDirection: 'rtl' | 'ltr';
  imageQuality: 'original' | 'saver';
  readerWidth: 'fit' | '800' | '1000';
  showHiddenCategory: boolean;
}

export interface ChapterComment {
  id: string;
  comicId: string;
  chapterKey: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAtMs: number;
}

export interface VisitorLogEntry {
  id: string;
  userId: string;
  email: string;
  ip: string;
  userAgent: string;
  visitedAtMs: number;
}

export interface BanEntry {
  id: string;
  target: string;
  reason: string;
  bannedBy: string;
  createdAtMs: number;
}
