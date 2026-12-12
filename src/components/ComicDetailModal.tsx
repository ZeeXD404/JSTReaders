import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookOpen,
  Check,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import type {
  ChapterItem,
  ComicDetail,
  ComicSummary,
  LibraryCategory,
  LibraryEntry,
  ReadingHistoryItem,
} from '../types';

interface ComicDetailModalProps {
  comic: ComicSummary;
  libraryEntry?: LibraryEntry;
  historyItem?: ReadingHistoryItem;
  authToken?: string | null;
  onClose: () => void;
  onReadChapter: (comic: ComicDetail, chapter: ChapterItem) => void;
  onToggleBookmark: (comic: ComicDetail, category: LibraryCategory | null) => void;
}

const CATEGORY_OPTIONS: { id: LibraryCategory; label: string }[] = [
  { id: 'reading', label: 'Sedang Dibaca' },
  { id: 'plan', label: 'Rencana Baca' },
  { id: 'completed', label: 'Selesai' },
  { id: 'favorites', label: 'Favorit' },
  { id: 'hidden', label: 'Tersembunyi' },
];

const TYPE_LABEL: Record<string, string> = {
  manga: 'Manga',
  manhwa: 'Manhwa',
  manhua: 'Manhua',
  unknown: 'Komik',
};

export const ComicDetailModal: React.FC<ComicDetailModalProps> = ({
  comic,
  libraryEntry,
  historyItem,
  authToken,
  onClose,
  onReadChapter,
  onToggleBookmark,
}) => {
  const [detail, setDetail] = useState<ComicDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortDesc, setSortDesc] = useState(true);
  const [chapterQuery, setChapterQuery] = useState('');
  const [showCategories, setShowCategories] = useState(false);
  const [expandSynopsis, setExpandSynopsis] = useState(false);
  const [dynamicAccent, setDynamicAccent] = useState<string>('225, 29, 72');
  const [coverFailed, setCoverFailed] = useState(false);

  const loadDetail = async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/comics/${encodeURIComponent(comic.id)}?merge=true`, {
        signal,
        headers,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Gagal memuat detail komik.');
      }
      const data: ComicDetail = await res.json();
      setDetail(data);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setError(err?.message || 'Gagal memuat detail komik.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadDetail(controller.signal);
    return () => controller.abort();
  }, [comic.id]);

  const handleCoverLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    try {
      const img = e.currentTarget;
      const canvas = document.createElement('canvas');
      canvas.width = 12;
      canvas.height = 16;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 12, 16);
      const data = ctx.getImageData(0, 0, 12, 16).data;
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (lum > 35 && lum < 220) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
      }
      if (count > 0) {
        setDynamicAccent(
          `${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)}`
        );
      }
    } catch {
      // ignore canvas sampling failure
    }
  };

  const activeComic: ComicDetail = detail || {
    ...comic,
    chapters: [],
  };

  const filteredChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    const list = activeComic.chapters.filter((ch) => {
      if (!q) return true;
      return (
        ch.number.toLowerCase().includes(q) ||
        ch.title.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      sortDesc ? b.numericOrder - a.numericOrder : a.numericOrder - b.numericOrder
    );
  }, [activeComic.chapters, chapterQuery, sortDesc]);

  const readSet = useMemo(
    () => new Set(historyItem?.recentChapterIds || []),
    [historyItem]
  );

  const resumeChapter = useMemo(() => {
    if (!activeComic.chapters.length) return null;
    if (historyItem?.lastChapterId) {
      const match = activeComic.chapters.find(
        (c) => c.id === historyItem.lastChapterId
      );
      if (match) return match;
    }
    return [...activeComic.chapters].sort((a, b) => a.numericOrder - b.numericOrder)[0];
  }, [activeComic.chapters, historyItem]);

  const synopsisText =
    activeComic.description ||
    `${activeComic.title} adalah serial ${TYPE_LABEL[activeComic.type] || 'Komik'} berbahasa Indonesia dengan alur cerita lengkap dan pembaruan chapter berkala.`;

  return (
    <div className="fixed inset-0 z-40 bg-zinc-50 dark:bg-[#0B0B0F] overflow-y-auto">
      <div
        className="relative border-b border-zinc-200 dark:border-zinc-800/80"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(${dynamicAccent}, 0.22) 0%, rgba(${dynamicAccent}, 0.04) 65%, transparent 100%)`,
        }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-8">
          <div className="flex items-center justify-between gap-4 mb-6">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-xl text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-6 items-start">
            <div className="w-36 sm:w-48 shrink-0 aspect-[3/4] rounded-xl overflow-hidden bg-zinc-800 border border-zinc-300 dark:border-zinc-700/70 shadow-lg mx-auto sm:mx-0">
              {!coverFailed && activeComic.coverUrl ? (
                <img
                  src={activeComic.coverUrl}
                  alt={activeComic.title}
                  referrerPolicy="no-referrer"
                  onLoad={handleCoverLoad}
                  onError={() => setCoverFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-zinc-900">
                  <BookOpen className="w-8 h-8 text-zinc-500 mb-2" />
                  <span className="text-xs text-zinc-300 font-medium">
                    {activeComic.title}
                  </span>
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-4 w-full">
              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white leading-tight [text-wrap:balance]">
                  {activeComic.title}
                </h1>
                {activeComic.alternativeTitle && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                    {activeComic.alternativeTitle}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
                  <span>{TYPE_LABEL[activeComic.type] || 'Komik'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeComic.status || 'Berlangsung'}</span>
                  {activeComic.author && activeComic.author !== 'Tidak Diketahui' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{activeComic.author}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    {activeComic.chapters.length} Chapter
                  </span>
                </div>
              </div>

              {activeComic.genres.length > 0 && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {activeComic.genres.join(' · ')}
                </p>
              )}

              <div className="space-y-1.5 max-w-2xl">
                <p
                  className={`text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed ${
                    expandSynopsis ? '' : 'line-clamp-4'
                  }`}
                >
                  {synopsisText}
                </p>
                {synopsisText.length > 220 && (
                  <button
                    type="button"
                    onClick={() => setExpandSynopsis((v) => !v)}
                    className="text-xs font-semibold text-rose-500 hover:underline"
                  >
                    {expandSynopsis ? 'Ringkas sinopsis' : 'Baca sinopsis lengkap'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {resumeChapter && (
                  <button
                    type="button"
                    onClick={() => onReadChapter(activeComic, resumeChapter)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {historyItem?.lastChapterNumber
                        ? `Lanjut Ch. ${historyItem.lastChapterNumber}`
                        : `Mulai Baca Ch. ${resumeChapter.number}`}
                    </span>
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowCategories((v) => !v)}
                    className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      libraryEntry
                        ? 'bg-zinc-900 dark:bg-zinc-800 text-rose-500 border-rose-500/40'
                        : 'bg-white dark:bg-[#14141A] text-zinc-800 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700 hover:border-zinc-500'
                    }`}
                  >
                    <Bookmark
                      className={`w-4 h-4 ${libraryEntry ? 'fill-current' : ''}`}
                    />
                    <span>
                      {libraryEntry
                        ? CATEGORY_OPTIONS.find((c) => c.id === libraryEntry.category)
                            ?.label || 'Di Pustaka'
                        : 'Tambah ke Pustaka'}
                    </span>
                  </button>

                  {showCategories && (
                    <div className="absolute left-0 mt-2 w-56 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] shadow-xl p-1.5 z-20">
                      {CATEGORY_OPTIONS.map((cat) => {
                        const active = libraryEntry?.category === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              onToggleBookmark(activeComic, cat.id);
                              setShowCategories(false);
                            }}
                            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                          >
                            <span>{cat.label}</span>
                            {active && <Check className="w-3.5 h-3.5 text-rose-500" />}
                          </button>
                        );
                      })}
                      {libraryEntry && (
                        <button
                          type="button"
                          onClick={() => {
                            onToggleBookmark(activeComic, null);
                            setShowCategories(false);
                          }}
                          className="w-full text-left px-3 py-2 mt-1 border-t border-zinc-200 dark:border-zinc-800 text-xs font-medium text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                        >
                          Hapus dari Pustaka
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Chapter List Section */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-white">
            Daftar Chapter Bahasa Indonesia
          </h2>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="Cari nomor chapter..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            <button
              type="button"
              onClick={() => setSortDesc((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>{sortDesc ? 'Terbaru' : 'Terlama'}</span>
            </button>
          </div>
        </div>

        {loading && (
          <div className="space-y-2 py-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-14 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/50 animate-pulse"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-6 text-center space-y-3">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{error}</p>
            <button
              type="button"
              onClick={() => loadDetail()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Muat Ulang</span>
            </button>
          </div>
        )}

        {!loading && !error && filteredChapters.length === 0 && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-8 text-center">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Belum ada chapter yang cocok dengan filter pencarian.
            </p>
          </div>
        )}

        {!loading && !error && filteredChapters.length > 0 && (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 border border-zinc-200 dark:border-zinc-800/80 rounded-xl bg-white dark:bg-[#14141A] overflow-hidden">
            {filteredChapters.map((ch) => {
              const isRead = readSet.has(ch.id);
              const isLast = historyItem?.lastChapterId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onReadChapter(activeComic, ch)}
                  className={`w-full flex items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50 transition-colors ${
                    isRead ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-medium truncate ${
                          isLast
                            ? 'text-rose-500 font-semibold'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {ch.title}
                      </span>
                      {isLast && (
                        <span className="text-[11px] font-mono text-rose-500 shrink-0">
                          Terakhir dibaca
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-mono">Ch. {ch.number}</span>
                      <span aria-hidden="true">·</span>
                      <span>Bahasa Indonesia</span>
                      {ch.uploadedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{ch.uploadedAt}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-zinc-400 shrink-0">
                    Baca
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
