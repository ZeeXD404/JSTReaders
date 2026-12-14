import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  Award,
  Bell,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Flame,
  Filter,
  History,
  Layers,
  Library,
  MessageSquare,
  MoreHorizontal,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Users,
  X
} from 'lucide-react';
import type {
  ComicCardItem,
  ComicChapterData,
  ComicChapterLink,
  ComicHistoryEntry,
  ComicHomePayload,
  ComicKindFilter,
  ComicLibraryCategory,
  ComicLibraryEntry,
  ComicProviderId,
  ComicReaderBgTone,
  ComicReaderSettings,
  ComicReadingMode,
  ComicSeriesDetail,
  ComicSortMode,
  ComicStatusFilter
} from '../../shared/comicTypes';
import {
  COMIC_GENRE_CATALOG,
  findComicGenreOption
} from '../../shared/comicSources';
import type {
  ChatGroupRecord,
  PublicProfile,
  WatchedEpisodeRecord
} from '../../services/communityService';
import { formatFriendlyError } from '../../services/communityService';
import {
  buildComicSeriesKey,
  clearComicClientCache,
  clearComicHistory,
  fetchComicChapter,
  fetchComicHome,
  fetchComicSeriesDetail,
  getComicHistory,
  getComicLibrary,
  getComicReaderSettings,
  getLocalReadChapterKeys,
  isComicInLibrary,
  recordComicReadProgress,
  removeComicHistoryEntry,
  saveComicReaderSettings,
  searchComicCatalog,
  toggleComicLibrary,
  updateComicLibraryCategory
} from '../../services/comicService';
import { ComicChapterReader } from './ComicChapterReader';
import { ComicResilientImage, JstReadersLogo, JstReadersSplashScreen } from './ComicSharedUi';

export interface StartReadingPartyPayload {
  groupId: string;
  seriesSlug: string;
  seriesTitle: string;
  chapterSlug: string;
  chapterTitle: string;
  coverUrl: string;
  provider: ComicProviderId;
}

interface ComicReaderPanelProps {
  profile: PublicProfile;
  isMuted: boolean;
  isVerifiedAdmin?: boolean;
  isOwnerAdmin?: boolean;
  isStaff?: boolean;
  canStartParty: boolean;
  groups: ChatGroupRecord[];
  watchedEpisodes: WatchedEpisodeRecord[];
  watchedEpisodeKeys: Set<string>;
  onStartReadingPartyInGroup: (payload: StartReadingPartyPayload) => Promise<void>;
  onShareComicToChat?: (summaryText: string) => Promise<void>;
  onExpGranted?: (exp: number, seriesTitle: string, chapterTitle: string) => void;
  onExitComics?: () => void;
  onOpenProfile?: () => void;
  onOpenStore?: () => void;
  onOpenOwnerPanel?: () => void;
  onSignOut?: () => void;
  onReadingViewChange?: (immersive: boolean) => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
  skipSplash?: boolean;
}

type KomikkuMainTab = 'library' | 'updates' | 'history' | 'browse' | 'more';
type BrowseSubTab = 'catalog' | 'genres';

const KOMIKKU_TABS: { id: KomikkuMainTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'library', label: 'Pustaka', icon: Library },
  { id: 'updates', label: 'Pembaruan', icon: Bell },
  { id: 'history', label: 'Riwayat', icon: History },
  { id: 'browse', label: 'Jelajah', icon: Compass },
  { id: 'more', label: 'Lainnya', icon: MoreHorizontal }
];

const KIND_FILTERS: { id: ComicKindFilter; label: string }[] = [
  { id: 'Semua', label: 'Semua' },
  { id: 'Manhwa', label: 'Manhwa (KR)' },
  { id: 'Manga', label: 'Manga (JP)' },
  { id: 'Manhua', label: 'Manhua (CN)' },
  { id: 'Berwarna', label: 'Berwarna' }
];

const STATUS_FILTERS: { id: ComicStatusFilter; label: string }[] = [
  { id: 'Semua', label: 'Semua Status' },
  { id: 'Ongoing', label: 'Ongoing' },
  { id: 'Tamat', label: 'Tamat' }
];

const SORT_OPTIONS: { id: ComicSortMode; label: string }[] = [
  { id: 'latest', label: 'Terbaru' },
  { id: 'popular', label: 'Populer' },
  { id: 'rating', label: 'Rating Tertinggi' },
  { id: 'title', label: 'Judul A-Z' }
];

const LIBRARY_CATEGORIES: { id: ComicLibraryCategory; label: string }[] = [
  { id: 'Semua', label: 'Semua' },
  { id: 'Sedang Dibaca', label: 'Sedang Dibaca' },
  { id: 'Selesai', label: 'Selesai' },
  { id: 'Manhwa', label: 'Manhwa' },
  { id: 'Manga', label: 'Manga' },
  { id: 'Manhua', label: 'Manhua' }
];

const QUICK_SEARCH_TERMS = [
  'Solo Leveling',
  'Nano Machine',
  'Lookism',
  'Omniscient Reader',
  'Magic Emperor',
  'One Piece'
];

const FEATURED_GENRE_SLUGS = [
  'action',
  'fantasy',
  'isekai',
  'martial-arts',
  'reincarnation',
  'romance',
  'wuxia',
  'comedy',
  'drama',
  'horror',
  'mystery',
  'sci-fi'
];

const NO_SCROLLBAR =
  '[&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]';

function cleanComicText(raw: string): string {
  const s = String(raw || '');
  if (!s) return '';
  return s
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function formatHistoryDateGroup(ts: number): 'Hari Ini' | 'Kemarin' | 'Sebelumnya' {
  const now = new Date();
  const d = new Date(ts);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  if (ts >= startToday) return 'Hari Ini';
  if (ts >= startYesterday) return 'Kemarin';
  if (d.getTime() > 0) return 'Sebelumnya';
  return 'Sebelumnya';
}

function formatClockTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ComicReaderPanel: React.FC<ComicReaderPanelProps> = ({
  profile,
  isMuted,
  isVerifiedAdmin = false,
  isOwnerAdmin = false,
  isStaff = false,
  canStartParty,
  groups,
  watchedEpisodes,
  watchedEpisodeKeys,
  onStartReadingPartyInGroup,
  onShareComicToChat,
  onExpGranted,
  onExitComics,
  onOpenProfile,
  onOpenStore,
  onOpenOwnerPanel,
  onSignOut,
  onReadingViewChange,
  onRegisterBackHandler,
  skipSplash = false
}) => {
  // Optional splash on entry (skipped if parent app already ran splash)
  const [showSplash, setShowSplash] = useState(!skipSplash);
  const [splashStatus, setSplashStatus] = useState('Menyiapkan perpustakaan JSTReaders...');

  const [subView, setSubView] = useState<'main' | 'series' | 'reader'>('main');
  const chapterBackHandlerRef = useRef<(() => boolean) | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onReadingViewChange?.(subView === 'series' || subView === 'reader');
  }, [subView, onReadingViewChange]);

  useEffect(() => {
    return () => {
      onReadingViewChange?.(false);
    };
  }, [onReadingViewChange]);
  const [mainTab, setMainTab] = useState<KomikkuMainTab>('browse');
  const [browseSubTab, setBrowseSubTab] = useState<BrowseSubTab>('catalog');

  // Browse Filters (Auto-source locked & hidden on 'all')
  const [kindFilter, setKindFilter] = useState<ComicKindFilter>('Semua');
  const [genreFilter, setGenreFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<ComicStatusFilter>('Semua');
  const [sortMode, setSortMode] = useState<ComicSortMode>('latest');
  const lockedProvider: 'all' = 'all';
  const [showFilterModal, setShowFilterModal] = useState(false);

  const [homeData, setHomeData] = useState<ComicHomePayload | null>(null);
  const [homePage, setHomePage] = useState(1);
  const [loadingHome, setLoadingHome] = useState(false);

  // Global Search State
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<ComicCardItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [lastQuery, setLastQuery] = useState('');
  const [isSearchActive, setIsSearchActive] = useState(false);

  // Library, History & Settings State
  const [libraryItems, setLibraryItems] = useState<ComicLibraryEntry[]>(() => getComicLibrary());
  const [libraryCategory, setLibraryCategory] = useState<ComicLibraryCategory>('Semua');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [historyItems, setHistoryItems] = useState<ComicHistoryEntry[]>(() => getComicHistory());
  const [historyQuery, setHistoryQuery] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [localReadKeys, setLocalReadKeys] = useState<Set<string>>(() => getLocalReadChapterKeys());
  const [readerSettings, setReaderSettings] = useState<ComicReaderSettings>(() => getComicReaderSettings());

  // Series & Reader State
  const [activeSeries, setActiveSeries] = useState<ComicSeriesDetail | null>(null);
  const [loadingSeries, setLoadingSeries] = useState(false);
  const [chapterQuery, setChapterQuery] = useState('');
  const [chapterSortAsc, setChapterSortAsc] = useState(false);

  const [activeChapter, setActiveChapter] = useState<ComicChapterData | null>(null);
  const [loadingChapter, setLoadingChapter] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [showPartyModal, setShowPartyModal] = useState(false);
  const [startingPartyGroupId, setStartingPartyGroupId] = useState<string | null>(null);
  const [sharingToChat, setSharingToChat] = useState(false);

  const pushBanner = (msg: string) => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    setStatusBanner(msg);
    bannerTimerRef.current = window.setTimeout(() => {
      setStatusBanner(null);
      bannerTimerRef.current = null;
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    const handleBack = () => {
      if (subView === 'reader') {
        if (chapterBackHandlerRef.current?.()) {
          return true;
        }
        setSubView(activeSeries ? 'series' : 'main');
        return true;
      }
      if (showPartyModal) {
        setShowPartyModal(false);
        return true;
      }
      if (subView === 'series') {
        setSubView('main');
        return true;
      }
      if (showFilterModal) {
        setShowFilterModal(false);
        return true;
      }
      if (mainTab === 'browse' && isSearchActive) {
        setIsSearchActive(false);
        return true;
      }
      if (mainTab !== 'browse') {
        setMainTab('browse');
        return true;
      }
      return false;
    };
    onRegisterBackHandler(handleBack);
    return () => onRegisterBackHandler(null);
  }, [
    onRegisterBackHandler,
    subView,
    activeSeries,
    showPartyModal,
    showFilterModal,
    mainTab,
    isSearchActive
  ]);

  const loadHome = async (
    page = 1,
    overrides?: {
      category?: ComicKindFilter;
      genre?: string;
      status?: ComicStatusFilter;
      sort?: ComicSortMode;
    }
  ) => {
    const activeCat = overrides?.category ?? kindFilter;
    const activeGenre = overrides?.genre !== undefined ? overrides.genre : genreFilter;
    const activeStatus = overrides?.status ?? statusFilter;
    const activeSort = overrides?.sort ?? sortMode;

    setLoadingHome(true);
    setErrorMsg(null);
    try {
      const res = await fetchComicHome(page, activeCat, lockedProvider, {
        genre: activeGenre,
        status: activeStatus,
        sort: activeSort
      });
      setHomeData(res);
      setHomePage(page);
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memuat katalog komik Sub Indo.'));
    } finally {
      setLoadingHome(false);
    }
  };

  // Run mandatory 6-second JSTReaders splash on initial mount + load catalog
  useEffect(() => {
    let mounted = true;
    const minDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, skipSplash ? 0 : 1200);
    });
    const initialLoad = fetchComicHome(1, 'Semua', 'all', {
      genre: '',
      status: 'Semua',
      sort: 'latest'
    })
      .then((res) => {
        if (!mounted) return;
        setHomeData(res);
        setHomePage(1);
        setSplashStatus('Katalog JSTReaders siap!');
      })
      .catch((err) => {
        if (!mounted) return;
        setErrorMsg(formatFriendlyError(err, 'Gagal memuat katalog awal. Klik Muat Ulang.'));
      });

    void Promise.all([minDelay, initialLoad]).then(() => {
      if (mounted) setShowSplash(false);
    });

    return () => {
      mounted = false;
    };
  }, []);

  const librarySlugSet = useMemo(() => {
    const s = new Set<string>();
    for (const item of libraryItems) {
      s.add(item.key);
      s.add(item.slug);
    }
    return s;
  }, [libraryItems]);

  const activeGenreObj = useMemo(() => findComicGenreOption(genreFilter), [genreFilter]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (kindFilter !== 'Semua') n += 1;
    if (genreFilter) n += 1;
    if (statusFilter !== 'Semua') n += 1;
    if (sortMode !== 'latest') n += 1;
    return n;
  }, [kindFilter, genreFilter, statusFilter, sortMode]);

  const applyBrowseFilters = (next: {
    category?: ComicKindFilter;
    genre?: string;
    status?: ComicStatusFilter;
    sort?: ComicSortMode;
  }) => {
    const cat = next.category ?? kindFilter;
    const gen = next.genre !== undefined ? next.genre : genreFilter;
    const st = next.status ?? statusFilter;
    const so = next.sort ?? sortMode;

    if (next.category !== undefined) setKindFilter(cat);
    if (next.genre !== undefined) setGenreFilter(gen);
    if (next.status !== undefined) setStatusFilter(st);
    if (next.sort !== undefined) setSortMode(so);

    setIsSearchActive(false);
    setBrowseSubTab('catalog');
    setMainTab('browse');
    setSubView('main');
    void loadHome(1, { category: cat, genre: gen, status: st, sort: so });
  };

  const resetAllFilters = () => {
    setKindFilter('Semua');
    setGenreFilter('');
    setStatusFilter('Semua');
    setSortMode('latest');
    setIsSearchActive(false);
    setBrowseSubTab('catalog');
    void loadHome(1, {
      category: 'Semua',
      genre: '',
      status: 'Semua',
      sort: 'latest'
    });
  };

  const handleOpenSeries = async (slug: string, providerHint?: ComicProviderId, titleHint?: string) => {
    setLoadingSeries(true);
    setErrorMsg(null);
    setChapterQuery('');
    setSubView('series');
    try {
      const detail = await fetchComicSeriesDetail(slug, providerHint, titleHint);
      setActiveSeries(detail);
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memuat detail komik.'));
      setSubView('main');
    } finally {
      setLoadingSeries(false);
    }
  };

  const handleOpenChapter = async (
    chapterSlug: string,
    providerHint?: ComicProviderId,
    seriesOverride?: ComicSeriesDetail
  ) => {
    const seriesCtx = seriesOverride || activeSeries;
    setLoadingChapter(true);
    setErrorMsg(null);
    setSubView('reader');
    try {
      const ch = await fetchComicChapter({
        chapterSlug,
        providerHint: providerHint || seriesCtx?.provider,
        seriesSlugHint: seriesCtx?.slug,
        seriesTitleHint: seriesCtx?.title
      });
      const hydrated: ComicChapterData = {
        ...ch,
        seriesSlug: ch.seriesSlug || seriesCtx?.slug || '',
        seriesTitle:
          ch.seriesTitle && ch.seriesTitle !== 'Komik'
            ? ch.seriesTitle
            : seriesCtx?.title || ch.seriesTitle,
        coverUrl: ch.coverUrl || seriesCtx?.coverUrl || '',
        chapters: ch.chapters.length > 0 ? ch.chapters : seriesCtx?.chapters || []
      };
      setActiveChapter(hydrated);

      const updatedHist = recordComicReadProgress({
        seriesSlug: hydrated.seriesSlug || seriesCtx?.slug || chapterSlug,
        provider: seriesCtx?.provider || hydrated.provider,
        seriesTitle: hydrated.seriesTitle || 'JST Readers',
        coverUrl: hydrated.coverUrl || seriesCtx?.coverUrl || '',
        type: seriesCtx?.type || 'Manhwa',
        lastChapterSlug: hydrated.chapterSlug,
        lastChapterTitle: hydrated.chapterTitle,
        lastChapterProvider: hydrated.provider,
        pageIndex: 1,
        totalPages: hydrated.images.length
      });
      setHistoryItems(updatedHist);
      setLocalReadKeys(getLocalReadChapterKeys());
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memuat halaman chapter.'));
      setSubView(seriesCtx ? 'series' : 'main');
    } finally {
      setLoadingChapter(false);
    }
  };

  const handleSearchSubmit = async (e?: React.FormEvent, overrideQ?: string) => {
    e?.preventDefault();
    const q = (overrideQ ?? searchInput).trim();
    if (!q) {
      setIsSearchActive(false);
      return;
    }
    if (overrideQ !== undefined) setSearchInput(overrideQ);
    setSearching(true);
    setIsSearchActive(true);
    setMainTab('browse');
    setBrowseSubTab('catalog');
    setErrorMsg(null);
    setLastQuery(q);
    try {
      const res = await searchComicCatalog(q, 1);
      setSearchResults(res.items);
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal mencari judul komik.'));
    } finally {
      setSearching(false);
    }
  };

  const handleToggleLibrarySeries = (det: ComicSeriesDetail) => {
    const isCompleted = /completed|tamat|selesai|end/i.test(det.status || '');
    const res = toggleComicLibrary({
      slug: det.slug,
      provider: det.provider,
      title: det.title,
      coverUrl: det.coverUrl,
      type: det.type,
      status: det.status,
      genres: det.genres.slice(0, 6),
      category: isCompleted ? 'Selesai' : 'Sedang Dibaca',
      latestChapter: det.chapters[0]?.title || 'Terbaru'
    });
    setLibraryItems(res.items);
    pushBanner(res.saved ? `"${det.title}" ditambahkan ke Pustaka.` : `"${det.title}" dihapus dari Pustaka.`);
  };

  const handleChangeLibraryCategory = (
    entryKey: string,
    cat: Exclude<ComicLibraryCategory, 'Semua' | 'Manhwa' | 'Manga' | 'Manhua'>
  ) => {
    const next = updateComicLibraryCategory(entryKey, cat);
    setLibraryItems(next);
    pushBanner(`Kategori diperbarui ke "${cat}".`);
  };

  const handleShareActiveSeries = async () => {
    if (!activeSeries || !onShareComicToChat || sharingToChat || isMuted) return;
    setSharingToChat(true);
    try {
      const latestCh = activeSeries.chapters[0]?.title || '';
      await onShareComicToChat(
        `📖 Rekomendasi ${activeSeries.type} Sub Indo di JSTReaders: "${activeSeries.title}"${latestCh ? ` (${latestCh})` : ''} — yuk baca bareng!`
      );
      pushBanner('Rekomendasi komik dibagikan ke ruang chat.');
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal membagikan ke chat.'));
    } finally {
      setSharingToChat(false);
    }
  };

  const handleConfirmStartParty = async (groupId: string) => {
    if (!activeSeries || activeSeries.chapters.length === 0) return;
    setStartingPartyGroupId(groupId);
    setErrorMsg(null);
    try {
      const firstOrLatest = activeSeries.chapters[0];
      await onStartReadingPartyInGroup({
        groupId,
        seriesSlug: activeSeries.slug,
        seriesTitle: activeSeries.title,
        chapterSlug: firstOrLatest.slug,
        chapterTitle: firstOrLatest.title,
        coverUrl: activeSeries.coverUrl,
        provider: firstOrLatest.provider
      });
      setShowPartyModal(false);
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memulai Baca Bareng di grup.'));
    } finally {
      setStartingPartyGroupId(null);
    }
  };

  const updateDefaultReaderSettings = (patch: Partial<ComicReaderSettings>) => {
    const next = { ...readerSettings, ...patch };
    setReaderSettings(next);
    saveComicReaderSettings(next);
    pushBanner('Pengaturan pembaca default disimpan.');
  };

  const handleExportLibraryJson = () => {
    if (!isOwnerAdmin) return;
    try {
      const dataStr = JSON.stringify({ library: libraryItems, history: historyItems }, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jstreaders-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushBanner('Backup Pustaka & Riwayat berhasil diunduh.');
    } catch {
      pushBanner('Gagal mengekspor cadangan.');
    }
  };

  const filteredChapters = useMemo(() => {
    if (!activeSeries) return [] as ComicChapterLink[];
    const q = chapterQuery.trim().toLowerCase();
    let list = activeSeries.chapters;
    if (q) {
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.chapterNumber.toLowerCase().includes(q) ||
          c.slug.toLowerCase().includes(q)
      );
    }
    return chapterSortAsc ? [...list].reverse() : list;
  }, [activeSeries, chapterQuery, chapterSortAsc]);

  const seriesHistoryEntry = useMemo(() => {
    if (!activeSeries) return null;
    const key = buildComicSeriesKey(activeSeries.title, activeSeries.slug);
    return historyItems.find((h) => h.key === key || h.seriesSlug === activeSeries.slug) || null;
  }, [activeSeries, historyItems]);

  const activeLibraryEntry = useMemo(() => {
    if (!activeSeries) return null;
    const key = buildComicSeriesKey(activeSeries.title, activeSeries.slug);
    return libraryItems.find((e) => e.key === key || e.slug === activeSeries.slug) || null;
  }, [activeSeries, libraryItems]);

  const filteredLibrary = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return libraryItems.filter((item) => {
      if (q && !item.title.toLowerCase().includes(q)) return false;
      if (libraryCategory === 'Semua') return true;
      if (libraryCategory === 'Sedang Dibaca') {
        if (item.category) return item.category === 'Sedang Dibaca';
        return !/completed|tamat|selesai|end/i.test(item.status || '');
      }
      if (libraryCategory === 'Selesai') {
        if (item.category) return item.category === 'Selesai';
        return /completed|tamat|selesai|end/i.test(item.status || '');
      }
      return item.type === libraryCategory;
    });
  }, [libraryItems, libraryCategory, libraryQuery]);

  const libraryUpdatesList = useMemo(() => {
    if (!homeData?.latest || libraryItems.length === 0) return [] as ComicCardItem[];
    return homeData.latest.filter((card) => {
      const k = buildComicSeriesKey(card.title, card.slug);
      return librarySlugSet.has(k) || librarySlugSet.has(card.slug);
    });
  }, [homeData?.latest, libraryItems.length, librarySlugSet]);

  const groupedHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    const list = q
      ? historyItems.filter(
          (h) =>
            h.seriesTitle.toLowerCase().includes(q) ||
            h.lastChapterTitle.toLowerCase().includes(q)
        )
      : historyItems;

    const groupsMap: Record<'Hari Ini' | 'Kemarin' | 'Sebelumnya', ComicHistoryEntry[]> = {
      'Hari Ini': [],
      Kemarin: [],
      Sebelumnya: []
    };
    for (const h of list) {
      groupsMap[formatHistoryDateGroup(h.updatedAtMs)].push(h);
    }
    return groupsMap;
  }, [historyItems, historyQuery]);

  // 1. MANDATORY 6-SECOND SPLASH SCREEN
  if (showSplash) {
    return <JstReadersSplashScreen statusText={splashStatus} durationMs={6000} />;
  }

  // 2. IMMERSIVE KOMIKKU CHAPTER READER
  if (subView === 'reader') {
    if (loadingChapter && !activeChapter) {
      return <JstReadersSplashScreen statusText="Memuat halaman chapter dengan anti-putus..." />;
    }
    if (activeChapter) {
      const readerMediaKind =
        activeSeries?.type === 'Manhwa' || activeSeries?.type === 'Manhua' || activeSeries?.type === 'Manga'
          ? activeSeries.type
          : 'Manhwa';
      return (
        <div className="flex-1 flex flex-col min-h-0 relative">
          {loadingChapter && (
            <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
              <JstReadersLogo size="sm" />
              <div className="text-xs font-semibold text-teal-300">Memuat chapter...</div>
            </div>
          )}
          <ComicChapterReader
            chapter={activeChapter}
            mediaKind={readerMediaKind}
            profile={profile}
            isMuted={isMuted}
            isVerifiedAdmin={isVerifiedAdmin}
            isStaff={isStaff}
            readEpisodeKeys={watchedEpisodeKeys}
            onBackToSeries={() => {
              if (activeSeries) {
                setSubView('series');
              } else if (activeChapter.seriesSlug) {
                void handleOpenSeries(activeChapter.seriesSlug, activeChapter.provider, activeChapter.seriesTitle);
              } else {
                setSubView('main');
              }
            }}
            onNavigateChapter={(nextSlug, provHint) => {
              void handleOpenChapter(nextSlug, provHint || activeChapter.provider);
            }}
            onSwitchMirror={(prov, chSlug) => {
              void handleOpenChapter(chSlug, prov);
            }}
            onProgressUpdate={(pageIdx, totalP) => {
              const updated = recordComicReadProgress({
                seriesSlug: activeChapter.seriesSlug || activeSeries?.slug || activeChapter.chapterSlug,
                provider: activeSeries?.provider || activeChapter.provider,
                seriesTitle: activeChapter.seriesTitle || 'JST Readers',
                coverUrl: activeChapter.coverUrl || activeSeries?.coverUrl || '',
                type: activeSeries?.type || 'Manhwa',
                lastChapterSlug: activeChapter.chapterSlug,
                lastChapterTitle: activeChapter.chapterTitle,
                lastChapterProvider: activeChapter.provider,
                pageIndex: pageIdx,
                totalPages: totalP
              });
              setHistoryItems(updated);
            }}
            onExpGranted={onExpGranted}
            onRegisterBackHandler={(fn) => {
              chapterBackHandlerRef.current = fn;
            }}
          />
        </div>
      );
    }
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#121318] p-6 text-center space-y-3">
        <p className="text-xs text-zinc-300">
          {errorMsg || 'Halaman chapter belum siap dibuka.'}
        </p>
        <button
          type="button"
          onClick={() => setSubView(activeSeries ? 'series' : 'main')}
          className="min-h-[40px] px-4 rounded-xl bg-teal-600 text-xs font-bold text-white cursor-pointer"
        >
          Kembali
        </button>
      </div>
    );
  }

  // 3. KOMIKKU SERIES DETAIL VIEW
  if (subView === 'series') {
    const isSaved = activeSeries ? isComicInLibrary(activeSeries.title, activeSeries.slug) : false;
    const resumeChapter = seriesHistoryEntry
      ? activeSeries?.chapters.find(
          (c) =>
            c.slug === seriesHistoryEntry.lastChapterSlug ||
            c.title === seriesHistoryEntry.lastChapterTitle
        )
      : null;
    const firstChapter = activeSeries?.chapters[activeSeries.chapters.length - 1];
    const primaryActionChapter = resumeChapter || firstChapter || activeSeries?.chapters[0];

    return (
      <div className="flex-1 flex flex-col min-h-0 bg-[#121318] text-zinc-100 overflow-y-auto oc-scrollbar">
        {/* Top Floating Header */}
        <div className="sticky top-0 z-20 px-4 sm:px-6 py-3 bg-[#121318]/92 backdrop-blur-md border-b border-white/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSubView('main')}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
            {onExitComics && (
              <button
                type="button"
                onClick={onExitComics}
                className="min-h-[42px] px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-zinc-300 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 text-teal-300" />
                <span className="hidden sm:inline">Menu Utama</span>
              </button>
            )}
          </div>
          {activeSeries && (
            <div className="text-xs font-semibold text-teal-300 truncate max-w-[50%] tabular-nums">
              JSTReaders · {activeSeries.chapters.length} Chapter
            </div>
          )}
        </div>

        {loadingSeries ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 gap-3">
            <RefreshCw className="w-7 h-7 text-teal-400 animate-spin" />
            <p className="text-xs text-zinc-400">Menyiapkan detail komik & daftar chapter...</p>
          </div>
        ) : activeSeries ? (
          <div className="pb-16">
            {/* Cover-Tinted Backdrop Hero */}
            <div className="relative overflow-hidden border-b border-white/[0.06]">
              {activeSeries.coverUrl && (
                <div className="absolute inset-0 opacity-25 scale-110 blur-2xl pointer-events-none">
                  <ComicResilientImage
                    src={activeSeries.coverUrl}
                    fallbackUrls={activeSeries.fallbackCoverUrls}
                    refererHint={activeSeries.sourceBaseUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-[#121318]/40 via-[#121318]/85 to-[#121318]" />

              <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-7 space-y-5">
                <div className="flex flex-col sm:flex-row gap-5 sm:gap-7 items-center sm:items-start">
                  {/* Portrait Cover */}
                  <div className="w-36 sm:w-44 aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-[#1a1c24] shrink-0">
                    <ComicResilientImage
                      src={activeSeries.coverUrl}
                      fallbackUrls={activeSeries.fallbackCoverUrls}
                      refererHint={activeSeries.sourceBaseUrl}
                      alt={cleanComicText(activeSeries.title)}
                      loading="eager"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Metadata & Structured Actions */}
                  <div className="flex-1 min-w-0 w-full text-center sm:text-left space-y-3">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs font-semibold text-zinc-300">
                      <span className="text-teal-300">{activeSeries.type}</span>
                      <span aria-hidden="true" className="text-zinc-600">·</span>
                      <span>{activeSeries.status}</span>
                      {activeSeries.rating && activeSeries.rating !== '-' && (
                        <>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="text-amber-300 inline-flex items-center gap-1 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-300" />
                            {activeSeries.rating}
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight text-balance">
                      {cleanComicText(activeSeries.title)}
                    </h2>
                    {activeSeries.altTitle && (
                      <p className="text-xs text-zinc-400 line-clamp-1">{cleanComicText(activeSeries.altTitle)}</p>
                    )}

                    <div className="text-xs text-zinc-300 flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1">
                      <span>Pengarang: <strong className="text-white">{cleanComicText(activeSeries.author)}</strong></span>
                      <span>Rilis: <strong className="text-teal-300">JSTReaders Sub Indo</strong></span>
                    </div>

                    {/* Interactive Genre Buttons */}
                    {activeSeries.genres.length > 0 && (
                      <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-0.5">
                        {activeSeries.genres.slice(0, 10).map((g, idx) => {
                          const slug = g.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                          const matched = COMIC_GENRE_CATALOG.find(
                            (opt) => opt.slug === slug || opt.label.toLowerCase() === g.toLowerCase()
                          );
                          return (
                            <button
                              key={`genre:${g}:${idx}`}
                              type="button"
                              onClick={() => {
                                if (matched) {
                                  applyBrowseFilters({ genre: matched.slug, category: 'Semua' });
                                } else {
                                  void handleSearchSubmit(undefined, g);
                                  setSubView('main');
                                }
                              }}
                              title={`Jelajahi genre ${g}`}
                              className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-teal-500/20 hover:text-teal-200 text-[11px] font-medium text-zinc-300 border border-white/[0.08] cursor-pointer transition whitespace-nowrap"
                            >
                              {g}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Balanced Action Button Hierarchy */}
                    <div className="pt-2 space-y-2.5">
                      {primaryActionChapter && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenChapter(
                              primaryActionChapter.slug,
                              primaryActionChapter.provider,
                              activeSeries
                            )
                          }
                          className="w-full sm:w-auto sm:min-w-[230px] min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-teal-500 to-blue-600 hover:brightness-110 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                        >
                          <BookOpen className="w-4 h-4 shrink-0" />
                          <span className="truncate">
                            {resumeChapter
                              ? `Lanjut ${cleanComicText(resumeChapter.title)}`
                              : `Mulai Baca (${cleanComicText(primaryActionChapter.title)})`}
                          </span>
                        </button>
                      )}

                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleLibrarySeries(activeSeries)}
                          className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 border cursor-pointer transition whitespace-nowrap ${
                            isSaved
                              ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                              : 'bg-white/[0.06] border-white/10 text-zinc-200 hover:bg-white/[0.12]'
                          }`}
                        >
                          {isSaved ? <BookmarkCheck className="w-4 h-4 shrink-0" /> : <Bookmark className="w-4 h-4 shrink-0" />}
                          <span>{isSaved ? 'Di Pustaka' : 'Simpan'}</span>
                        </button>

                        {canStartParty && activeSeries.chapters.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowPartyModal(true)}
                            className="min-h-[44px] px-4 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                          >
                            <Users className="w-4 h-4 shrink-0" />
                            <span>Baca Bareng</span>
                          </button>
                        )}

                        {onShareComicToChat && (
                          <button
                            type="button"
                            disabled={sharingToChat || isMuted}
                            onClick={() => void handleShareActiveSeries()}
                            className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                          >
                            <Share2 className="w-4 h-4 shrink-0" />
                            <span>Bagikan</span>
                          </button>
                        )}

                        {isSaved && activeLibraryEntry && (
                          <select
                            aria-label="Kategori pustaka"
                            value={activeLibraryEntry.category || 'Sedang Dibaca'}
                            onChange={(e) =>
                              handleChangeLibraryCategory(
                                activeLibraryEntry.key,
                                e.target.value as 'Sedang Dibaca' | 'Selesai'
                              )
                            }
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#1a1c24] border border-white/10 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-teal-400 cursor-pointer"
                          >
                            <option value="Sedang Dibaca">Status: Sedang Dibaca</option>
                            <option value="Selesai">Status: Selesai</option>
                          </select>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Synopsis */}
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed bg-[#1a1c24]/80 border border-white/[0.06] rounded-2xl p-4">
                  {cleanComicText(activeSeries.synopsis)}
                </p>
              </div>
            </div>

            {statusBanner && (
              <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-4">
                <div className="rounded-xl bg-teal-500/15 border border-teal-400/40 px-4 py-2.5 text-xs text-teal-200">
                  {statusBanner}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-4">
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-3">
                  <span>{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMsg(null)}
                    className="underline font-semibold cursor-pointer shrink-0"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}

            {/* Chapter List Header & Filter */}
            <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-400" />
                  <span className="tabular-nums">{activeSeries.chapters.length} Chapter Tersedia</span>
                </h3>
                <div className="flex items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={chapterQuery}
                      onChange={(e) => setChapterQuery(e.target.value)}
                      placeholder="Cari ch..."
                      className="w-32 sm:w-44 min-h-[40px] pl-8 pr-3 rounded-xl bg-[#1a1c24] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setChapterSortAsc((v) => !v)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/10 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ArrowDownUp className="w-3.5 h-3.5 text-teal-400" />
                    <span>{chapterSortAsc ? 'Terlama' : 'Terbaru'}</span>
                  </button>
                </div>
              </div>

              {filteredChapters.length === 0 ? (
                <div className="rounded-2xl bg-[#1a1c24] border border-white/10 p-6 text-center space-y-3">
                  <p className="text-xs text-zinc-400">
                    {activeSeries.chapters.length === 0
                      ? 'Daftar chapter sedang tidak tersedia dari sumber saat ini.'
                      : 'Tidak ada chapter yang cocok dengan filter.'}
                  </p>
                  {activeSeries.chapters.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearComicClientCache();
                        void handleOpenSeries(activeSeries.slug, undefined, activeSeries.title);
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/40 text-xs font-semibold text-teal-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Coba Sumber Lain</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {filteredChapters.map((ch, idx) => {
                    const chKey = `${activeSeries.slug}::${ch.slug}`.toLowerCase();
                    const isRead = localReadKeys.has(chKey) || localReadKeys.has(ch.slug.toLowerCase());
                    return (
                      <button
                        key={`${ch.provider || 'comic'}:${ch.slug || 'ch'}:${idx}`}
                        type="button"
                        onClick={() => void handleOpenChapter(ch.slug, ch.provider, activeSeries)}
                        className={`min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                          isRead
                            ? 'bg-[#171920] border-white/[0.04] text-zinc-500 hover:bg-[#1f222c]'
                            : 'bg-[#1b1e28] border-white/[0.08] text-white hover:border-teal-400/50 hover:bg-[#222634]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate flex items-center gap-1.5">
                            {isRead && <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />}
                            <span className="truncate">{cleanComicText(ch.title)}</span>
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                            Sub Indo{ch.releaseDate ? ` · ${ch.releaseDate}` : ''}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.06] text-teal-300 shrink-0">
                          Baca
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* Reading Party Group Picker Modal */}
        {showPartyModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-[#1a1c24] border border-white/15 p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">Mulai Baca Bareng di Grup</h4>
                <button
                  type="button"
                  onClick={() => setShowPartyModal(false)}
                  className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              <p className="text-xs text-zinc-400">
                Pilih grup untuk membaca <strong className="text-white">{activeSeries?.title}</strong> bersama anggota grup secara tersinkron.
              </p>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {groups.length === 0 ? (
                  <div className="text-xs text-zinc-500 py-4 text-center">Belum ada grup tersedia.</div>
                ) : (
                  groups.map((g, idx) => (
                    <button
                      key={g.id || `group:${idx}`}
                      type="button"
                      disabled={startingPartyGroupId === g.id}
                      onClick={() => void handleConfirmStartParty(g.id)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-teal-600/30 border border-white/10 text-left flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-white truncate">{g.name}</span>
                      <span className="text-[11px] text-teal-300 font-bold">
                        {startingPartyGroupId === g.id ? 'Membuka...' : 'Mulai →'}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Helper to render crisp Komikku portrait card (clean aspect 3:4, no multi-corner sticker clutter)
  const renderComicCard = (item: ComicCardItem, keyPrefix: string, compactWidth = false, idx = 0) => {
    const key = buildComicSeriesKey(item.title, item.slug);
    const inLib = librarySlugSet.has(key) || librarySlugSet.has(item.slug);
    return (
      <button
        key={`${keyPrefix}:${item.provider || 'src'}:${item.slug || idx}:${idx}`}
        type="button"
        onClick={() => void handleOpenSeries(item.slug, item.provider, item.title)}
        className={`${compactWidth ? 'w-32 sm:w-36 shrink-0 snap-start' : 'w-full'} text-left group cursor-pointer space-y-1.5`}
      >
        <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#1a1c24] border border-white/[0.08] group-hover:border-teal-400/60 transition">
          <ComicResilientImage
            src={item.coverUrl}
            fallbackUrls={item.fallbackCoverUrls}
            refererHint={item.sourceBaseUrl}
            alt={cleanComicText(item.title)}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
          {inLib && (
            <span
              title="Sudah di Pustaka"
              className="absolute top-2 right-2 p-1 rounded-md bg-teal-500 text-zinc-950 shadow"
            >
              <BookmarkCheck className="w-3 h-3" />
            </span>
          )}
          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold text-white truncate">
              {cleanComicText(item.latestChapter)}
            </span>
            {item.rating && item.rating !== '-' && (
              <span className="text-[10px] font-bold text-amber-300 inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                <Star className="w-2.5 h-2.5 fill-amber-300" />
                {item.rating}
              </span>
            )}
          </div>
        </div>
        <div className="text-xs font-semibold text-zinc-100 line-clamp-2 leading-snug group-hover:text-teal-300">
          {cleanComicText(item.title)}
        </div>
        <div className="text-[11px] text-zinc-400 truncate">
          {item.type} · Sub Indo
        </div>
      </button>
    );
  };

  const currentTabTitle =
    mainTab === 'library'
      ? 'Pustaka'
      : mainTab === 'updates'
        ? 'Pembaruan'
        : mainTab === 'history'
          ? 'Riwayat'
          : mainTab === 'more'
            ? 'Lainnya'
            : isSearchActive
              ? `Pencarian: "${lastQuery}"`
              : activeGenreObj
                ? `Jelajah · ${activeGenreObj.label}`
                : 'Jelajah Komik';

  // 4. COMPLETE JSTREADERS WORKSPACE (PUSTAKA · PEMBARUAN · RIWAYAT · JELAJAH · LAINNYA)
  return (
    <div className="flex-1 h-full min-h-0 flex flex-col md:flex-row bg-[#121318] text-zinc-100 overflow-hidden">
      {/* ==================== DESKTOP LEFT NAVIGATION RAIL (md+) ==================== */}
      <aside className="hidden md:flex w-56 shrink-0 bg-[#151720] border-r border-white/[0.06] flex-col justify-between p-3 select-none">
        <div className="space-y-4 overflow-y-auto oc-scrollbar">
          {/* JSTReaders Brand */}
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <JstReadersLogo size="sm" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight text-white leading-tight truncate">
                JSTReaders
              </div>
              <div className="text-[10px] font-semibold text-teal-300 truncate">
                Komik Resmi Sub Indo
              </div>
            </div>
          </div>

          {/* 5 Canonical Komikku Destinations */}
          <nav aria-label="Menu utama komik" className="space-y-1">
            {KOMIKKU_TABS.map((t) => {
              const Icon = t.icon;
              const active = mainTab === t.id;
              return (
                <button
                  key={`desk:${t.id}`}
                  type="button"
                  onClick={() => setMainTab(t.id)}
                  className={`w-full min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition ${
                    active
                      ? 'bg-teal-500/20 text-teal-200 border border-teal-400/35'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </span>
                  {t.id === 'library' && libraryItems.length > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white/[0.08] text-zinc-300 tabular-nums">
                      {libraryItems.length}
                    </span>
                  )}
                  {t.id === 'updates' && libraryUpdatesList.length > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-teal-500/25 text-teal-200 tabular-nums">
                      {libraryUpdatesList.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Quick Genre Shortcuts */}
          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <div className="px-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              <span>Genre Populer</span>
              <button
                type="button"
                onClick={() => {
                  setMainTab('browse');
                  setBrowseSubTab('genres');
                  setIsSearchActive(false);
                }}
                className="text-teal-400 hover:underline cursor-pointer"
              >
                Semua
              </button>
            </div>
            <div className="flex flex-wrap gap-1 px-1">
              {FEATURED_GENRE_SLUGS.slice(0, 8).map((slug) => {
                const opt = findComicGenreOption(slug);
                if (!opt) return null;
                const active = mainTab === 'browse' && !isSearchActive && genreFilter === opt.slug;
                return (
                  <button
                    key={opt.slug}
                    type="button"
                    onClick={() => applyBrowseFilters({ genre: active ? '' : opt.slug })}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer transition ${
                      active
                        ? 'bg-teal-500/25 text-teal-200 border border-teal-400/40'
                        : 'bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Exit back to Chatroom */}
        <div className="pt-3 border-t border-white/[0.06] space-y-2">
          <div className="px-2 text-[10px] text-zinc-500">
            Baca 2 mnt/ch · <span className="text-emerald-400 font-semibold">+100 EXP</span>
          </div>
          {onExitComics && (
            <button
              type="button"
              onClick={onExitComics}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#1e212d] hover:bg-[#282c3b] border border-white/10 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4 text-teal-300" />
              <span>Menu Utama</span>
            </button>
          )}
        </div>
      </aside>

      {/* ==================== MAIN KOMIKKU VIEWPORT ==================== */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {/* Top App Bar */}
        <header className="px-4 sm:px-6 py-3 bg-[#161821] border-b border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onExitComics ? (
              <button
                type="button"
                onClick={onExitComics}
                title="Menu Utama"
                className="md:hidden min-w-[42px] min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="md:hidden shrink-0">
                <JstReadersLogo size="sm" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-white truncate leading-tight">
                {currentTabTitle}
              </h2>
              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                {mainTab === 'browse'
                  ? 'Katalog Resmi Sub Indo · JSTReaders'
                  : mainTab === 'library'
                    ? `${libraryItems.length} judul tersimpan lokal`
                    : mainTab === 'updates'
                      ? 'Pembaruan chapter Sub Indo terkini'
                      : mainTab === 'history'
                        ? `${historyItems.length} judul dalam riwayat baca`
                        : `${profile.displayName || profile.username} · Pengaturan JSTReaders`}
              </div>
            </div>
          </div>

          {/* Desktop Search + Filter & Refresh Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <form
              onSubmit={(e) => void handleSearchSubmit(e)}
              className="hidden sm:flex items-center relative"
            >
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari komik..."
                className="w-44 lg:w-64 min-h-[42px] pl-9 pr-8 rounded-xl bg-[#1e212d] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setIsSearchActive(false);
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {mainTab === 'browse' && (
              <button
                type="button"
                onClick={() => setShowFilterModal(true)}
                className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition whitespace-nowrap ${
                  activeFilterCount > 0
                    ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                    : 'bg-[#1e212d] border-white/10 text-zinc-200 hover:bg-[#262a39]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-teal-400 text-zinc-950 text-[10px] font-bold tabular-nums leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={loadingHome}
              onClick={() => void loadHome(homePage)}
              title="Segarkan katalog"
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#1e212d] hover:bg-[#272b3a] border border-white/10 text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loadingHome ? 'animate-spin text-teal-400' : ''}`} />
            </button>
          </div>
        </header>

        {/* Mobile Komik Sub-Tabs (< md) below header so bottom dock stays clean for app features */}
        <nav
          aria-label="Sub-menu JSTReaders"
          className={`md:hidden shrink-0 bg-[#14161f] border-b border-white/[0.06] px-3 py-2 flex items-center gap-1.5 overflow-x-auto ${NO_SCROLLBAR}`}
        >
          {KOMIKKU_TABS.map((t) => {
            const Icon = t.icon;
            const active = mainTab === t.id;
            return (
              <button
                key={`mob-sub:${t.id}`}
                type="button"
                onClick={() => setMainTab(t.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  active
                    ? 'bg-teal-500/20 text-teal-200 border border-teal-400/40'
                    : 'bg-white/[0.04] text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto oc-scrollbar p-4 sm:p-6 space-y-6">
          {statusBanner && (
            <div className="rounded-xl bg-teal-500/15 border border-teal-400/40 px-4 py-2.5 text-xs text-teal-200 flex items-center justify-between gap-3">
              <span>{statusBanner}</span>
              <button type="button" onClick={() => setStatusBanner(null)} className="cursor-pointer shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => void loadHome(homePage)}
                className="underline font-bold cursor-pointer shrink-0"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {/* ==================== TAB 1: PUSTAKA (LIBRARY) ==================== */}
          {mainTab === 'library' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Clean Scrollbar-Free Category Tabs */}
                <div className={`flex items-center gap-1.5 overflow-x-auto p-1 rounded-2xl bg-[#181a24] border border-white/[0.06] max-w-full ${NO_SCROLLBAR}`}>
                  {LIBRARY_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setLibraryCategory(cat.id)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition shrink-0 ${
                        libraryCategory === cat.id
                          ? 'bg-teal-500/20 text-teal-200 border border-teal-400/40'
                          : 'text-zinc-400 hover:text-white border border-transparent'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Search inside Library */}
                <div className="relative w-full sm:w-60 shrink-0">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={libraryQuery}
                    onChange={(e) => setLibraryQuery(e.target.value)}
                    placeholder="Filter pustaka..."
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#1a1c24] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
                  />
                </div>
              </div>

              {filteredLibrary.length === 0 ? (
                <div className="rounded-2xl bg-[#1a1c24] border border-white/[0.06] p-8 text-center space-y-3">
                  <Bookmark className="w-10 h-10 text-teal-400/60 mx-auto" />
                  <div className="text-sm font-bold text-white">
                    {libraryItems.length === 0 ? 'Pustaka Masih Kosong' : 'Tidak Ada Judul di Kategori Ini'}
                  </div>
                  <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                    {libraryItems.length === 0
                      ? 'Simpan Manhwa, Manhua, atau Manga favorit dari tab Jelajah supaya selalu siap dibaca kapan saja.'
                      : 'Coba pilih kategori Pustaka lain atau hapus kata kunci pencarian.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLibraryCategory('Semua');
                      setLibraryQuery('');
                      setMainTab('browse');
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Jelajahi Katalog Komik →
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4">
                  {filteredLibrary.map((entry, idx) => (
                    <div key={`${entry.key || entry.slug || 'lib'}:${idx}`} className="group space-y-1.5">
                      <button
                        type="button"
                        onClick={() => void handleOpenSeries(entry.slug, entry.provider, entry.title)}
                        className="w-full text-left cursor-pointer space-y-1.5"
                      >
                        <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#1a1c24] border border-white/10 group-hover:border-teal-400/60 transition">
                          <ComicResilientImage
                            src={entry.coverUrl}
                            alt={cleanComicText(entry.title)}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                          <div className="absolute bottom-2 left-2.5 right-2.5 text-[10px] font-bold text-white truncate">
                            {cleanComicText(entry.latestChapter)}
                          </div>
                        </div>
                        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug group-hover:text-teal-300">
                          {cleanComicText(entry.title)}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {entry.type} · {entry.category || 'Sedang Dibaca'}
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

              {/* ==================== TAB 2: PEMBARUAN (UPDATES) ==================== */}
          {mainTab === 'updates' && (
            <div className="space-y-6">
              {/* Updates matching user library */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                    <BookmarkCheck className="w-4 h-4 text-teal-400 shrink-0" />
                    <span>Pembaruan dari Pustaka ({libraryUpdatesList.length})</span>
                  </h3>
                  <button
                    type="button"
                    disabled={loadingHome}
                    onClick={() => void loadHome(1, { genre: '', status: 'Semua', sort: 'latest', category: 'Semua' })}
                    className="min-h-[36px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-teal-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Periksa Sekarang
                  </button>
                </div>

                {libraryUpdatesList.length === 0 ? (
                  <div className="rounded-2xl bg-[#1a1c24] border border-white/[0.06] p-5 text-xs text-zinc-400">
                    {libraryItems.length === 0
                      ? 'Simpan komik ke Pustaka untuk melihat pembaruan rilis khusus koleksi kamu di sini.'
                      : 'Belum ada rilisan terbaru yang cocok dengan koleksi Pustaka di halaman feed saat ini.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {libraryUpdatesList.map((item, idx) => (
                      <div
                        key={`libupd:${item.provider || 'src'}:${item.slug || idx}:${idx}`}
                        className="rounded-2xl bg-[#1a1c24] border border-teal-500/30 p-3 flex items-center gap-3.5"
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenSeries(item.slug, item.provider, item.title)}
                          className="w-12 h-16 rounded-xl overflow-hidden bg-[#121318] shrink-0 cursor-pointer"
                        >
                          <ComicResilientImage
                            src={item.coverUrl}
                            fallbackUrls={item.fallbackCoverUrls}
                            refererHint={item.sourceBaseUrl}
                            alt={cleanComicText(item.title)}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <div className="flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => void handleOpenSeries(item.slug, item.provider, item.title)}
                            className="text-xs font-bold text-white hover:text-teal-300 truncate block w-full text-left cursor-pointer"
                          >
                            {cleanComicText(item.title)}
                          </button>
                          <div className="text-[11px] text-teal-300 truncate mt-0.5">{cleanComicText(item.latestChapter)}</div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">{item.type} · Sub Indo</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            item.latestChapterSlug
                              ? void handleOpenChapter(item.latestChapterSlug, item.provider)
                              : void handleOpenSeries(item.slug, item.provider, item.title)
                          }
                          className="min-h-[40px] px-4 rounded-xl bg-teal-600/25 hover:bg-teal-600/40 text-teal-200 text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          Baca
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Chronological Global Updates */}
              <section className="space-y-3">
                <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-400 shrink-0" />
                  <span>Rilis Terbaru JSTReaders ({homeData?.latest?.length || 0})</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(homeData?.latest || []).slice(0, 36).map((item, idx) => (
                    <div
                      key={`upd:${item.provider || 'src'}:${item.slug || idx}:${idx}`}
                      className="rounded-2xl bg-[#1a1c24] border border-white/[0.06] hover:border-white/15 p-3 flex items-center gap-3.5 transition"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenSeries(item.slug, item.provider, item.title)}
                        className="w-12 h-16 rounded-xl overflow-hidden bg-[#121318] shrink-0 cursor-pointer"
                      >
                        <ComicResilientImage
                          src={item.coverUrl}
                          fallbackUrls={item.fallbackCoverUrls}
                          refererHint={item.sourceBaseUrl}
                          alt={cleanComicText(item.title)}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => void handleOpenSeries(item.slug, item.provider, item.title)}
                          className="text-xs font-bold text-white hover:text-teal-300 truncate block w-full text-left cursor-pointer"
                        >
                          {cleanComicText(item.title)}
                        </button>
                        <div className="text-[11px] text-teal-300 truncate mt-0.5">{cleanComicText(item.latestChapter)}</div>
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {item.type} · Sub Indo
                          {item.updatedAtLabel ? ` · ${item.updatedAtLabel}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          item.latestChapterSlug
                            ? void handleOpenChapter(item.latestChapterSlug, item.provider)
                            : void handleOpenSeries(item.slug, item.provider, item.title)
                        }
                        className="min-h-[40px] px-4 rounded-xl bg-white/[0.07] hover:bg-teal-600/30 text-zinc-200 hover:text-teal-200 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        Baca
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ==================== TAB 3: RIWAYAT (HISTORY + EXP) ==================== */}
          {mainTab === 'history' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder="Cari riwayat baca..."
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#1a1c24] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
                  />
                </div>

                {historyItems.length > 0 && (
                  confirmClearHistory ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setHistoryItems(clearComicHistory());
                          setConfirmClearHistory(false);
                          pushBanner('Semua riwayat baca dibersihkan.');
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        Ya, Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-white/10 text-xs font-semibold text-zinc-300 cursor-pointer whitespace-nowrap"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#1a1c24] hover:bg-rose-500/20 border border-white/10 text-xs font-semibold text-zinc-300 hover:text-rose-200 inline-flex items-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Bersihkan</span>
                    </button>
                  )
                )}
              </div>

              {historyItems.length === 0 ? (
                <div className="rounded-2xl bg-[#1a1c24] border border-white/[0.06] p-8 text-center text-xs text-zinc-400">
                  Belum ada riwayat baca lokal. Pilih komik untuk mulai membaca!
                </div>
              ) : (
                <div className="space-y-5">
                  {(['Hari Ini', 'Kemarin', 'Sebelumnya'] as const).map((groupLabel) => {
                    const list = groupedHistory[groupLabel];
                    if (list.length === 0) return null;
                    return (
                      <section key={groupLabel} className="space-y-3">
                        <h4 className="text-xs font-bold text-zinc-400 px-1">
                          {groupLabel}
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {list.map((h, idx) => (
                            <div
                              key={`${h.key || h.seriesSlug || 'hist'}:${idx}`}
                              className="rounded-2xl bg-[#1a1c24] border border-white/[0.08] p-3 flex items-center gap-3.5"
                            >
                              <button
                                type="button"
                                onClick={() => void handleOpenSeries(h.seriesSlug, h.provider, h.seriesTitle)}
                                className="w-12 h-16 rounded-xl overflow-hidden bg-[#121318] shrink-0 cursor-pointer"
                              >
                                <ComicResilientImage
                                  src={h.coverUrl}
                                  alt={cleanComicText(h.seriesTitle)}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                              <div className="flex-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenSeries(h.seriesSlug, h.provider, h.seriesTitle)}
                                  className="text-xs font-bold text-white hover:text-teal-300 truncate block w-full text-left cursor-pointer"
                                >
                                  {cleanComicText(h.seriesTitle)}
                                </button>
                                <div className="text-[11px] text-teal-300 truncate mt-0.5">
                                  {cleanComicText(h.lastChapterTitle)}
                                  {h.totalPages > 0 ? ` · Hal ${h.pageIndex}/${h.totalPages}` : ''}
                                </div>
                                <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                                  {formatClockTime(h.updatedAtMs)}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenChapter(h.lastChapterSlug, h.lastChapterProvider)}
                                  className="min-h-[40px] px-3.5 rounded-xl bg-teal-600/25 hover:bg-teal-600/40 text-teal-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                                >
                                  Lanjut
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setHistoryItems(removeComicHistoryEntry(h.key))}
                                  title="Hapus dari riwayat"
                                  className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-500 hover:text-rose-300 hover:bg-white/[0.06] flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}

              {/* Cloud EXP Ledger History */}
              <section className="space-y-3 pt-4 border-t border-white/[0.06]">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-400" />
                  <span>Riwayat Klaim +100 EXP ({watchedEpisodes.length})</span>
                </h3>
                {watchedEpisodes.length === 0 ? (
                  <div className="rounded-2xl bg-[#1a1c24] border border-white/[0.06] p-5 text-center text-xs text-zinc-400">
                    Baca chapter selama 2 menit untuk klaim +100 EXP kultivasi.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {watchedEpisodes.slice(0, 20).map((w, idx) => (
                      <div
                        key={`${w.episodeKey || 'ep'}:${idx}`}
                        className="rounded-xl bg-[#1a1c24] border border-white/[0.06] px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{cleanComicText(w.seriesTitle)}</div>
                          <div className="text-[11px] text-zinc-400 truncate mt-0.5">{cleanComicText(w.episodeLabel)}</div>
                        </div>
                        <span className="text-xs font-bold text-emerald-400 shrink-0 tabular-nums">
                          +{w.expGranted} EXP
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== TAB 4: JELAJAH (BROWSE · GENRES · SEARCH) ==================== */}
          {mainTab === 'browse' && (
            <div className="space-y-4">
              {/* Clean 2-Segment Switch: Katalog Utama | Daftar Genre */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#181a24] border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setBrowseSubTab('catalog');
                    setIsSearchActive(false);
                  }}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
                    browseSubTab === 'catalog' && !isSearchActive
                      ? 'bg-teal-500/20 text-teal-200 border border-teal-400/40'
                      : 'text-zinc-400 hover:text-white border border-transparent'
                  }`}
                >
                  Katalog Komik
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBrowseSubTab('genres');
                    setIsSearchActive(false);
                  }}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    browseSubTab === 'genres' && !isSearchActive
                      ? 'bg-teal-500/20 text-teal-200 border border-teal-400/40'
                      : 'text-zinc-400 hover:text-white border border-transparent'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  <span>Genre ({COMIC_GENRE_CATALOG.length})</span>
                </button>
              </div>

              {/* Mobile Search Bar */}
              <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex sm:hidden items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Cari Manga, Manhwa, Manhua..."
                    className="w-full min-h-[44px] pl-10 pr-9 rounded-xl bg-[#1a1c24] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setIsSearchActive(false);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={searching || !searchInput.trim()}
                  className="min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {searching ? '...' : 'Cari'}
                </button>
              </form>

              {/* SUB-VIEW A: GLOBAL SEARCH RESULTS */}
              {isSearchActive ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="text-xs text-zinc-300">
                      {searching ? (
                        <span>Mencari &ldquo;{lastQuery}&rdquo; di katalog JSTReaders...</span>
                      ) : (
                        <span>
                          Ditemukan <strong className="text-white">{searchResults.length}</strong> komik untuk &ldquo;{lastQuery}&rdquo;
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSearchActive(false)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/[0.06] text-xs text-teal-300 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      ← Kembali ke Katalog
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-zinc-400">Populer:</span>
                    {QUICK_SEARCH_TERMS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => void handleSearchSubmit(undefined, term)}
                        className="min-h-[34px] px-3 py-1 rounded-xl bg-[#1a1c24] hover:bg-teal-500/20 border border-white/10 text-xs text-zinc-300 cursor-pointer whitespace-nowrap"
                      >
                        {term}
                      </button>
                    ))}
                  </div>

                  {searching ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4">
                      {Array.from({ length: 12 }).map((_, i) => (
                        <div key={i} className="aspect-[3/4] rounded-xl bg-[#1a1c24] animate-pulse" />
                      ))}
                    </div>
                  ) : searchResults.length > 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4">
                      {searchResults.map((item, idx) => renderComicCard(item, 'sr', false, idx))}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#1a1c24] border border-white/[0.06] p-8 text-center text-xs text-zinc-400">
                      Tidak ada komik ditemukan untuk &ldquo;{lastQuery}&rdquo;. Coba kata kunci lain.
                    </div>
                  )}
                </div>
              ) : browseSubTab === 'genres' ? (
                /* SUB-VIEW B: FULL GENRE DIRECTORY */
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-white">Direktori Genre JSTReaders</h3>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Pilih salah satu dari {COMIC_GENRE_CATALOG.length} genre Sub Indo.
                      </p>
                    </div>
                    {genreFilter && (
                      <button
                        type="button"
                        onClick={() => applyBrowseFilters({ genre: '' })}
                        className="min-h-[38px] px-3.5 rounded-xl bg-white/[0.07] text-xs font-semibold text-zinc-200 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Semua Genre
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                    {COMIC_GENRE_CATALOG.map((g) => {
                      const selected = genreFilter === g.slug;
                      return (
                        <button
                          key={g.slug}
                          type="button"
                          onClick={() => applyBrowseFilters({ genre: selected ? '' : g.slug })}
                          className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                            selected
                              ? 'bg-teal-500/20 border-teal-400/60 text-teal-200'
                              : 'bg-[#1a1c24] border-white/[0.07] text-zinc-200 hover:border-teal-400/40 hover:bg-[#202430]'
                          }`}
                        >
                          <span className="text-xs font-semibold truncate">{g.label}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-teal-300 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* SUB-VIEW C: CLEAN UNCLUTTERED CATALOG + 1-ROW 3-COLUMN FILTER BAR */
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2.5">
                      <select
                        aria-label="Filter format komik"
                        value={kindFilter}
                        onChange={(e) => applyBrowseFilters({ category: e.target.value as ComicKindFilter })}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#1a1c24] border border-white/10 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-teal-400 cursor-pointer"
                      >
                        {KIND_FILTERS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.id === 'Semua' ? 'Semua Format' : f.label}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Filter status komik"
                        value={statusFilter}
                        onChange={(e) => applyBrowseFilters({ status: e.target.value as ComicStatusFilter })}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#1a1c24] border border-white/10 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-teal-400 cursor-pointer"
                      >
                        {STATUS_FILTERS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Urutkan komik"
                        value={sortMode}
                        onChange={(e) => applyBrowseFilters({ sort: e.target.value as ComicSortMode })}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#1a1c24] border border-white/10 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-teal-400 cursor-pointer"
                      >
                        {SORT_OPTIONS.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeFilterCount > 0 && (
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#1a1c24] border border-white/[0.06] text-xs">
                        <div className="text-zinc-300 truncate">
                          Filter:{' '}
                          <span className="text-teal-300 font-semibold">
                            {[
                              kindFilter !== 'Semua' ? kindFilter : '',
                              activeGenreObj ? activeGenreObj.label : '',
                              statusFilter !== 'Semua' ? statusFilter : '',
                              sortMode !== 'latest'
                                ? SORT_OPTIONS.find((s) => s.id === sortMode)?.label || ''
                                : ''
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => setBrowseSubTab('genres')}
                            className="text-zinc-300 hover:text-white font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Genre
                          </button>
                          <button
                            type="button"
                            onClick={resetAllFilters}
                            className="text-teal-300 hover:underline font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Popular Carousel (only on unfiltered Page 1) */}
                  {homePage === 1 && !genreFilter && statusFilter === 'Semua' && homeData?.popular && homeData.popular.length > 0 && (
                    <section className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                          <Flame className="w-4 h-4 text-amber-400" />
                          <span>Populer Hari Ini</span>
                        </h3>
                      </div>
                      <div className={`flex gap-3 overflow-x-auto pb-1 snap-x ${NO_SCROLLBAR}`}>
                        {homeData.popular.map((item, idx) => renderComicCard(item, 'pop', true, idx))}
                      </div>
                    </section>
                  )}

                  {/* Main Catalog Grid */}
                  <section className="space-y-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 min-w-0">
                        <Sparkles className="w-4 h-4 text-teal-400 shrink-0" />
                        <span className="truncate">
                          {activeGenreObj ? `Genre ${activeGenreObj.label}` : 'Katalog Komik'} · Hal {homePage}
                        </span>
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={loadingHome || homePage <= 1}
                          onClick={() => void loadHome(homePage - 1)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-[#1e212d] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          ← Prev
                        </button>
                        <button
                          type="button"
                          disabled={loadingHome || !homeData?.hasNextPage}
                          onClick={() => void loadHome(homePage + 1)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-teal-600 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          Next →
                        </button>
                      </div>
                    </div>

                    {loadingHome && (!homeData || homeData.latest.length === 0) ? (
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4">
                        {Array.from({ length: 12 }).map((_, i) => (
                          <div key={i} className="aspect-[3/4] rounded-xl bg-[#1a1c24] animate-pulse" />
                        ))}
                      </div>
                    ) : (homeData?.latest?.length || 0) === 0 ? (
                      <div className="rounded-2xl bg-[#1a1c24] border border-white/[0.06] p-8 text-center space-y-3">
                        <Filter className="w-8 h-8 text-zinc-500 mx-auto" />
                        <div className="text-sm font-bold text-white">Tidak Ada Komik Sesuai Filter</div>
                        <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                          Coba ubah kombinasi genre, format, atau status publikasi.
                        </p>
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="min-h-[42px] px-5 rounded-xl bg-teal-600 text-xs font-bold text-white cursor-pointer"
                        >
                          Reset Semua Filter
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4">
                        {(homeData?.latest || []).map((item, idx) => renderComicCard(item, 'lat', false, idx))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 5: LAINNYA (MORE / KOMIKKU SETTINGS) ==================== */}
          {mainTab === 'more' && (
            <div className="max-w-3xl mx-auto space-y-5">
              {/* Reader Stats Overview */}
              <div className="rounded-2xl bg-[#161821] border border-white/[0.07] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-2.5 rounded-xl bg-[#1a1c24]">
                  <div className="text-lg font-extrabold text-white tabular-nums">{libraryItems.length}</div>
                  <div className="text-[11px] text-zinc-400">Di Pustaka</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#1a1c24]">
                  <div className="text-lg font-extrabold text-white tabular-nums">{historyItems.length}</div>
                  <div className="text-[11px] text-zinc-400">Riwayat Judul</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#1a1c24]">
                  <div className="text-lg font-extrabold text-teal-300 tabular-nums">{localReadKeys.size}</div>
                  <div className="text-[11px] text-zinc-400">Chapter Dibaca</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#1a1c24]">
                  <div className="text-lg font-extrabold text-emerald-400 tabular-nums">{watchedEpisodes.length}</div>
                  <div className="text-[11px] text-zinc-400">Klaim +100 EXP</div>
                </div>
              </div>

              {/* Default Reader Settings */}
              <section className="rounded-2xl bg-[#161821] border border-white/[0.07] p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-teal-400" />
                  <span>Pengaturan Pembaca JSTReaders</span>
                </h3>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-300">Mode Baca Default</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'webtoon', label: 'Webtoon (Gulir Vertikal)' },
                        { id: 'paged-ltr', label: 'Halaman Kiri → Kanan' },
                        { id: 'paged-rtl', label: 'Manga Kanan → Kiri' }
                      ] as { id: ComicReadingMode; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updateDefaultReaderSettings({ mode: m.id })}
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                          readerSettings.mode === m.id
                            ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                            : 'bg-[#1a1c24] border-white/10 text-zinc-300 hover:bg-white/[0.05]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-300">Latar Belakang Pembaca</div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'amoled', label: 'AMOLED Hitam' },
                        { id: 'dark', label: 'Gelap Abu' },
                        { id: 'sepia', label: 'Sepia Hangat' }
                      ] as { id: ComicReaderBgTone; label: string }[]
                    ).map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => updateDefaultReaderSettings({ bgTone: bg.id })}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border cursor-pointer transition whitespace-nowrap ${
                          readerSettings.bgTone === bg.id
                            ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                            : 'bg-[#1a1c24] border-white/10 text-zinc-300 hover:bg-white/[0.05]'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
                    <span>Lebar Halaman Default</span>
                    <span className="text-teal-300 tabular-nums">{readerSettings.widthPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={55}
                    max={100}
                    step={5}
                    value={readerSettings.widthPercent}
                    onChange={(e) => updateDefaultReaderSettings({ widthPercent: Number(e.target.value) })}
                    className="w-full accent-teal-400 cursor-pointer"
                  />
                </div>

                <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                  <span className="text-xs font-semibold text-zinc-300">Tampilkan Indikator Halaman</span>
                  <input
                    type="checkbox"
                    checked={readerSettings.showPageIndicator}
                    onChange={(e) => updateDefaultReaderSettings({ showPageIndicator: e.target.checked })}
                    className="w-4 h-4 accent-teal-400 cursor-pointer"
                  />
                </label>
              </section>

              {/* Backup (Owner Only) & Cache Maintenance */}
              <section className="rounded-2xl bg-[#161821] border border-white/[0.07] p-4 sm:p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">
                  {isOwnerAdmin ? 'Cadangan & Pemeliharaan Data' : 'Pemeliharaan Data'}
                </h3>
                <div className={`grid grid-cols-1 ${isOwnerAdmin ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                  {isOwnerAdmin && (
                    <button
                      type="button"
                      onClick={handleExportLibraryJson}
                      className="min-h-[44px] px-4 rounded-xl bg-[#1a1c24] hover:bg-[#222531] border border-white/10 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-teal-400" />
                      <span>Ekspor Cadangan (JSON)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      clearComicClientCache();
                      void loadHome(1);
                      pushBanner('Cache katalog dibersihkan & dimuat ulang.');
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1a1c24] hover:bg-[#222531] border border-white/10 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 text-teal-400" />
                    <span>Segarkan Cache Katalog</span>
                  </button>
                </div>
              </section>

              {(onOpenProfile || onOpenStore || onOpenOwnerPanel || onSignOut) && (
                <section className="rounded-2xl bg-[#161821] border border-white/[0.07] p-4 sm:p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white">Akun, Bingkai & Toko QRIS</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {onOpenProfile && (
                      <button
                        type="button"
                        onClick={onOpenProfile}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1a1c24] hover:bg-[#222531] border border-white/10 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Users className="w-4 h-4 text-teal-400" />
                        <span>Profil & Bingkai</span>
                      </button>
                    )}
                    {onOpenStore && (
                      <button
                        type="button"
                        onClick={onOpenStore}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1a1c24] hover:bg-[#222531] border border-amber-500/30 text-xs font-semibold text-amber-300 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-amber-400" />
                        <span>Toko Bingkai QRIS</span>
                      </button>
                    )}
                    {onOpenOwnerPanel && isOwnerAdmin && (
                      <button
                        type="button"
                        onClick={onOpenOwnerPanel}
                        className="min-h-[44px] px-4 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/40 text-xs font-semibold text-rose-300 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Award className="w-4 h-4 text-rose-400" />
                        <span>Panel Owner</span>
                      </button>
                    )}
                    {onSignOut && (
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1a1c24] hover:bg-rose-500/10 border border-white/10 hover:border-rose-500/30 text-xs font-semibold text-zinc-300 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-zinc-400" />
                        <span>Keluar Akun</span>
                      </button>
                    )}
                  </div>
                </section>
              )}

              {onExitComics && (
                <button
                  type="button"
                  onClick={onExitComics}
                  className="w-full min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-teal-500 to-blue-600 hover:brightness-110 text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Keluar dari Pembaca Komik</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ==================== KOMIKKU FILTER & GENRE MODAL SHEET ==================== */}
      {showFilterModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowFilterModal(false)}
        >
          <div
            className="w-full sm:max-w-2xl max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-[#161821] border border-white/12 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-teal-400" />
                <h3 className="text-sm font-bold text-white">Filter & Genre JSTReaders</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAllFilters();
                    setShowFilterModal(false);
                  }}
                  className="text-xs font-semibold text-teal-300 hover:underline cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowFilterModal(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto oc-scrollbar p-4 sm:p-6 space-y-6">
              {/* Sort */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-zinc-300">Urutan</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {SORT_OPTIONS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => applyBrowseFilters({ sort: o.id })}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                        sortMode === o.id
                          ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                          : 'bg-[#1a1c24] border-white/10 text-zinc-300'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status & Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-zinc-300">Status Publikasi</div>
                  <div className="grid grid-cols-3 gap-2">
                    {STATUS_FILTERS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => applyBrowseFilters({ status: s.id })}
                        className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                          statusFilter === s.id
                            ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                            : 'bg-[#1a1c24] border-white/10 text-zinc-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-zinc-300">Format Komik</div>
                  <div className="flex flex-wrap gap-2">
                    {KIND_FILTERS.map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => applyBrowseFilters({ category: k.id })}
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                          kindFilter === k.id
                            ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                            : 'bg-[#1a1c24] border-white/10 text-zinc-300'
                        }`}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Genres */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-zinc-300">
                    Genre ({COMIC_GENRE_CATALOG.length})
                  </div>
                  {genreFilter && (
                    <button
                      type="button"
                      onClick={() => applyBrowseFilters({ genre: '' })}
                      className="text-xs text-teal-300 font-semibold cursor-pointer"
                    >
                      Hapus Genre
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {COMIC_GENRE_CATALOG.map((g) => {
                    const active = genreFilter === g.slug;
                    return (
                      <button
                        key={g.slug}
                        type="button"
                        onClick={() => {
                          applyBrowseFilters({ genre: active ? '' : g.slug });
                          setShowFilterModal(false);
                        }}
                        className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border text-left truncate cursor-pointer transition ${
                          active
                            ? 'bg-teal-500/25 border-teal-400/60 text-teal-200'
                            : 'bg-[#1a1c24] border-white/[0.08] text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3.5 border-t border-white/[0.07] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white cursor-pointer"
              >
                Terapkan Filter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
