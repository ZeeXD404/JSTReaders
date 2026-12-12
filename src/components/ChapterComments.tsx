import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { MessageSquare, Send, Trash2 } from 'lucide-react';
import { isOwnerUser, safeDocId } from '../lib/firebase';
import {
  deleteChapterComment,
  fetchChapterComments,
  postChapterComment,
} from '../lib/storage';
import type { ChapterComment } from '../types';

interface ChapterCommentsProps {
  user: User;
  comicId: string;
  chapterId: string;
  chapterNumber: string;
}

export function buildChapterCommentKey(
  comicId: string,
  chapterNumber: string
): string {
  const cleanComic = safeDocId(comicId).slice(0, 88);
  const cleanNum = safeDocId(chapterNumber || '1').slice(0, 24);
  return `${cleanComic}__ch_${cleanNum}`.slice(0, 120);
}

export const ChapterComments: React.FC<ChapterCommentsProps> = ({
  user,
  comicId,
  chapterId,
  chapterNumber,
}) => {
  const chapterKey = buildChapterCommentKey(comicId, chapterNumber || chapterId);
  const [comments, setComments] = useState<ChapterComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOwner = isOwnerUser(user);

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchChapterComments(chapterKey);
      setComments(list);
    } catch {
      setError('Gagal memuat komentar chapter.');
    } finally {
      setLoading(false);
    }
  }, [chapterKey]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await postChapterComment(user, comicId, chapterKey, trimmed);
      setContent('');
      await loadComments();
    } catch (err: any) {
      setError(err?.message?.includes('PERMISSION_DENIED')
        ? 'Anda tidak memiliki izin untuk mengirim komentar.'
        : 'Gagal mengirim komentar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteChapterComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setError('Gagal menghapus komentar.');
    }
  };

  return (
    <div className="space-y-4 text-left">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-rose-500" />
          <h3 className="font-display text-sm sm:text-base font-semibold text-white">
            Komentar Chapter {chapterNumber} ({comments.length})
          </h3>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <textarea
          rows={2}
          maxLength={500}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`Tulis komentar untuk Chapter ${chapterNumber}...`}
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500 resize-none"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono text-zinc-500">
            {content.length}/500
          </span>
          <button
            type="submit"
            disabled={submitting || !content.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-xs font-semibold transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Mengirim...' : 'Kirim Komentar'}</span>
          </button>
        </div>
      </form>

      {error && (
        <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 rounded-xl bg-zinc-900 animate-pulse" />
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-5 text-center">
          <p className="text-xs text-zinc-400">
            Belum ada komentar di chapter ini. Jadilah yang pertama berkomentar!
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {comments.map((c) => {
            const canDelete = isOwner || c.authorId === user.uid;
            return (
              <div
                key={c.id}
                className="rounded-xl border border-zinc-800/90 bg-zinc-900/70 px-4 py-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-zinc-100 truncate">
                      {c.authorName}
                    </span>
                    <span className="text-[11px] text-zinc-500 shrink-0">
                      {new Date(c.createdAtMs).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                      title="Hapus komentar"
                      aria-label="Hapus komentar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                  {c.content}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
