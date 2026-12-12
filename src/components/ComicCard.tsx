import React, { useState } from 'react';
import { Bookmark, BookOpen } from 'lucide-react';
import type { ComicSummary } from '../types';

interface ComicCardProps {
  comic: ComicSummary;
  bookmarked?: boolean;
  lastChapterLabel?: string;
  onSelect: (comic: ComicSummary) => void;
}

const TYPE_LABEL: Record<string, string> = {
  manga: 'Manga',
  manhwa: 'Manhwa',
  manhua: 'Manhua',
  unknown: 'Komik',
};

export const ComicCard: React.FC<ComicCardProps> = ({
  comic,
  bookmarked,
  lastChapterLabel,
  onSelect,
}) => {
  const [imgSrc, setImgSrc] = useState<string>(comic.coverUrl);
  const [failed, setFailed] = useState<boolean>(!comic.coverUrl);

  const handleImageError = () => {
    if (comic.fallbackCoverUrl && imgSrc !== comic.fallbackCoverUrl) {
      setImgSrc(comic.fallbackCoverUrl);
    } else {
      setFailed(true);
    }
  };

  const typeLabel = TYPE_LABEL[comic.type] || 'Komik';
  const statusText = comic.status || 'Berlangsung';

  return (
    <button
      type="button"
      onClick={() => onSelect(comic)}
      className="group text-left w-full flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-xl transition-transform duration-150 ease-out hover:-translate-y-0.5"
    >
      <div className="relative w-full aspect-[3/4] rounded-xl overflow-hidden bg-zinc-200 dark:bg-[#181820] border border-zinc-200/80 dark:border-zinc-800/80">
        {!failed && imgSrc ? (
          <img
            src={imgSrc}
            alt={`Sampul ${comic.title}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={handleImageError}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950">
            <BookOpen className="w-8 h-8 text-zinc-500 mb-2" />
            <span className="text-xs font-semibold text-zinc-200 line-clamp-3 leading-snug">
              {comic.title}
            </span>
          </div>
        )}

        {/* Measured scrim for legible bottom metadata */}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

        {bookmarked && (
          <div
            className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center shadow-sm"
            title="Ada di Pustaka"
          >
            <Bookmark className="w-3.5 h-3.5 fill-current" />
          </div>
        )}

        <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-100">
          <span className="truncate">
            {lastChapterLabel || comic.latestChapter || 'Baca sekarang'}
          </span>
        </div>
      </div>

      {/* Clean official metadata without external source names */}
      <div className="pt-2.5 px-0.5 space-y-1">
        <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-snug group-hover:text-rose-500 transition-colors">
          {comic.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
          <span>{typeLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{statusText}</span>
        </div>
      </div>
    </button>
  );
};
