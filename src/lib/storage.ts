import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type {
  AppSourceConfig,
  BanEntry,
  ChapterComment,
  LibraryEntry,
  ProviderSelection,
  ReadingHistoryItem,
  UserPreferences,
  VisitorLogEntry,
} from '../types';
import { OperationType, db, handleFirestoreError, isOwnerUser, safeDocId } from './firebase';

const LS_LIBRARY_KEY = 'jst_readers_library_v1';
const LS_HISTORY_KEY = 'jst_readers_history_v1';
const LS_PREFS_KEY = 'jst_readers_prefs_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  readerMode: 'auto',
  readingDirection: 'rtl',
  imageQuality: 'original',
  readerWidth: '800',
  showHiddenCategory: false,
};

export function loadLocalLibrary(): LibraryEntry[] {
  try {
    const raw = localStorage.getItem(LS_LIBRARY_KEY);
    return raw ? (JSON.parse(raw) as LibraryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalLibrary(entries: LibraryEntry[]) {
  try {
    localStorage.setItem(LS_LIBRARY_KEY, JSON.stringify(entries));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalHistory(): ReadingHistoryItem[] {
  try {
    const raw = localStorage.getItem(LS_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as ReadingHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalHistory(items: ReadingHistoryItem[]) {
  try {
    localStorage.setItem(LS_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(LS_PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveLocalPreferences(prefs: UserPreferences) {
  try {
    localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function isVerifiedUser(user: User | null): user is User {
  return Boolean(user && user.uid && user.emailVerified);
}

export async function ensureCloudUserProfile(user: User): Promise<void> {
  if (!isVerifiedUser(user)) return;
  const userPath = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const displayName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Pembaca JST'
    ).slice(0, 80);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          ownerId: user.uid,
          displayName,
          createdAt: snap.data().createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function fetchCloudLibrary(user: User): Promise<LibraryEntry[]> {
  if (!isVerifiedUser(user)) return [];
  const path = `users/${user.uid}/library`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'library'),
      where('ownerId', '==', user.uid),
      orderBy('updatedAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        comicId: data.comicId,
        title: data.title,
        coverUrl: data.coverUrl || '',
        provider: data.provider,
        type: data.type,
        category: data.category,
        latestChapter: data.latestChapter,
        addedAtMs: data.addedAt?.toMillis?.() || Date.now(),
        updatedAtMs: data.updatedAt?.toMillis?.() || Date.now(),
      } as LibraryEntry;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudLibraryEntry(
  user: User,
  entry: LibraryEntry
): Promise<void> {
  if (!isVerifiedUser(user)) return;
  const docId = safeDocId(entry.comicId);
  const path = `users/${user.uid}/library/${docId}`;
  try {
    const ref = doc(db, 'users', user.uid, 'library', docId);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      ownerId: user.uid,
      comicId: entry.comicId.slice(0, 180),
      title: entry.title.slice(0, 200),
      coverUrl: (entry.coverUrl || '').slice(0, 600),
      provider: entry.provider,
      type: entry.type,
      category: entry.category,
      addedAt: existing.exists()
        ? existing.data().addedAt || serverTimestamp()
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (entry.latestChapter) {
      payload.latestChapter = entry.latestChapter.slice(0, 80);
    }
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeCloudLibraryEntry(
  user: User,
  comicId: string
): Promise<void> {
  if (!isVerifiedUser(user)) return;
  const docId = safeDocId(comicId);
  const path = `users/${user.uid}/library/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'library', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudHistory(user: User): Promise<ReadingHistoryItem[]> {
  if (!isVerifiedUser(user)) return [];
  const path = `users/${user.uid}/history`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'history'),
      where('ownerId', '==', user.uid),
      orderBy('updatedAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        comicId: data.comicId,
        title: data.title,
        coverUrl: data.coverUrl || '',
        provider: data.provider,
        type: data.type,
        lastChapterId: data.lastChapterId,
        lastChapterNumber: data.lastChapterNumber,
        lastChapterTitle: data.lastChapterTitle || '',
        lastPageIndex: Number(data.lastPageIndex || 0),
        totalPages: Number(data.totalPages || 0),
        scrollRatio: Number(data.scrollRatio || 0),
        recentChapterIds: Array.isArray(data.recentChapterIds)
          ? data.recentChapterIds
          : [],
        updatedAtMs: data.updatedAt?.toMillis?.() || Date.now(),
      } as ReadingHistoryItem;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudHistoryItem(
  user: User,
  item: ReadingHistoryItem
): Promise<void> {
  if (!isVerifiedUser(user)) return;
  const docId = safeDocId(item.comicId);
  const path = `users/${user.uid}/history/${docId}`;
  try {
    const ref = doc(db, 'users', user.uid, 'history', docId);
    const recent = item.recentChapterIds
      .map((id) => String(id).slice(0, 200))
      .slice(-200);
    await setDoc(ref, {
      ownerId: user.uid,
      comicId: item.comicId.slice(0, 180),
      title: item.title.slice(0, 200),
      coverUrl: (item.coverUrl || '').slice(0, 600),
      provider: item.provider,
      type: item.type,
      lastChapterId: item.lastChapterId.slice(0, 200),
      lastChapterNumber: item.lastChapterNumber.slice(0, 40),
      lastChapterTitle: (item.lastChapterTitle || '').slice(0, 200),
      lastPageIndex: Math.max(0, Math.min(5000, Math.round(item.lastPageIndex))),
      totalPages: Math.max(0, Math.min(5000, Math.round(item.totalPages || 0))),
      scrollRatio: Math.max(0, Math.min(1, Number(item.scrollRatio || 0))),
      recentChapterIds: recent,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeCloudHistoryItem(
  user: User,
  comicId: string
): Promise<void> {
  if (!isVerifiedUser(user)) return;
  const docId = safeDocId(comicId);
  const path = `users/${user.uid}/history/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'history', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudPreferences(
  user: User
): Promise<UserPreferences | null> {
  if (!isVerifiedUser(user)) return null;
  const path = `users/${user.uid}/settings/preferences`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'settings', 'preferences'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      theme: d.theme || 'dark',
      readerMode: d.readerMode || 'auto',
      readingDirection: d.readingDirection || 'rtl',
      imageQuality: d.imageQuality || 'original',
      readerWidth: d.readerWidth || '800',
      showHiddenCategory: Boolean(d.showHiddenCategory),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveCloudPreferences(
  user: User,
  prefs: UserPreferences
): Promise<void> {
  if (!isVerifiedUser(user)) return;
  const path = `users/${user.uid}/settings/preferences`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'settings', 'preferences'), {
      ownerId: user.uid,
      theme: prefs.theme,
      readerMode: prefs.readerMode,
      readingDirection: prefs.readingDirection,
      imageQuality: prefs.imageQuality,
      readerWidth: prefs.readerWidth,
      showHiddenCategory: Boolean(prefs.showHiddenCategory),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==================== GLOBAL APP CONFIG (OWNER-CONTROLLED) ====================
export async function fetchAppSourceConfig(): Promise<AppSourceConfig | null> {
  const path = 'appConfig/sourceSettings';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'sourceSettings'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      activeProvider: (d.activeProvider || 'auto') as ProviderSelection,
      customApiUrl: String(d.customApiUrl || ''),
      updatedAt: d.updatedAt?.toMillis?.() || Date.now(),
      updatedBy: d.updatedBy || '',
    };
  } catch {
    return null;
  }
}

export async function saveAppSourceConfig(
  user: User,
  activeProvider: ProviderSelection,
  customApiUrl: string
): Promise<void> {
  if (!isOwnerUser(user)) throw new Error('Hanya Owner yang dapat mengubah sumber API.');
  const path = 'appConfig/sourceSettings';
  try {
    await setDoc(doc(db, 'appConfig', 'sourceSettings'), {
      activeProvider,
      customApiUrl: customApiUrl.trim().slice(0, 300),
      updatedBy: (user.email || '').toLowerCase().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==================== BAN CHECK & VISITOR LOGS ====================
export async function checkMyEmailBan(email: string): Promise<BanEntry | null> {
  const norm = email.toLowerCase().trim();
  const path = `bansByEmail/${norm}`;
  try {
    const snap = await getDoc(doc(db, 'bansByEmail', norm));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      target: d.target || norm,
      reason: d.reason || 'Akun Anda telah diblokir oleh Owner.',
      bannedBy: d.bannedBy || '',
      createdAtMs: d.createdAt?.toMillis?.() || Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function recordVisitorLog(user: User, ip: string): Promise<void> {
  if (!isVerifiedUser(user) || !user.email) return;
  const path = 'visitorLogs';
  try {
    await addDoc(collection(db, 'visitorLogs'), {
      userId: user.uid,
      email: user.email.toLowerCase().slice(0, 160),
      ip: (ip || 'unknown').slice(0, 64),
      userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : '').slice(0, 200),
      visitedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchVisitorLogs(user: User): Promise<VisitorLogEntry[]> {
  if (!isOwnerUser(user)) return [];
  const path = 'visitorLogs';
  try {
    const q = query(
      collection(db, 'visitorLogs'),
      orderBy('visitedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId || '',
        email: data.email || '',
        ip: data.ip || 'unknown',
        userAgent: data.userAgent || '',
        visitedAtMs: data.visitedAt?.toMillis?.() || Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchOwnerBans(user: User): Promise<{
  emails: BanEntry[];
  ips: BanEntry[];
}> {
  if (!isOwnerUser(user)) return { emails: [], ips: [] };
  try {
    const [emailSnap, ipSnap] = await Promise.all([
      getDocs(query(collection(db, 'bansByEmail'), limit(150))),
      getDocs(query(collection(db, 'bansByIp'), limit(150))),
    ]);
    return {
      emails: emailSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          target: data.target || d.id,
          reason: data.reason || '',
          bannedBy: data.bannedBy || '',
          createdAtMs: data.createdAt?.toMillis?.() || Date.now(),
        };
      }),
      ips: ipSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          target: data.target || d.id,
          reason: data.reason || '',
          bannedBy: data.bannedBy || '',
          createdAtMs: data.createdAt?.toMillis?.() || Date.now(),
        };
      }),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bansByEmail');
  }
}

export async function addEmailBan(
  user: User,
  targetEmail: string,
  reason: string
): Promise<void> {
  if (!isOwnerUser(user)) throw new Error('Akses khusus Owner.');
  const norm = targetEmail.toLowerCase().trim();
  if (!norm || norm === 'zencrimson18@gmail.com') {
    throw new Error('Email tidak valid atau tidak boleh memblokir Owner.');
  }
  const path = `bansByEmail/${norm}`;
  try {
    await setDoc(doc(db, 'bansByEmail', norm), {
      target: norm.slice(0, 160),
      reason: (reason || 'Diblokir oleh Owner').slice(0, 200),
      bannedBy: (user.email || '').toLowerCase(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeEmailBan(user: User, targetEmail: string): Promise<void> {
  if (!isOwnerUser(user)) throw new Error('Akses khusus Owner.');
  const norm = targetEmail.toLowerCase().trim();
  const path = `bansByEmail/${norm}`;
  try {
    await deleteDoc(doc(db, 'bansByEmail', norm));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addIpBan(
  user: User,
  targetIp: string,
  reason: string
): Promise<void> {
  if (!isOwnerUser(user)) throw new Error('Akses khusus Owner.');
  const norm = targetIp.trim();
  const docId = safeDocId(norm);
  const path = `bansByIp/${docId}`;
  try {
    await setDoc(doc(db, 'bansByIp', docId), {
      target: norm.slice(0, 64),
      reason: (reason || 'IP diblokir oleh Owner').slice(0, 200),
      bannedBy: (user.email || '').toLowerCase(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeIpBan(user: User, ipOrDocId: string): Promise<void> {
  if (!isOwnerUser(user)) throw new Error('Akses khusus Owner.');
  const docId = safeDocId(ipOrDocId);
  const path = `bansByIp/${docId}`;
  try {
    await deleteDoc(doc(db, 'bansByIp', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ==================== CHAPTER COMMENTS ====================
export async function fetchChapterComments(
  chapterKey: string
): Promise<ChapterComment[]> {
  const path = 'chapterComments';
  try {
    const q = query(
      collection(db, 'chapterComments'),
      where('chapterKey', '==', chapterKey.slice(0, 120)),
      limit(100)
    );
    const snap = await getDocs(q);
    const list: ChapterComment[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        comicId: data.comicId || '',
        chapterKey: data.chapterKey || '',
        authorId: data.authorId || '',
        authorName: data.authorName || 'Pembaca',
        content: data.content || '',
        createdAtMs: data.createdAt?.toMillis?.() || Date.now(),
      };
    });
    list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function postChapterComment(
  user: User,
  comicId: string,
  chapterKey: string,
  content: string
): Promise<void> {
  if (!isVerifiedUser(user)) throw new Error('Masuk dan verifikasi akun terlebih dahulu.');
  const trimmed = content.trim().slice(0, 500);
  if (!trimmed) throw new Error('Isi komentar tidak boleh kosong.');
  const path = 'chapterComments';
  try {
    const authorName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Pembaca JST'
    ).slice(0, 80);
    await addDoc(collection(db, 'chapterComments'), {
      comicId: comicId.slice(0, 180),
      chapterKey: chapterKey.slice(0, 120),
      authorId: user.uid,
      authorName,
      content: trimmed,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteChapterComment(commentId: string): Promise<void> {
  const path = `chapterComments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'chapterComments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
