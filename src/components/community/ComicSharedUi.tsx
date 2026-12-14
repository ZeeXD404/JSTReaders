import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BookOpen, RefreshCw } from 'lucide-react';
import {
  buildComicImageRenderCandidates,
  fetchComicImageNativeDataUrl,
  isHotlinkProtectedComicImageUrl
} from '../../services/comicService';

interface ComicResilientImageProps {
  src: string;
  fallbackUrls?: string[];
  refererHint?: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  onAllFailed?: () => void;
  showRetryOnFailure?: boolean;
}

export const ComicResilientImage: React.FC<ComicResilientImageProps> = ({
  src,
  fallbackUrls = [],
  refererHint,
  alt,
  className = '',
  loading = 'lazy',
  onAllFailed,
  showRetryOnFailure = false
}) => {
  const candidates = useMemo(
    () => buildComicImageRenderCandidates(src, fallbackUrls, refererHint),
    [src, fallbackUrls, refererHint]
  );

  const [candIndex, setCandIndex] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [nativeDataUrl, setNativeDataUrl] = useState<string | null>(null);
  const [nativeAttempted, setNativeAttempted] = useState(false);
  const onAllFailedRef = useRef(onAllFailed);
  onAllFailedRef.current = onAllFailed;

  const fallbackKey = fallbackUrls.join('|');

  useEffect(() => {
    setCandIndex(0);
    setNativeDataUrl(null);
    setNativeAttempted(false);
  }, [src, fallbackKey, refererHint]);

  // Proactively fetch hotlink-protected comic images via native CapacitorHttp on Android APK
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !src || nativeDataUrl || nativeAttempted) return;
    if (!isHotlinkProtectedComicImageUrl(src) && !refererHint) return;
    let cancelled = false;
    setNativeAttempted(true);
    void fetchComicImageNativeDataUrl(src, fallbackUrls, refererHint).then((resUrl) => {
      if (!cancelled && resUrl) {
        setNativeDataUrl(resUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [src, fallbackKey, refererHint, nativeDataUrl, nativeAttempted, reloadNonce]);

  const activeSrc = nativeDataUrl || candidates[candIndex] || '';

  useEffect(() => {
    if (candidates.length === 0 || candIndex < candidates.length || nativeDataUrl) return;
    if (Capacitor.isNativePlatform() && !nativeAttempted) {
      let cancelled = false;
      setNativeAttempted(true);
      void fetchComicImageNativeDataUrl(src, fallbackUrls, refererHint).then((resUrl) => {
        if (cancelled) return;
        if (resUrl) {
          setNativeDataUrl(resUrl);
        } else {
          onAllFailedRef.current?.();
        }
      });
      return () => {
        cancelled = true;
      };
    }
    onAllFailedRef.current?.();
  }, [candIndex, candidates.length, nativeDataUrl, nativeAttempted, src, fallbackKey, refererHint]);

  if (!activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center p-3 bg-gradient-to-br from-[#1f222d] to-[#121318] text-zinc-400 select-none ${className}`}
      >
        <BookOpen className="w-7 h-7 text-teal-400/70 shrink-0" />
        {alt && (
          <span className="mt-1.5 text-[10px] text-center line-clamp-2 leading-tight text-zinc-400">
            {alt}
          </span>
        )}
        {showRetryOnFailure && candidates.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setCandIndex(0);
              setNativeDataUrl(null);
              setNativeAttempted(false);
              setReloadNonce((n) => n + 1);
            }}
            className="mt-2 px-2.5 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Muat Ulang Gambar</span>
          </button>
        )}
      </div>
    );
  }

  const finalSrc =
    nativeDataUrl ||
    (reloadNonce > 0
      ? `${activeSrc}${activeSrc.includes('?') ? '&' : '?'}_r=${reloadNonce}`
      : activeSrc);

  return (
    <img
      src={finalSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (nativeDataUrl) {
          setNativeDataUrl(null);
        } else {
          setCandIndex((prev) => prev + 1);
        }
      }}
      className={className}
    />
  );
};

interface JstReadersLogoProps {
  size?: 'sm' | 'lg';
}

const JST_READERS_LOGO_SRC = '/assets/aistudio/1797087662622_b18d3402.jpg';

/**
 * Official JSTReaders emblem
 */
export const JstReadersLogo: React.FC<JstReadersLogoProps> = ({ size = 'lg' }) => {
  const isLg = size === 'lg';
  if (!isLg) {
    return (
      <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/15 bg-[#121822] shrink-0 shadow-md select-none">
        <img
          src={JST_READERS_LOGO_SRC}
          alt="JSTReaders"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div className="relative flex items-center justify-center w-52 h-52 sm:w-64 sm:h-64">
        <div className="absolute -inset-4 rounded-full bg-rose-500/15 blur-3xl pointer-events-none" />
        <div className="relative w-full h-full rounded-3xl overflow-hidden border border-white/10 shadow-[0_18px_50px_rgba(244,63,94,0.18)] bg-[#121822]">
          <img
            src={JST_READERS_LOGO_SRC}
            alt="JSTReaders"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <p className="mt-4 text-sm sm:text-base font-medium text-zinc-300 tracking-wide px-4 text-center">
        Baca Manhwa, Manhua, Manga Berbahasa Indonesia
      </p>
    </div>
  );
};

interface JstReadersSplashScreenProps {
  statusText?: string;
  durationMs?: number;
}

export const JstReadersSplashScreen: React.FC<JstReadersSplashScreenProps> = ({
  statusText = 'Menyiapkan katalog JSTReaders...',
  durationMs = 0
}) => {
  const [progressPct, setProgressPct] = useState(durationMs > 0 ? 6 : 50);

  useEffect(() => {
    if (durationMs <= 0) {
      setProgressPct(50);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.max(6, Math.round((elapsed / durationMs) * 100)));
      setProgressPct(pct);
      if (pct >= 100) window.clearInterval(timer);
    }, 60);
    return () => window.clearInterval(timer);
  }, [durationMs]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center min-h-[420px] bg-[#121822] px-6 py-10 relative overflow-hidden">
      {/* Subtle JSTReaders ambient backdrop matching logo */}
      <div className="pointer-events-none absolute inset-0 opacity-40">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[380px] h-[380px] rounded-full bg-rose-500/10 blur-[105px]" />
      </div>

      <div className="relative z-10 flex flex-col items-center max-w-md w-full">
        <JstReadersLogo size="lg" />

        <div className="mt-7 w-56 sm:w-64 h-1.5 rounded-full bg-white/10 overflow-hidden">
          {durationMs > 0 ? (
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 via-red-400 to-white transition-all duration-100 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          ) : (
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-rose-500 via-red-400 to-white animate-[pulse_1.1s_ease-in-out_infinite] translate-x-1/2" />
          )}
        </div>
        <p className="mt-3 text-xs text-zinc-400 text-center">{statusText}</p>
      </div>
    </div>
  );
};
