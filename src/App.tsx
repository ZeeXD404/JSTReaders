import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Bookmark,
  Clock,
  Compass,
  Eye,
  EyeOff,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ComicCard } from './components/ComicCard';
import { ComicDetailModal } from './components/ComicDetailModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JstLogo } from './components/JstLogo';
import { OwnerPanel } from './components/OwnerPanel';
import { ReaderView } from './components/ReaderView';
import { SplashScreen } from './components/SplashScreen';
import {
  auth,
  isOwnerUser,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  checkMyEmailBan,
  ensureCloudUserProfile,
  fetchAppSourceConfig,
  fetchCloudHistory,
  fetchCloudLibrary,
  fetchCloudPreferences,
  fetchOwnerBans,
  loadLocalHistory,
  loadLocalLibrary,
  loadLocalPreferences,
  recordVisitorLog,
  removeCloudHistoryItem,
  removeCloudLibraryEntry,
  saveCloudPreferences,
  saveLocalHistory,
  saveLocalLibrary,
  saveLocalPreferences,
  upsertCloudHistoryItem,
  upsertCloudLibraryEntry,
} from './lib/storage';
import type {
  ChapterItem,
  ComicDetail,
  ComicSummary,
  ComicType,
  LibraryCategory,
  LibraryEntry,
  NavTab,
  ReadingHistoryItem,
  UserPreferences,
} from './types';

const LIBRARY_TABS: { id: 'all' | LibraryCategory; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'reading', label: 'Sedang Dibaca' },
  { id: 'plan', label: 'Rencana Baca' },
  { id: 'completed', label: 'Selesai' },
  { id: 'favorites', label: 'Favorit' },
  { id: 'hidden', label: 'Tersembunyi' },
];

function MainApp() {
  const [showSplash, setShowSplash] = useState(true);
  const [splashReady, setSplashReady] = useState(false);
  const [splashStatus, setSplashStatus] = useState(
    'Menyiapkan layanan JST Readers...'
  );

  const [activeTab, setActiveTab] = useState<NavTab>('browse');
  const [user, setUser] = useState<User | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [checkingSession, setCheckingSession] = useState(false);
  const [sessionAllowed, setSessionAllowed] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [sessionReloadNonce, setSessionReloadNonce] = useState(0);

  const [preferences, setPreferences] = useState<UserPreferences>(loadLocalPreferences);
  const [library, setLibrary] = useState<LibraryEntry[]>(loadLocalLibrary);
  const [history, setHistory] = useState<ReadingHistoryItem[]>(loadLocalHistory);

  // Browse & Catalog State
  const [catalog, setCatalog] = useState<ComicSummary[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [comicType, setComicType] = useState<ComicType | 'all'>('all');
  const [sortMode, setSortMode] = useState<'popular' | 'latest' | 'colored'>('popular');
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [catalogRefreshNonce, setCatalogRefreshNonce] = useState(0);

  // Updates feed
  const [updatesList, setUpdatesList] = useState<ComicSummary[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);

  // Library UI filter
  const [libraryCat, setLibraryCat] = useState<'all' | LibraryCategory>('all');
  const [librarySearch, setLibrarySearch] = useState('');

  // Active modals/views
  const [selectedComic, setSelectedComic] = useState<ComicSummary | null>(null);
  const [readerSession, setReaderSession] = useState<{
    comic: ComicDetail;
    chapter: ChapterItem;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const loggedUidRef = useRef<string | null>(null);

  const isOwner = useMemo(() => isOwnerUser(user), [user]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  // Boot connection check + Auth listener
  useEffect(() => {
    let mounted = true;

    const initBoot = async () => {
      setSplashStatus('Memeriksa koneksi database...');
      await testConnection();
      if (!mounted) return;
      setSplashStatus('Menunggu autentikasi...');
      setSplashReady(true);
    };

    initBoot();

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!mounted) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUser.emailVerified) {
        setAuthToken(null);
        setSessionAllowed(false);
        setBanReason(null);
        setCloudSynced(false);
        loggedUidRef.current = null;
        return;
      }

      setCheckingSession(true);
      try {
        const token = await nextUser.getIdToken();
        if (!mounted) return;
        setAuthToken(token);

        const [visitResRaw, emailBan] = await Promise.all([
          fetch('/api/session/visit', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
          }),
          nextUser.email
            ? checkMyEmailBan(nextUser.email).catch(() => null)
            : Promise.resolve(null),
        ]);

        const visitData = await visitResRaw.json().catch(() => ({}));

        if (!visitResRaw.ok || visitData.banned || emailBan) {
          if (mounted) {
            setBanReason(
              emailBan?.reason ||
                visitData?.reason ||
                'Akses akun atau alamat IP Anda telah diblokir oleh pengelola.'
            );
            setSessionAllowed(false);
            setCheckingSession(false);
          }
          return;
        }

        if (mounted) {
          setBanReason(null);
          setSessionAllowed(true);
        }

        // Record visitor log once per authenticated session
        if (loggedUidRef.current !== nextUser.uid) {
          loggedUidRef.current = nextUser.uid;
          recordVisitorLog(nextUser, visitData.ip || 'unknown').catch(console.error);
        }

        // If Owner logs in, restore server runtime bans & global API source from Firestore
        if (isOwnerUser(nextUser)) {
          Promise.all([fetchOwnerBans(nextUser), fetchAppSourceConfig()])
            .then(async ([bans, appCfg]) => {
              await fetch('/api/admin/bans/sync', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  emails: bans.emails.map((b) => b.target),
                  ips: bans.ips.map((b) => b.target),
                }),
              });
              if (appCfg && appCfg.activeProvider) {
                await fetch('/api/admin/source', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    activeProvider: appCfg.activeProvider,
                    customApiUrl: appCfg.customApiUrl || '',
                  }),
                });
              }
            })
            .catch(() => {});
        }

        // Sync user's personal library, history, and preferences
        await ensureCloudUserProfile(nextUser);
        const [cloudLib, cloudHist, cloudPrefs] = await Promise.all([
          fetchCloudLibrary(nextUser),
          fetchCloudHistory(nextUser),
          fetchCloudPreferences(nextUser),
        ]);

        const localLib = loadLocalLibrary();
        const mergedLibMap = new Map<string, LibraryEntry>();
        localLib.forEach((e) => mergedLibMap.set(e.comicId, e));
        cloudLib.forEach((e) => mergedLibMap.set(e.comicId, e));
        const mergedLib = Array.from(mergedLibMap.values()).sort(
          (a, b) => b.updatedAtMs - a.updatedAtMs
        );

        for (const localItem of localLib) {
          if (!cloudLib.some((c) => c.comicId === localItem.comicId)) {
            await upsertCloudLibraryEntry(nextUser, localItem);
          }
        }

        const localHist = loadLocalHistory();
        const mergedHistMap = new Map<string, ReadingHistoryItem>();
        localHist.forEach((h) => mergedHistMap.set(h.comicId, h));
        cloudHist.forEach((h) => {
          const prev = mergedHistMap.get(h.comicId);
          if (!prev || h.updatedAtMs >= prev.updatedAtMs) {
            mergedHistMap.set(h.comicId, h);
          }
        });
        const mergedHist = Array.from(mergedHistMap.values()).sort(
          (a, b) => b.updatedAtMs - a.updatedAtMs
        );

        if (mounted) {
          setLibrary(mergedLib);
          saveLocalLibrary(mergedLib);
          setHistory(mergedHist);
          saveLocalHistory(mergedHist);
          if (cloudPrefs) {
            setPreferences(cloudPrefs);
            saveLocalPreferences(cloudPrefs);
          } else {
            await saveCloudPreferences(nextUser, loadLocalPreferences());
          }
          setCloudSynced(true);
        }
      } catch (err) {
        console.error('Session initialization error:', err);
      } finally {
        if (mounted) {
          setCheckingSession(false);
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [sessionReloadNonce]);

  // Ensure activeTab cannot remain on 'owner' if user is not Owner
  useEffect(() => {
    if (activeTab === 'owner' && !isOwner) {
      setActiveTab('browse');
    }
  }, [activeTab, isOwner]);

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 380);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Fetch Browse / Search catalog ONLY once user is verified & allowed
  const fetchBrowse = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionAllowed || !authToken) return;
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const endpoint = debouncedQuery
          ? `/api/search?q=${encodeURIComponent(debouncedQuery)}&type=${comicType}`
          : `/api/comics?sort=${sortMode}&type=${comicType}&page=${page}`;
        const res = await fetch(endpoint, {
          signal,
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 403) {
          const body = await res.json().catch(() => ({}));
          setBanReason(body.reason || 'Akses Anda telah diblokir oleh pengelola.');
          setSessionAllowed(false);
          return;
        }
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Gagal memuat katalog komik.');
        }
        const data = await res.json();
        setCatalog(data.items || []);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setCatalogError(err?.message || 'Gagal menghubungi server komik.');
        }
      } finally {
        setCatalogLoading(false);
      }
    },
    [sessionAllowed, authToken, debouncedQuery, sortMode, comicType, page, catalogRefreshNonce]
  );

  useEffect(() => {
    if (!sessionAllowed || !authToken) return;
    const controller = new AbortController();
    fetchBrowse(controller.signal);
    return () => controller.abort();
  }, [fetchBrowse, sessionAllowed, authToken]);

  // Fetch Latest Updates when Updates tab opened
  useEffect(() => {
    if (!sessionAllowed || !authToken || activeTab !== 'updates' || updatesList.length > 0) {
      return;
    }
    const controller = new AbortController();
    setUpdatesLoading(true);
    fetch('/api/comics?sort=latest&type=all&page=1', {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => r.json())
      .then((d) => setUpdatesList(d.items || []))
      .catch(() => {})
      .finally(() => setUpdatesLoading(false));
    return () => controller.abort();
  }, [activeTab, updatesList.length, sessionAllowed, authToken]);

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        saveLocalPreferences(next);
        if (user && user.emailVerified) {
          saveCloudPreferences(user, next).catch(console.error);
        }
        return next;
      });
    },
    [user]
  );

  const handleToggleBookmark = useCallback(
    (comic: ComicDetail, category: LibraryCategory | null) => {
      if (category === null) {
        setLibrary((prev) => {
          const next = prev.filter((item) => item.comicId !== comic.id);
          saveLocalLibrary(next);
          return next;
        });
        if (user && user.emailVerified) {
          removeCloudLibraryEntry(user, comic.id).catch(console.error);
        }
        return;
      }

      const entry: LibraryEntry = {
        comicId: comic.id,
        title: comic.title,
        coverUrl: comic.coverUrl,
        provider: comic.provider,
        type: comic.type,
        category,
        latestChapter: comic.latestChapter,
        addedAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };

      setLibrary((prev) => {
        const existing = prev.find((i) => i.comicId === comic.id);
        const merged = existing
          ? { ...existing, ...entry, addedAtMs: existing.addedAtMs }
          : entry;
        const next = [merged, ...prev.filter((i) => i.comicId !== comic.id)];
        saveLocalLibrary(next);
        return next;
      });

      if (user && user.emailVerified) {
        upsertCloudLibraryEntry(user, entry).catch(console.error);
      }
    },
    [user]
  );

  const handleSaveProgress = useCallback(
    (
      comic: ComicDetail,
      progress: {
        chapter: ChapterItem;
        pageIndex: number;
        totalPages: number;
        scrollRatio: number;
      }
    ) => {
      setHistory((prev) => {
        const existing = prev.find((h) => h.comicId === comic.id);
        const prevReadIds = existing?.recentChapterIds || [];
        const recentChapterIds = prevReadIds.includes(progress.chapter.id)
          ? prevReadIds
          : [...prevReadIds, progress.chapter.id].slice(-200);

        const nextItem: ReadingHistoryItem = {
          comicId: comic.id,
          title: comic.title,
          coverUrl: comic.coverUrl,
          provider: comic.provider,
          type: comic.type,
          lastChapterId: progress.chapter.id,
          lastChapterNumber: progress.chapter.number,
          lastChapterTitle: progress.chapter.title,
          lastPageIndex: progress.pageIndex,
          totalPages: progress.totalPages,
          scrollRatio: progress.scrollRatio,
          recentChapterIds,
          updatedAtMs: Date.now(),
        };

        const next = [nextItem, ...prev.filter((h) => h.comicId !== comic.id)];
        saveLocalHistory(next);
        if (user && user.emailVerified) {
          upsertCloudHistoryItem(user, nextItem).catch(console.error);
        }
        return next;
      });
    },
    [user]
  );

  const handleDeleteHistory = useCallback(
    (comicId: string) => {
      setHistory((prev) => {
        const next = prev.filter((h) => h.comicId !== comicId);
        saveLocalHistory(next);
        return next;
      });
      if (user && user.emailVerified) {
        removeCloudHistoryItem(user, comicId).catch(console.error);
      }
    },
    [user]
  );

  const libraryMap = useMemo(() => {
    const m = new Map<string, LibraryEntry>();
    library.forEach((e) => m.set(e.comicId, e));
    return m;
  }, [library]);

  const historyMap = useMemo(() => {
    const m = new Map<string, ReadingHistoryItem>();
    history.forEach((h) => m.set(h.comicId, h));
    return m;
  }, [history]);

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return library.filter((item) => {
      if (
        item.category === 'hidden' &&
        !preferences.showHiddenCategory &&
        libraryCat !== 'hidden'
      ) {
        return false;
      }
      if (libraryCat !== 'all' && item.category !== libraryCat) {
        return false;
      }
      if (q && !item.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [library, libraryCat, librarySearch, preferences.showHiddenCategory]);

  const openComicFromRecord = (rec: {
    comicId: string;
    title: string;
    coverUrl: string;
    provider: any;
    type: any;
    latestChapter?: string;
  }) => {
    setSelectedComic({
      id: rec.comicId,
      rawId: rec.comicId.split(':')[1] || rec.comicId,
      provider: rec.provider,
      title: rec.title,
      coverUrl: rec.coverUrl,
      type: rec.type,
      genres: [],
      latestChapter: rec.latestChapter,
    });
  };

  // 1. Always show SplashScreen first on app launch
  if (showSplash) {
    return (
      <SplashScreen
        ready={splashReady && authReady}
        statusLabel={splashStatus}
        onFinish={() => setShowSplash(false)}
      />
    );
  }

  // 2. Mandatory Login Gate (Google or Email) + Ban Check before accessing app
  if (!user || !user.emailVerified || !sessionAllowed || banReason) {
    return (
      <AuthGate
        user={user}
        banReason={banReason}
        checkingSession={checkingSession}
        onUserVerified={() => setSessionReloadNonce((n) => n + 1)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] dark:bg-[#0B0B0F] text-zinc-900 dark:text-zinc-100 pb-20 md:pb-8 transition-colors">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F8F7F4]/90 dark:bg-[#0B0B0F]/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-lg"
          >
            <JstLogo size="sm" />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400">
            {[
              { id: 'library', label: 'Pustaka' },
              { id: 'updates', label: 'Terbaru' },
              { id: 'browse', label: 'Jelajah' },
              { id: 'history', label: 'Riwayat' },
              ...(isOwner ? [{ id: 'owner', label: 'Panel Owner' }] : []),
            ].map((nav) => {
              const isActive = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id as NavTab)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    isActive
                      ? 'text-zinc-950 dark:text-white border-rose-600 font-semibold'
                      : 'border-transparent hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'bg-rose-600 text-white'
                  : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90'
              }`}
            >
              {user.displayName?.split(' ')[0] || 'Akun'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-8">
        {/* BROWSE / JELAJAH VIEW */}
        {activeTab === 'browse' && (
          <section className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 pb-6">
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white [text-wrap:balance]">
                  Jelajah Komik Bahasa Indonesia
                </h1>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Baca Manhwa, Manhua, dan Manga terpopuler dengan terjemahan Bahasa Indonesia lengkap.
                </p>
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari judul manga, manhwa, manhua..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {history.length > 0 && !debouncedQuery && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
                    Lanjut Baca Terakhir
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs font-medium text-rose-500 hover:underline"
                  >
                    Semua Riwayat
                  </button>
                </div>
                <div className="flex gap-4 overflow-x-auto pb-2">
                  {history.slice(0, 6).map((item) => (
                    <button
                      key={item.comicId}
                      type="button"
                      onClick={() => openComicFromRecord(item)}
                      className="flex items-center gap-3 min-w-[250px] max-w-[280px] p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] hover:border-rose-500/60 transition-colors text-left shrink-0"
                    >
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-16 rounded-lg object-cover bg-zinc-800 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                          {item.title}
                        </p>
                        <p className="text-[11px] font-mono text-rose-500">
                          Ch. {item.lastChapterNumber} · Hal. {item.lastPageIndex + 1}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Clean Type & Sort Filter Bar (No Source Names / Dropdown) */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-[#14141A] border border-zinc-200 dark:border-zinc-800 w-fit overflow-x-auto max-w-full">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'manhwa', label: 'Manhwa' },
                  { id: 'manga', label: 'Manga' },
                  { id: 'manhua', label: 'Manhua' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setComicType(t.id as ComicType | 'all');
                      setPage(1);
                    }}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      comicType === t.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {!debouncedQuery && (
                <select
                  value={sortMode}
                  onChange={(e) => {
                    setSortMode(e.target.value as 'popular' | 'latest' | 'colored');
                    setPage(1);
                  }}
                  className="h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-rose-500 w-fit"
                  aria-label="Urutan katalog"
                >
                  <option value="popular">Terpopuler</option>
                  <option value="latest">Rilisan Terbaru</option>
                  <option value="colored">Komik Berwarna</option>
                </select>
              )}
            </div>

            {catalogLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="space-y-2.5">
                    <div className="aspect-[3/4] rounded-xl bg-zinc-200 dark:bg-zinc-800/70 animate-pulse" />
                    <div className="h-4 w-4/5 rounded bg-zinc-200 dark:bg-zinc-800/70 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800/50 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : catalogError ? (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-8 text-center space-y-3">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {catalogError}
                </p>
                <button
                  type="button"
                  onClick={() => fetchBrowse()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Coba Muat Ulang</span>
                </button>
              </div>
            ) : catalog.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-10 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Tidak ada komik ditemukan
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Coba gunakan kata kunci pencarian atau filter kategori lain.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {catalog.map((comic) => {
                    const h = historyMap.get(comic.id);
                    return (
                      <ComicCard
                        key={comic.id}
                        comic={comic}
                        bookmarked={libraryMap.has(comic.id)}
                        lastChapterLabel={
                          h ? `Lanjut Ch. ${h.lastChapterNumber}` : undefined
                        }
                        onSelect={setSelectedComic}
                      />
                    );
                  })}
                </div>

                {!debouncedQuery && (
                  <div className="flex items-center justify-center gap-3 pt-4">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-xs font-medium disabled:opacity-40 hover:border-zinc-400 transition-colors"
                    >
                      Halaman Sebelumnya
                    </button>
                    <span className="text-xs font-mono text-zinc-500">
                      Hal. {page}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage((p) => p + 1)}
                      className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-xs font-medium hover:border-zinc-400 transition-colors"
                    >
                      Halaman Berikutnya
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* LIBRARY / PUSTAKA VIEW */}
        {activeTab === 'library' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">
                  Pustaka Pribadi
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {library.length} komik tersimpan{' '}
                  {cloudSynced ? '· Tersinkron ke akun Anda' : ''}
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Filter pustaka..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-sm focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {LIBRARY_TABS.filter(
                (t) => t.id !== 'hidden' || preferences.showHiddenCategory
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLibraryCat(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    libraryCat === tab.id
                      ? 'bg-rose-600 text-white'
                      : 'bg-white dark:bg-[#14141A] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredLibrary.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-10 text-center space-y-3">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Pustaka Anda masih kosong di kategori ini
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Buka komik di tab Jelajah dan tekan "Tambah ke Pustaka" untuk menyimpannya di sini.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('browse')}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
                >
                  Jelajah Komik
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {filteredLibrary.map((entry) => {
                  const h = historyMap.get(entry.comicId);
                  return (
                    <ComicCard
                      key={entry.comicId}
                      comic={{
                        id: entry.comicId,
                        rawId: entry.comicId.split(':')[1] || entry.comicId,
                        provider: entry.provider,
                        title: entry.title,
                        coverUrl: entry.coverUrl,
                        type: entry.type,
                        genres: [],
                        latestChapter: entry.latestChapter,
                      }}
                      bookmarked
                      lastChapterLabel={
                        h ? `Lanjut Ch. ${h.lastChapterNumber}` : entry.latestChapter
                      }
                      onSelect={setSelectedComic}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* UPDATES / TERBARU VIEW */}
        {activeTab === 'updates' && (
          <section className="space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">
                  Rilisan Terbaru Bahasa Indonesia
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Pembaruan chapter terbaru Manhwa, Manhua, dan Manga pilihan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUpdatesList([]);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-xs font-medium hover:border-zinc-400 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Segarkan</span>
              </button>
            </div>

            {updatesLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[3/4] rounded-xl bg-zinc-200 dark:bg-zinc-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {updatesList.map((comic) => (
                  <ComicCard
                    key={comic.id}
                    comic={comic}
                    bookmarked={libraryMap.has(comic.id)}
                    onSelect={setSelectedComic}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* HISTORY / RIWAYAT VIEW */}
        {activeTab === 'history' && (
          <section className="space-y-6">
            <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
              <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">
                Riwayat Baca
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Melanjutkan tepat dari chapter dan halaman terakhir yang Anda buka.
              </p>
            </div>

            {history.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-10 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Belum ada riwayat baca
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Komik yang Anda baca akan muncul otomatis di sini.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 border border-zinc-200 dark:border-zinc-800 rounded-2xl bg-white dark:bg-[#14141A] overflow-hidden">
                {history.map((item) => (
                  <div
                    key={item.comicId}
                    className="flex items-center justify-between gap-4 p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openComicFromRecord(item)}
                      className="flex items-center gap-4 min-w-0 flex-1 text-left"
                    >
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-20 rounded-lg object-cover bg-zinc-800 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {item.title}
                        </h3>
                        <p className="text-xs font-mono text-rose-500">
                          Chapter {item.lastChapterNumber} · Halaman{' '}
                          {item.lastPageIndex + 1}
                          {item.totalPages > 0 ? `/${item.totalPages}` : ''}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {new Date(item.updatedAtMs).toLocaleString('id-ID')}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteHistory(item.comicId)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                      aria-label="Hapus riwayat"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SETTINGS VIEW (Clean User Preferences + Owner Entry Strictly for Owner) */}
        {activeTab === 'settings' && (
          <section className="max-w-3xl space-y-6">
            <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
              <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">
                Setelan Akun & Pembaca
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Kelola akun Anda, tema tampilan, dan preferensi mode membaca.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
                    Akun Aktif
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Masuk sebagai {user.displayName || user.email} ({user.email}) · Pustaka & riwayat baca otomatis tersinkron.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>

            {/* Strictly Visible Only to Verified Owner */}
            {isOwner && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-rose-500 text-xs font-semibold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Akses Khusus Owner</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Panel Owner JST Readers
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Kelola kesehatan multi-provider, ganti sumber API global, lihat catatan pengunjung (email & IP), serta blokir pengguna.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('owner')}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Buka Panel Owner
                </button>
              </div>
            )}

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] divide-y divide-zinc-200 dark:divide-zinc-800">
              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Tema Antarmuka
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Pilih kanvas gelap untuk baca malam atau terang editorial.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      theme: preferences.theme === 'dark' ? 'light' : 'dark',
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  {preferences.theme === 'dark' ? (
                    <>
                      <Moon className="w-4 h-4 text-rose-500" />
                      <span>Gelap</span>
                    </>
                  ) : (
                    <>
                      <Sun className="w-4 h-4 text-amber-500" />
                      <span>Terang</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Tampilkan Kategori Tersembunyi
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Aktifkan untuk melihat komik yang disimpan di kategori Tersembunyi pada tab Pustaka.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      showHiddenCategory: !preferences.showHiddenCategory,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  {preferences.showHiddenCategory ? (
                    <>
                      <Eye className="w-4 h-4 text-rose-500" />
                      <span>Tampil</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-4 h-4 text-zinc-400" />
                      <span>Terkunci</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Mode Pembaca Default
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Mode Otomatis memakai gulir vertikal untuk Manhwa/Manhua dan halaman untuk Manga.
                  </p>
                </div>
                <select
                  value={preferences.readerMode}
                  onChange={(e) =>
                    updatePreferences({
                      readerMode: e.target.value as UserPreferences['readerMode'],
                    })
                  }
                  className="h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium"
                >
                  <option value="auto">Otomatis</option>
                  <option value="vertical">Gulir Vertikal</option>
                  <option value="single">Halaman Tunggal</option>
                  <option value="double">Dua Halaman</option>
                </select>
              </div>
            </div>
          </section>
        )}

        {/* STRICT OWNER-ONLY CONTROL PANEL */}
        {activeTab === 'owner' && isOwner && (
          <OwnerPanel
            user={user}
            onSourceUpdated={() => {
              setUpdatesList([]);
              setCatalogRefreshNonce((n) => n + 1);
            }}
          />
        )}
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation */}
      <nav
        aria-label="Navigasi utama"
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#F8F7F4]/95 dark:bg-[#0B0B0F]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid ${
          isOwner ? 'grid-cols-6' : 'grid-cols-5'
        } items-center`}
      >
        {[
          { id: 'library', label: 'Pustaka', icon: Bookmark },
          { id: 'updates', label: 'Terbaru', icon: Sparkles },
          { id: 'browse', label: 'Jelajah', icon: Compass },
          { id: 'history', label: 'Riwayat', icon: Clock },
          ...(isOwner ? [{ id: 'owner', label: 'Owner', icon: ShieldCheck }] : []),
          { id: 'settings', label: 'Setelan', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id as NavTab)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? 'text-rose-500 font-semibold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Comic Detail Sheet */}
      {selectedComic && !readerSession && (
        <ComicDetailModal
          comic={selectedComic}
          authToken={authToken}
          libraryEntry={libraryMap.get(selectedComic.id)}
          historyItem={historyMap.get(selectedComic.id)}
          onClose={() => setSelectedComic(null)}
          onToggleBookmark={handleToggleBookmark}
          onReadChapter={(detail, chapter) =>
            setReaderSession({ comic: detail, chapter })
          }
        />
      )}

      {/* Fullscreen Reader */}
      {readerSession && (
        <ReaderView
          user={user}
          authToken={authToken}
          comic={readerSession.comic}
          initialChapter={readerSession.chapter}
          historyItem={historyMap.get(readerSession.comic.id)}
          preferences={preferences}
          onUpdatePreferences={updatePreferences}
          onSaveProgress={(prog) => handleSaveProgress(readerSession.comic, prog)}
          onClose={() => setReaderSession(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
