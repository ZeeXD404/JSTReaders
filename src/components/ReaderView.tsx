import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Maximize2,
  MessageSquare,
  RefreshCw,
  ScrollText,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  ChapterItem,
  ChapterPageImage,
  ChapterPagesResponse,
  ComicDetail,
  ReadingHistoryItem,
  UserPreferences,
} from '../types';
import { ChapterComments } from './ChapterComments';

interface ReaderViewProps {
  user: User;
  authToken: string | null;
  comic: ComicDetail;
  initialChapter: ChapterItem;
  historyItem?: ReadingHistoryItem;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onSaveProgress: (progress: {
    chapter: ChapterItem;
    pageIndex: number;
    totalPages: number;
    scrollRatio: number;
  }) => void;
  onClose: () => void;
}

interface ReaderPageImgProps {
  page: ChapterPageImage;
  quality: 'original' | 'saver';
  onExpiredHint: () => void;
}

const ReaderPageImg: React.FC<ReaderPageImgProps> = ({
  page,
  quality,
  onExpiredHint,
}) => {
  const preferred =
    quality === 'saver' && page.dataSaverUrl ? page.dataSaverUrl : page.url;
  const [src, setSrc] = useState(preferred);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSrc(preferred);
    setAttempt(0);
    setFailed(false);
  }, [preferred]);

  const handleError = () => {
    if (attempt === 0 && page.fallbackUrl && page.fallbackUrl !== src) {
      setAttempt(1);
      setSrc(page.fallbackUrl);
    } else if (attempt <= 1) {
      setAttempt(2);
      onExpiredHint();
      setFailed(true);
    } else {
      setFailed(true);
    }
  };

  if (failed) {
    return (
      <div className="w-full py-16 px-4 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col items-center justify-center gap-3 text-center my-2">
        <p className="text-xs text-zinc-400">
          Halaman {page.index + 1} gagal dimuat.
        </p>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt(0);
            setSrc(`${preferred}${preferred.includes('?') ? '&' : '?'}r=${Date.now()}`);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Muat Ulang Halaman</span>
        </button>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Halaman ${page.index + 1}`}
      referrerPolicy="no-referrer"
      onError={handleError}
      loading="lazy"
      className="w-full h-auto block select-none"
    />
  );
};

export const ReaderView: React.FC<ReaderViewProps> = ({
  user,
  authToken,
  comic,
  initialChapter,
  historyItem,
  preferences,
  onUpdatePreferences,
  onSaveProgress,
  onClose,
}) => {
  const [activeChapter, setActiveChapter] = useState<ChapterItem>(initialChapter);
  const [chapterData, setChapterData] = useState<ChapterPagesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(
    historyItem?.lastChapterId === initialChapter.id
      ? historyItem.lastPageIndex || 0
      : 0
  );
  const [brightness, setBrightness] = useState(100);

  const verticalContainerRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const effectiveMode = useMemo(() => {
    if (preferences.readerMode !== 'auto') return preferences.readerMode;
    return comic.type === 'manga' ? 'single' : 'vertical';
  }, [preferences.readerMode, comic.type]);

  const sortedChaptersAsc = useMemo(
    () => [...comic.chapters].sort((a, b) => a.numericOrder - b.numericOrder),
    [comic.chapters]
  );

  const loadChapter = useCallback(
    async (chapterId: string, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch(`/api/chapters/${encodeURIComponent(chapterId)}`, {
          signal,
          headers,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal memuat halaman chapter.');
        }
        const data: ChapterPagesResponse = await res.json();
        setChapterData(data);
        if (verticalContainerRef.current) {
          verticalContainerRef.current.scrollTop = 0;
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setError(err?.message || 'Gagal memuat chapter.');
        }
      } finally {
        setLoading(false);
      }
    },
    [authToken]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadChapter(activeChapter.id, controller.signal);
    return () => controller.abort();
  }, [activeChapter.id, loadChapter]);

  const scheduleProgressSave = useCallback(
    (pageIdx: number, total: number, scrollRatio: number) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        onSaveProgress({
          chapter: activeChapter,
          pageIndex: pageIdx,
          totalPages: total,
          scrollRatio,
        });
      }, 1200);
    },
    [activeChapter, onSaveProgress]
  );

  useEffect(() => {
    if (!chapterData) return;
    const total = chapterData.pages.length;
    const ratio = total > 0 ? Math.min(1, (currentPage + 1) / total) : 0;
    scheduleProgressSave(currentPage, total, ratio);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [currentPage, chapterData, scheduleProgressSave]);

  useEffect(() => {
    if (!chapterData || effectiveMode === 'vertical') return;
    const nextPages = chapterData.pages.slice(currentPage + 1, currentPage + 3);
    nextPages.forEach((p) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src =
        preferences.imageQuality === 'saver' && p.dataSaverUrl
          ? p.dataSaverUrl
          : p.url;
    });
  }, [chapterData, currentPage, effectiveMode, preferences.imageQuality]);

  const currentIdxInComic = useMemo(
    () => sortedChaptersAsc.findIndex((c) => c.id === activeChapter.id),
    [sortedChaptersAsc, activeChapter.id]
  );

  const prevChapterObj =
    currentIdxInComic > 0 ? sortedChaptersAsc[currentIdxInComic - 1] : null;
  const nextChapterObj =
    currentIdxInComic >= 0 && currentIdxInComic < sortedChaptersAsc.length - 1
      ? sortedChaptersAsc[currentIdxInComic + 1]
      : null;

  const switchChapter = useCallback(
    (target: ChapterItem | null) => {
      if (!target) return;
      setActiveChapter(target);
      setCurrentPage(0);
    },
    []
  );

  const totalPages = chapterData?.pages.length || 0;
  const pageStep = effectiveMode === 'double' ? 2 : 1;

  const goNextPage = useCallback(() => {
    if (!chapterData) return;
    if (currentPage + pageStep < totalPages) {
      setCurrentPage((p) => Math.min(totalPages - 1, p + pageStep));
    } else if (nextChapterObj) {
      switchChapter(nextChapterObj);
    }
  }, [chapterData, currentPage, pageStep, totalPages, nextChapterObj, switchChapter]);

  const goPrevPage = useCallback(() => {
    if (!chapterData) return;
    if (currentPage - pageStep >= 0) {
      setCurrentPage((p) => Math.max(0, p - pageStep));
    } else if (prevChapterObj) {
      switchChapter(prevChapterObj);
    }
  }, [chapterData, currentPage, pageStep, prevChapterObj, switchChapter]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) {
        return;
      }
      if (e.key === 'Escape') {
        if (showCommentsModal) setShowCommentsModal(false);
        else if (showSettings) setShowSettings(false);
        else onClose();
        return;
      }
      if (effectiveMode === 'vertical' || showCommentsModal || showSettings) return;
      const isRtl = preferences.readingDirection === 'rtl';
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        isRtl ? goPrevPage() : goNextPage();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        isRtl ? goNextPage() : goPrevPage();
      } else if (e.key === ' ') {
        e.preventDefault();
        goNextPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    effectiveMode,
    preferences.readingDirection,
    goNextPage,
    goPrevPage,
    onClose,
    showSettings,
    showCommentsModal,
  ]);

  const handleVerticalScroll = () => {
    const el = verticalContainerRef.current;
    if (!el || !chapterData) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const ratio = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
    const approxPage = Math.min(
      chapterData.pages.length - 1,
      Math.floor(ratio * chapterData.pages.length)
    );
    setCurrentPage(Math.max(0, approxPage));
  };

  const handleExpiredHint = useCallback(() => {
    if (chapterData?.expiresAt && Date.now() > chapterData.expiresAt) {
      loadChapter(activeChapter.id);
    }
  }, [chapterData?.expiresAt, activeChapter.id, loadChapter]);

  const containerMaxWidth =
    preferences.readerWidth === 'fit'
      ? 'max-w-full'
      : preferences.readerWidth === '1000'
      ? 'max-w-[1000px]'
      : 'max-w-[800px]';

  const visiblePages = useMemo(() => {
    if (!chapterData) return [];
    if (effectiveMode === 'double') {
      const pair = chapterData.pages.slice(currentPage, currentPage + 2);
      return preferences.readingDirection === 'rtl' ? [...pair].reverse() : pair;
    }
    return chapterData.pages.slice(currentPage, currentPage + 1);
  }, [chapterData, effectiveMode, currentPage, preferences.readingDirection]);

  return (
    <div className="fixed inset-0 z-50 bg-[#050505] text-zinc-100 flex flex-col">
      {brightness < 100 && (
        <div
          className="fixed inset-0 z-40 pointer-events-none bg-black"
          style={{ opacity: (100 - brightness) / 100 }}
        />
      )}

      {/* Top HUD */}
      <header
        className={`fixed top-0 inset-x-0 z-30 bg-[#0B0B0F]/90 backdrop-blur-md border-b border-zinc-800/80 transition-transform duration-200 ${
          hudVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (chapterData) {
                  onSaveProgress({
                    chapter: activeChapter,
                    pageIndex: currentPage,
                    totalPages: chapterData.pages.length,
                    scrollRatio:
                      chapterData.pages.length > 0
                        ? (currentPage + 1) / chapterData.pages.length
                        : 0,
                  });
                }
                onClose();
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-800 text-zinc-200 transition-colors shrink-0"
              aria-label="Tutup pembaca"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {comic.title}
              </p>
              <p className="text-xs text-zinc-400 font-mono truncate">
                {activeChapter.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={activeChapter.id}
              onChange={(e) => {
                const found = sortedChaptersAsc.find((c) => c.id === e.target.value);
                switchChapter(found || null);
              }}
              className="max-w-[130px] sm:max-w-[160px] h-9 px-2.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-zinc-200 font-mono focus:outline-none focus:border-rose-500"
              aria-label="Pilih chapter"
            >
              {sortedChaptersAsc.map((c) => (
                <option key={c.id} value={c.id}>
                  Ch. {c.number}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowCommentsModal(true)}
              className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium transition-colors"
              aria-label="Komentar chapter"
            >
              <MessageSquare className="w-4 h-4 text-rose-500" />
              <span className="hidden sm:inline">Komentar</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 transition-colors"
              aria-label="Pengaturan pembaca"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Reader Canvas */}
      <div
        ref={verticalContainerRef}
        onScroll={effectiveMode === 'vertical' ? handleVerticalScroll : undefined}
        className="flex-1 overflow-y-auto overflow-x-hidden relative"
      >
        {loading && (
          <div className="h-full flex flex-col items-center justify-center gap-3 px-4">
            <div className="w-8 h-8 rounded-full border-2 border-zinc-700 border-t-rose-500 animate-spin" />
            <p className="text-sm text-zinc-400">
              Memuat halaman Ch. {activeChapter.number}...
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="h-full flex flex-col items-center justify-center gap-4 px-6 text-center max-w-md mx-auto">
            <p className="text-sm text-zinc-300">{error}</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => loadChapter(activeChapter.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Muat Ulang</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
              >
                Kembali
              </button>
            </div>
          </div>
        )}

        {!loading && !error && chapterData && effectiveMode === 'vertical' && (
          <div
            onClick={() => setHudVisible((v) => !v)}
            className={`mx-auto ${containerMaxWidth} min-h-full pt-14 pb-28`}
          >
            {chapterData.pages.map((page) => (
              <ReaderPageImg
                key={`${chapterData.chapterId}-${page.index}`}
                page={page}
                quality={preferences.imageQuality}
                onExpiredHint={handleExpiredHint}
              />
            ))}

            {/* End of chapter transition + embedded chapter comments */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="py-10 px-4 sm:px-6 space-y-10 border-t border-zinc-900 mt-4"
            >
              <div className="flex flex-col items-center gap-4 text-center">
                <p className="text-xs text-zinc-400 font-mono">
                  Akhir Chapter {activeChapter.number}
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!prevChapterObj}
                    onClick={() => switchChapter(prevChapterObj)}
                    className="px-4 py-2.5 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-200 disabled:opacity-35 hover:bg-zinc-800 transition-colors"
                  >
                    Chapter Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={!nextChapterObj}
                    onClick={() => switchChapter(nextChapterObj)}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-35 text-white text-xs font-semibold transition-colors"
                  >
                    Chapter Selanjutnya
                  </button>
                </div>
              </div>

              <div className="border-t border-zinc-800/80 pt-8">
                <ChapterComments
                  user={user}
                  comicId={comic.id}
                  chapterId={activeChapter.id}
                  chapterNumber={activeChapter.number}
                />
              </div>
            </div>
          </div>
        )}

        {!loading && !error && chapterData && effectiveMode !== 'vertical' && (
          <div className="h-full w-full flex items-center justify-center relative select-none px-2 pt-14 pb-16">
            <button
              type="button"
              onClick={
                preferences.readingDirection === 'rtl' ? goNextPage : goPrevPage
              }
              aria-label="Halaman kiri"
              className="absolute inset-y-0 left-0 w-1/3 z-10 cursor-pointer focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setHudVisible((v) => !v)}
              aria-label="Tampilkan atau sembunyikan menu"
              className="absolute inset-y-0 left-1/3 w-1/3 z-10 cursor-pointer focus:outline-none"
            />
            <button
              type="button"
              onClick={
                preferences.readingDirection === 'rtl' ? goPrevPage : goNextPage
              }
              aria-label="Halaman kanan"
              className="absolute inset-y-0 right-0 w-1/3 z-10 cursor-pointer focus:outline-none"
            />

            <div
              className={`flex items-center justify-center gap-2 max-h-full ${
                effectiveMode === 'double' ? 'max-w-6xl' : containerMaxWidth
              }`}
            >
              {visiblePages.map((p) => (
                <div
                  key={`${chapterData.chapterId}-${p.index}`}
                  className="max-h-[calc(100vh-8rem)] overflow-hidden flex items-center justify-center"
                >
                  <img
                    src={
                      preferences.imageQuality === 'saver' && p.dataSaverUrl
                        ? p.dataSaverUrl
                        : p.url
                    }
                    alt={`Halaman ${p.index + 1}`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (p.fallbackUrl && img.src !== p.fallbackUrl) {
                        img.src = p.fallbackUrl;
                      } else {
                        handleExpiredHint();
                      }
                    }}
                    className="max-h-[calc(100vh-8rem)] w-auto object-contain"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom HUD */}
      <footer
        className={`fixed bottom-0 inset-x-0 z-30 bg-[#0B0B0F]/90 backdrop-blur-md border-t border-zinc-800/80 transition-transform duration-200 ${
          hudVisible ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={!prevChapterObj}
            onClick={() => switchChapter(prevChapterObj)}
            className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-30 transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev Ch.</span>
          </button>

          {totalPages > 0 && (
            <div className="flex-1 flex items-center gap-3 max-w-md">
              <span className="text-xs font-mono text-zinc-400 shrink-0">
                {currentPage + 1}/{totalPages}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0, totalPages - 1)}
                value={currentPage}
                onChange={(e) => {
                  const targetIdx = Number(e.target.value);
                  setCurrentPage(targetIdx);
                  if (effectiveMode === 'vertical' && verticalContainerRef.current) {
                    const el = verticalContainerRef.current;
                    const ratio = totalPages > 1 ? targetIdx / (totalPages - 1) : 0;
                    el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
                  }
                }}
                className="w-full accent-rose-600 cursor-pointer"
                aria-label="Navigasi halaman"
              />
            </div>
          )}

          <button
            type="button"
            disabled={!nextChapterObj}
            onClick={() => switchChapter(nextChapterObj)}
            className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-30 transition-colors whitespace-nowrap"
          >
            <span>Next Ch.</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>

      {/* Chapter Comments Sheet (accessible in ALL reader modes via HUD) */}
      {showCommentsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-[#14141A] border border-zinc-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <span className="font-display text-sm font-semibold text-white truncate">
                {comic.title} · Ch. {activeChapter.number}
              </span>
              <button
                type="button"
                onClick={() => setShowCommentsModal(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ChapterComments
              user={user}
              comicId={comic.id}
              chapterId={activeChapter.id}
              chapterNumber={activeChapter.number}
            />
          </div>
        </div>
      )}

      {/* Reader Quick Settings Sheet */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-[#14141A] border border-zinc-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-rose-500" />
                <h3 className="font-display text-base font-semibold text-white">
                  Pengaturan Pembaca
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-400">Mode Baca</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'auto', label: 'Otomatis', icon: Smartphone },
                  { id: 'vertical', label: 'Gulir Vertikal', icon: ScrollText },
                  { id: 'single', label: 'Halaman Tunggal', icon: Maximize2 },
                  { id: 'double', label: 'Dua Halaman', icon: Columns2 },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = preferences.readerMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({
                          readerMode: opt.id as UserPreferences['readerMode'],
                        })
                      }
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-rose-600/15 border-rose-500 text-rose-400'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {effectiveMode !== 'vertical' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-zinc-400">Arah Baca Halaman</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'rtl', label: 'Kanan ke Kiri (Manga)' },
                    { id: 'ltr', label: 'Kiri ke Kanan' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({
                          readingDirection: opt.id as 'rtl' | 'ltr',
                        })
                      }
                      className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                        preferences.readingDirection === opt.id
                          ? 'bg-rose-600/15 border-rose-500 text-rose-400'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-400">Kualitas Gambar</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'original', label: 'Kualitas Asli' },
                  { id: 'saver', label: 'Hemat Data' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({
                        imageQuality: opt.id as 'original' | 'saver',
                      })
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      preferences.imageQuality === opt.id
                        ? 'bg-rose-600/15 border-rose-500 text-rose-400'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-400">Lebar Panel Baca</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'fit', label: 'Penuh' },
                  { id: '800', label: '800px' },
                  { id: '1000', label: '1000px' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({
                        readerWidth: opt.id as 'fit' | '800' | '1000',
                      })
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      preferences.readerWidth === opt.id
                        ? 'bg-rose-600/15 border-rose-500 text-rose-400'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Kecerahan Layar</span>
                <span className="font-mono">{brightness}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
