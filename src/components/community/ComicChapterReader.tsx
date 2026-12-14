import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns,
  Crown,
  Layers,
  MessageSquare,
  RefreshCw,
  Send,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import type {
  ComicChapterData,
  ComicProviderId,
  ComicReaderBgTone,
  ComicReaderSettings,
  ComicReadingMode
} from '../../shared/comicTypes';
import type { CommunityMediaKind, MediaCommentRecord, PublicProfile } from '../../services/communityService';
import {
  claimEpisodeWatchExpReward,
  computeEpisodeKey,
  computeMediaThreadKey,
  deleteMediaComment,
  formatFriendlyError,
  postMediaComment,
  subscribeMediaComments
} from '../../services/communityService';
import { Capacitor } from '@capacitor/core';
import {
  buildComicImageRenderCandidates,
  fetchComicImageNativeDataUrl,
  getComicReaderSettings,
  saveComicReaderSettings
} from '../../services/comicService';
import { EXP_PER_ANIME_EPISODE } from '../../shared/cultivationSystem';
import { ComicResilientImage } from './ComicSharedUi';
import LuxuryAvatarFrame from './LuxuryAvatarFrame';

interface ComicChapterReaderProps {
  chapter: ComicChapterData;
  mediaKind: Exclude<CommunityMediaKind, 'Donghua' | 'Anime' | 'Movie' | 'Drakor' | 'Special'>;
  profile: PublicProfile;
  isMuted: boolean;
  isVerifiedAdmin?: boolean;
  isStaff?: boolean;
  readEpisodeKeys: Set<string>;
  onBackToSeries: () => void;
  onNavigateChapter: (chapterSlug: string, providerHint?: ComicProviderId) => void;
  onSwitchMirror: (provider: ComicProviderId, chapterSlug: string) => void;
  onProgressUpdate?: (pageIndex: number, totalPages: number) => void;
  onExpGranted?: (exp: number, seriesTitle: string, chapterTitle: string) => void;
  readingPartyMode?: boolean;
  canControlSync?: boolean;
  remotePageIndex?: number;
  onBroadcastPage?: (pageIndex: number) => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
}

const REQUIRED_READ_SECONDS = 120; // Matches Firestore anti-farm cooldown (2 minutes genuine reading)

function formatClock(secRaw: number): string {
  const sec = Math.max(0, Math.floor(secRaw));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRemaining24h(expiresAtMs: number, nowMs: number): string {
  const diffMs = Math.max(0, expiresAtMs - nowMs);
  if (diffMs <= 60_000) return '< 1m';
  const totalMin = Math.floor(diffMs / 60_000);
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return hrs > 0 ? `${hrs}j ${mins}m` : `${mins}m`;
}

export const ComicChapterReader: React.FC<ComicChapterReaderProps> = ({
  chapter,
  mediaKind,
  profile,
  isMuted,
  isVerifiedAdmin = false,
  isStaff = false,
  readEpisodeKeys,
  onBackToSeries,
  onNavigateChapter,
  onSwitchMirror,
  onProgressUpdate,
  onExpGranted,
  readingPartyMode = false,
  canControlSync = true,
  remotePageIndex,
  onBroadcastPage,
  onRegisterBackHandler
}) => {
  const [settings, setSettings] = useState<ComicReaderSettings>(() => getComicReaderSettings());
  const [showHud, setShowHud] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Reading EXP state (+100 EXP per chapter after 2 mins genuine active read)
  const [chapterKey, setChapterKey] = useState('');
  const [readSeconds, setReadSeconds] = useState(0);
  const [claimingExp, setClaimingExp] = useState(false);
  const [expStatusMsg, setExpStatusMsg] = useState<string | null>(null);
  const [locallyClaimed, setLocallyClaimed] = useState(false);

  // Ephemeral 24h comments
  const [mediaThreadKey, setMediaThreadKey] = useState('');
  const [comments, setComments] = useState<MediaCommentRecord[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const webtoonContainerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const totalPages = chapter.images.length;

  const updateSettings = (patch: Partial<ComicReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveComicReaderSettings(next);
      return next;
    });
  };

  const [commentRetryNonce, setCommentRetryNonce] = useState(0);

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    const handleBack = () => {
      if (showSettings) {
        setShowSettings(false);
        return true;
      }
      if (showComments) {
        setShowComments(false);
        return true;
      }
      onBackToSeries();
      return true;
    };
    onRegisterBackHandler(handleBack);
    return () => onRegisterBackHandler(null);
  }, [onRegisterBackHandler, showSettings, showComments, onBackToSeries]);

  // Reset per-chapter state when chapterSlug changes
  useEffect(() => {
    setCurrentPage(1);
    setReadSeconds(0);
    setExpStatusMsg(null);
    setLocallyClaimed(false);
    setCommentError(null);
    if (webtoonContainerRef.current) {
      webtoonContainerRef.current.scrollTop = 0;
    }
  }, [chapter.chapterSlug]);

  // Compute deterministic chapter key for EXP ledger + 24h comment thread key
  useEffect(() => {
    let cancelled = false;
    void computeEpisodeKey(chapter.seriesSlug || chapter.chapterSlug, chapter.chapterSlug).then((k) => {
      if (!cancelled) setChapterKey(k);
    });
    void computeMediaThreadKey(chapter.seriesSlug || chapter.chapterSlug, chapter.chapterSlug).then((tk) => {
      if (!cancelled) setMediaThreadKey(tk);
    });
    return () => {
      cancelled = true;
    };
  }, [chapter.seriesSlug, chapter.chapterSlug]);

  useEffect(() => {
    if (!mediaThreadKey) {
      setComments([]);
      return;
    }
    setCommentError(null);
    const unsub = subscribeMediaComments(
      mediaThreadKey,
      (list) => {
        setCommentError(null);
        setComments(list);
      },
      (err) => setCommentError(err)
    );
    return () => unsub();
  }, [mediaThreadKey, commentRetryNonce]);

  const isAlreadyClaimed = useMemo(
    () => locallyClaimed || (chapterKey ? readEpisodeKeys.has(chapterKey) : false),
    [locallyClaimed, chapterKey, readEpisodeKeys]
  );

  // Active reading timer (counts only while tab is visible)
  useEffect(() => {
    if (isAlreadyClaimed) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setReadSeconds((s) => Math.min(86400, s + 1));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isAlreadyClaimed, chapter.chapterSlug]);

  const handleClaimExp = useCallback(async () => {
    if (isMuted || isAlreadyClaimed || claimingExp || readSeconds < REQUIRED_READ_SECONDS) return;
    setClaimingExp(true);
    setExpStatusMsg(null);
    try {
      const res = await claimEpisodeWatchExpReward({
        uid: profile.uid,
        seriesSlug: chapter.seriesSlug || chapter.chapterSlug,
        episodeSlug: chapter.chapterSlug,
        seriesTitle: chapter.seriesTitle || 'JST Readers',
        episodeLabel: chapter.chapterTitle || `Chapter ${chapter.chapterNumber}`,
        watchedSeconds: readSeconds,
        durationSeconds: Math.max(REQUIRED_READ_SECONDS, readSeconds)
      });
      if (res.granted) {
        setLocallyClaimed(true);
        setExpStatusMsg(`+${res.expGranted} EXP diklaim!`);
        onExpGranted?.(res.expGranted, chapter.seriesTitle, chapter.chapterTitle);
      } else if (res.alreadyClaimed) {
        setLocallyClaimed(true);
        setExpStatusMsg('Chapter ini sudah pernah diklaim EXP.');
      } else if (res.cooldownRemainingSec) {
        setExpStatusMsg(`Jeda antar klaim: tunggu ${res.cooldownRemainingSec} detik lagi.`);
      }
    } catch (err) {
      setExpStatusMsg(formatFriendlyError(err, 'Gagal klaim EXP chapter.'));
    } finally {
      setClaimingExp(false);
    }
  }, [
    isMuted,
    isAlreadyClaimed,
    claimingExp,
    readSeconds,
    profile.uid,
    chapter.seriesSlug,
    chapter.chapterSlug,
    chapter.seriesTitle,
    chapter.chapterTitle,
    chapter.chapterNumber,
    onExpGranted
  ]);

  // Auto-preload next 3 images so page turns & scrolling never stutter (includes native APK cache warm-up)
  useEffect(() => {
    const upcoming = chapter.images.slice(currentPage, currentPage + 3);
    const isNative = Capacitor.isNativePlatform();
    for (const img of upcoming) {
      if (isNative) {
        void fetchComicImageNativeDataUrl(img.url, img.fallbackUrls, img.refererHint);
      } else {
        const cands = buildComicImageRenderCandidates(img.url, img.fallbackUrls, img.refererHint);
        if (cands[0]) {
          const preloader = new Image();
          preloader.referrerPolicy = 'no-referrer';
          preloader.src = cands[0];
        }
      }
    }
  }, [currentPage, chapter.images]);

  // Sync with Reading Party remote page if member is following host
  useEffect(() => {
    if (
      readingPartyMode &&
      !canControlSync &&
      typeof remotePageIndex === 'number' &&
      remotePageIndex >= 1 &&
      remotePageIndex <= totalPages &&
      remotePageIndex !== currentPage
    ) {
      setCurrentPage(remotePageIndex);
      if (settings.mode === 'webtoon') {
        const target = pageRefs.current[remotePageIndex - 1];
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [readingPartyMode, canControlSync, remotePageIndex, totalPages, settings.mode, currentPage]);

  const goToPage = useCallback(
    (pageNum: number) => {
      const clamped = Math.max(1, Math.min(totalPages, pageNum));
      setCurrentPage(clamped);
      onProgressUpdate?.(clamped, totalPages);
      if (readingPartyMode && canControlSync) {
        onBroadcastPage?.(clamped);
      }
      if (settings.mode === 'webtoon') {
        const target = pageRefs.current[clamped - 1];
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [totalPages, settings.mode, onProgressUpdate, readingPartyMode, canControlSync, onBroadcastPage]
  );

  // Keyboard navigation for Paged modes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        if (settings.mode === 'paged-rtl') {
          if (currentPage > 1) goToPage(currentPage - 1);
        } else if (settings.mode === 'paged-ltr') {
          if (currentPage < totalPages) goToPage(currentPage + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        if (settings.mode === 'paged-rtl') {
          if (currentPage < totalPages) goToPage(currentPage + 1);
        } else if (settings.mode === 'paged-ltr') {
          if (currentPage > 1) goToPage(currentPage - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings.mode, currentPage, totalPages, goToPage]);

  // Webtoon scroll tracker
  const handleWebtoonScroll = () => {
    const container = webtoonContainerRef.current;
    if (!container) return;
    const midY = container.scrollTop + container.clientHeight * 0.35;
    for (let i = 0; i < pageRefs.current.length; i += 1) {
      const el = pageRefs.current[i];
      if (!el) continue;
      if (el.offsetTop <= midY && el.offsetTop + el.offsetHeight >= midY) {
        if (currentPage !== i + 1) {
          setCurrentPage(i + 1);
          onProgressUpdate?.(i + 1, totalPages);
          if (readingPartyMode && canControlSync) {
            onBroadcastPage?.(i + 1);
          }
        }
        break;
      }
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentInput.trim();
    if (!clean || !mediaThreadKey || postingComment || isMuted) return;
    setPostingComment(true);
    setCommentError(null);
    try {
      await postMediaComment({
        mediaKey: mediaThreadKey,
        seriesSlug: chapter.seriesSlug || chapter.chapterSlug,
        episodeSlug: chapter.chapterSlug,
        mediaTitle: `${chapter.seriesTitle} · ${chapter.chapterTitle}`,
        mediaKind,
        profile,
        isVerifiedAdmin,
        text: clean
      });
      setCommentInput('');
    } catch (err) {
      setCommentError(formatFriendlyError(err, 'Gagal mengirim komentar chapter.'));
    } finally {
      setPostingComment(false);
    }
  };

  const bgClass =
    settings.bgTone === 'amoled'
      ? 'bg-black'
      : settings.bgTone === 'sepia'
        ? 'bg-[#1f1a14]'
        : 'bg-[#121318]';

  const currentImg = chapter.images[currentPage - 1] || chapter.images[0];
  const expProgressPct = Math.min(100, Math.round((readSeconds / REQUIRED_READ_SECONDS) * 100));

  return (
    <div className={`relative flex-1 flex flex-col min-h-0 ${bgClass} text-zinc-100 select-none overflow-hidden`}>
      {/* ==================== KOMIKKU TOP OVERLAY BAR ==================== */}
      <div
        className={`absolute top-0 inset-x-0 z-30 transition-transform duration-200 ${
          showHud ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="bg-gradient-to-b from-black/95 via-black/85 to-black/60 backdrop-blur-md border-b border-white/10 px-2.5 sm:px-4 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToSeries}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              title="Kembali ke detail komik"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-white truncate">
                {chapter.seriesTitle || 'JSTReaders'}
              </div>
              <div className="text-[11px] text-teal-300 font-medium truncate">
                {chapter.chapterTitle} · Sub Indo
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* +100 EXP Cultivation Progress / Claim Button */}
            {!isMuted && (
              <button
                type="button"
                disabled={claimingExp || isAlreadyClaimed || readSeconds < REQUIRED_READ_SECONDS}
                onClick={() => void handleClaimExp()}
                title={
                  isAlreadyClaimed
                    ? 'Reward +100 EXP chapter ini sudah diklaim'
                    : readSeconds >= REQUIRED_READ_SECONDS
                      ? 'Klik untuk klaim +100 EXP selesai baca'
                      : `Baca ${formatClock(REQUIRED_READ_SECONDS - readSeconds)} lagi untuk klaim +100 EXP`
                }
                className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isAlreadyClaimed
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                    : readSeconds >= REQUIRED_READ_SECONDS
                      ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 animate-pulse'
                      : 'bg-white/10 border border-white/10 text-zinc-300'
                }`}
              >
                {isAlreadyClaimed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">EXP Diklaim</span>
                  </>
                ) : readSeconds >= REQUIRED_READ_SECONDS ? (
                  <>
                    <Award className="w-3.5 h-3.5" />
                    <span>Klaim +{EXP_PER_ANIME_EPISODE} EXP</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span className="tabular-nums">{expProgressPct}%</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowComments((v) => !v);
                setShowSettings(false);
              }}
              className={`min-w-[36px] min-h-[36px] px-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                showComments ? 'bg-teal-600 text-white' : 'bg-white/10 hover:bg-white/20 text-zinc-200'
              }`}
              title="Komentar Chapter (24 Jam)"
            >
              <MessageSquare className="w-4 h-4" />
              <span className="hidden sm:inline tabular-nums">{comments.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSettings((v) => !v);
                setShowComments(false);
              }}
              className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center cursor-pointer ${
                showSettings ? 'bg-teal-600 text-white' : 'bg-white/10 hover:bg-white/20 text-zinc-200'
              }`}
              title="Pengaturan Pembaca Komikku"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {expStatusMsg && (
          <div className="bg-emerald-950/90 border-b border-emerald-500/40 px-4 py-1.5 text-[11px] font-semibold text-emerald-200 text-center">
            {expStatusMsg}
          </div>
        )}
      </div>

      {/* ==================== KOMIKKU READER SETTINGS SHEET ==================== */}
      {showSettings && (
        <div className="absolute top-14 right-3 z-40 w-72 sm:w-80 rounded-2xl bg-[#1a1c24]/95 backdrop-blur-xl border border-white/15 shadow-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-teal-400" />
              Pengaturan Pembaca
            </span>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-zinc-400">Mode Baca</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'webtoon', label: 'Webtoon', icon: Layers },
                  { id: 'paged-ltr', label: 'Kiri → Kanan', icon: Columns },
                  { id: 'paged-rtl', label: 'Manga RTL', icon: Columns }
                ] as { id: ComicReadingMode; label: string; icon: typeof Layers }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ mode: m.id })}
                  className={`px-2 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center gap-1 cursor-pointer border transition ${
                    settings.mode === m.id
                      ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <m.icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400">
              <span>Lebar Gambar</span>
              <span className="text-teal-300 tabular-nums">{settings.widthPercent}%</span>
            </div>
            <input
              type="range"
              min={60}
              max={100}
              step={5}
              value={settings.widthPercent}
              onChange={(e) => updateSettings({ widthPercent: Number(e.target.value) })}
              className="w-full accent-teal-400 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-zinc-400">Warna Latar</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'amoled', label: 'AMOLED' },
                  { id: 'dark', label: 'Gelap' },
                  { id: 'sepia', label: 'Hangat' }
                ] as { id: ComicReaderBgTone; label: string }[]
              ).map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  onClick={() => updateSettings({ bgTone: tone.id })}
                  className={`py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                    settings.bgTone === tone.id
                      ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {tone.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== EPHEMERAL 24H COMMENTS DRAWER ==================== */}
      {showComments && (
        <div className="absolute top-14 right-3 z-40 w-[92vw] max-w-sm max-h-[72vh] rounded-2xl bg-[#1a1c24]/95 backdrop-blur-xl border border-white/15 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-white">Komentar Chapter (24 Jam)</div>
              <div className="text-[10px] text-zinc-400 truncate max-w-[230px]">
                {chapter.seriesTitle} · {chapter.chapterTitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowComments(false)}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {commentError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 p-2.5 text-[11px] text-rose-200 flex items-center justify-between gap-2">
                <span>{commentError}</span>
                <button
                  type="button"
                  onClick={() => setCommentRetryNonce((n) => n + 1)}
                  className="px-2 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-white font-semibold shrink-0 cursor-pointer"
                >
                  Muat Ulang
                </button>
              </div>
            )}
            {comments.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                Belum ada komentar di chapter ini. Jadilah yang pertama!
              </div>
            ) : (
              (() => {
                const nowMs = Date.now();
                return comments.map((c, idx) => (
                <div key={c.id || `comment:${idx}`} className="rounded-xl bg-white/5 p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <LuxuryAvatarFrame
                        avatarUrl={c.avatarUrl}
                        username={c.username}
                        frameId={c.equippedFrame}
                        size="xs"
                      />
                      <span
                        className={`text-xs font-bold truncate ${
                          c.isDaoSovereign ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {c.isDaoSovereign && <Crown className="w-3 h-3 inline mr-1" />}
                        {c.username}
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        Lv.{c.isDaoSovereign ? '99999' : c.level}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-zinc-500">{formatRemaining24h(c.expiresAtMs, nowMs)}</span>
                      {(c.uid === profile.uid || isStaff) && (
                        <button
                          type="button"
                          onClick={() => {
                            void deleteMediaComment(mediaThreadKey, c.id).catch((err) => {
                              setCommentError(formatFriendlyError(err, 'Gagal menghapus komentar.'));
                            });
                          }}
                          className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                          title="Hapus komentar"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-200 whitespace-pre-wrap break-words">{c.text}</p>
                </div>
                ));
              })()
            )}
          </div>

          {isMuted ? (
            <div className="p-2.5 border-t border-white/10 text-[11px] text-rose-300 text-center bg-rose-500/10">
              Akun Anda sedang di-mute sehingga tidak dapat mengirim komentar.
            </div>
          ) : (
            <form onSubmit={(e) => void handleSendComment(e)} className="p-2.5 border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                maxLength={600}
                placeholder="Tulis komentar chapter..."
                className="flex-1 min-h-[36px] px-3 rounded-xl bg-black/40 border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              />
              <button
                type="submit"
                disabled={postingComment || !commentInput.trim()}
                className="min-h-[36px] px-3 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      )}

      {/* ==================== READER CANVAS ==================== */}
      {settings.mode === 'webtoon' ? (
        <div
          ref={webtoonContainerRef}
          onScroll={handleWebtoonScroll}
          onClick={() => setShowHud((v) => !v)}
          className="flex-1 min-h-0 overflow-y-auto pt-14 pb-24"
        >
          <div className="mx-auto flex flex-col items-center" style={{ width: `${settings.widthPercent}%`, maxWidth: '880px' }}>
            {chapter.images.map((img, idx) => (
              <div
                key={`${chapter.chapterSlug}:${img.index ?? idx}:${idx}`}
                ref={(el) => {
                  pageRefs.current[idx] = el;
                }}
                className="w-full flex justify-center"
              >
                <ComicResilientImage
                  src={img.url}
                  fallbackUrls={img.fallbackUrls}
                  refererHint={img.refererHint}
                  alt={`${chapter.seriesTitle} ${chapter.chapterTitle} - Halaman ${idx + 1}`}
                  loading={idx < 4 ? 'eager' : 'lazy'}
                  showRetryOnFailure
                  className="w-full h-auto block"
                />
              </div>
            ))}
          </div>

          {/* Komikku End-of-Chapter Transition Card */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-auto max-w-xl my-8 px-4"
          >
            <div className="rounded-2xl bg-[#1a1c24] border border-white/10 p-5 text-center space-y-4 shadow-xl">
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-400">
                Selesai Membaca
              </div>
              <div className="text-base font-bold text-white">
                {chapter.seriesTitle} — {chapter.chapterTitle}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {chapter.prevChapterSlug && (!readingPartyMode || canControlSync) && (
                  <button
                    type="button"
                    onClick={() => onNavigateChapter(chapter.prevChapterSlug, chapter.prevChapterProvider)}
                    className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Chapter Sebelumnya</span>
                  </button>
                )}

                {chapter.nextChapterSlug && (!readingPartyMode || canControlSync) ? (
                  <button
                    type="button"
                    onClick={() => onNavigateChapter(chapter.nextChapterSlug, chapter.nextChapterProvider)}
                    className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-teal-500 to-blue-600 hover:brightness-110 text-xs font-bold text-white inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <span>Lanjut Chapter Berikutnya</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : !readingPartyMode ? (
                  <button
                    type="button"
                    onClick={onBackToSeries}
                    className="min-h-[42px] px-5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
                  >
                    Kembali ke Daftar Chapter
                  </button>
                ) : (
                  <div className="text-xs text-zinc-400">
                    Menunggu Host / Staff berpindah ke chapter berikutnya...
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* PAGED MODE (LTR or RTL) */
        <div className="flex-1 min-h-0 flex items-center justify-center relative pt-14 pb-20 overflow-auto">
          {/* Left Tap Zone */}
          <button
            type="button"
            aria-label="Halaman kiri"
            onClick={() => {
              if (settings.mode === 'paged-rtl') {
                if (currentPage < totalPages) goToPage(currentPage + 1);
                else if (chapter.nextChapterSlug) onNavigateChapter(chapter.nextChapterSlug, chapter.nextChapterProvider);
              } else {
                if (currentPage > 1) goToPage(currentPage - 1);
                else if (chapter.prevChapterSlug) onNavigateChapter(chapter.prevChapterSlug, chapter.prevChapterProvider);
              }
            }}
            className="absolute inset-y-14 left-0 w-1/4 z-20 cursor-pointer focus:outline-none"
          />

          {/* Center Tap Zone toggles HUD */}
          <div
            onClick={() => setShowHud((v) => !v)}
            className="mx-auto flex items-center justify-center h-full px-2 cursor-pointer"
            style={{ width: `${settings.widthPercent}%`, maxWidth: '900px' }}
          >
            {currentImg && (
              <ComicResilientImage
                src={currentImg.url}
                fallbackUrls={currentImg.fallbackUrls}
                refererHint={currentImg.refererHint}
                alt={`${chapter.seriesTitle} ${chapter.chapterTitle} - Halaman ${currentPage}`}
                loading="eager"
                showRetryOnFailure
                className="max-h-[calc(100vh-170px)] w-auto max-w-full object-contain mx-auto rounded-sm shadow-2xl"
              />
            )}
          </div>

          {/* Right Tap Zone */}
          <button
            type="button"
            aria-label="Halaman kanan"
            onClick={() => {
              if (settings.mode === 'paged-rtl') {
                if (currentPage > 1) goToPage(currentPage - 1);
                else if (chapter.prevChapterSlug) onNavigateChapter(chapter.prevChapterSlug, chapter.prevChapterProvider);
              } else {
                if (currentPage < totalPages) goToPage(currentPage + 1);
                else if (chapter.nextChapterSlug) onNavigateChapter(chapter.nextChapterSlug, chapter.nextChapterProvider);
              }
            }}
            className="absolute inset-y-14 right-0 w-1/4 z-20 cursor-pointer focus:outline-none"
          />
        </div>
      )}

      {/* Persistent Subtle Corner Page Indicator when HUD hidden */}
      {!showHud && settings.showPageIndicator && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/65 text-[11px] font-bold text-zinc-200 tabular-nums backdrop-blur-sm">
          {currentPage} / {totalPages}
        </div>
      )}

      {/* ==================== KOMIKKU BOTTOM NAVIGATION BAR ==================== */}
      <div
        className={`absolute bottom-0 inset-x-0 z-30 transition-transform duration-200 ${
          showHud ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="bg-gradient-to-t from-black/95 via-black/90 to-black/70 backdrop-blur-md border-t border-white/10 px-3 sm:px-5 py-2.5 flex items-center gap-3">
          <button
            type="button"
            disabled={!chapter.prevChapterSlug || (readingPartyMode && !canControlSync)}
            onClick={() => chapter.prevChapterSlug && onNavigateChapter(chapter.prevChapterSlug, chapter.prevChapterProvider)}
            className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <div className="flex-1 flex items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-bold text-teal-300 tabular-nums shrink-0">
              {currentPage}/{totalPages}
            </span>
            <input
              type="range"
              min={1}
              max={Math.max(1, totalPages)}
              value={currentPage}
              onChange={(e) => goToPage(Number(e.target.value))}
              className="flex-1 accent-teal-400 cursor-pointer"
            />
          </div>

          <button
            type="button"
            disabled={!chapter.nextChapterSlug || (readingPartyMode && !canControlSync)}
            onClick={() => chapter.nextChapterSlug && onNavigateChapter(chapter.nextChapterSlug, chapter.nextChapterProvider)}
            className="min-h-[38px] px-3 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-35 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
