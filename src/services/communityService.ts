import {
  Timestamp,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { OperationType, auth, db, handleFirestoreError, OWNER_EMAIL } from '../lib/firebase';
import {
  ALL_OWNER_FRAMES,
  type AnimatedFrameId,
  EXP_PER_ANIME_EPISODE,
  FRAME_PRICE_IDR,
  PAID_FRAME_IDS,
  type PaidFrameId,
  PROFILE_FRAMES_CATALOG,
  VIP_BUNDLE_ITEM_ID,
  VIP_BUNDLE_PRICE_IDR,
  VIP_BUNDLE_TRIAL_DAYS,
  VIP_CHIBI_FRAME_IDS,
  VIP_FRAME_PRICE_IDR,
  VIP_TRIAL_DAYS,
  calculateCultivationProgress,
  isValidFrameId,
  isVipChibiFrameId,
} from '../shared/cultivationSystem';
import {
  type AchievementBadgeRecord,
  type BadgeAnimationSpeed,
  type BadgeAnimationStyle,
  type BadgeGlowLevel,
  type BadgeIconKey,
  type BadgeShape,
  SYSTEM_VIP_BADGE,
  isValidBadgeGlowLevel,
  isValidBadgeIcon,
  isValidBadgeShape,
  isValidBadgeSpeed,
  isValidBadgeStyle,
  sanitizeHexColor,
} from '../shared/achievementBadges';

export type ActivityType = 'none' | 'listen' | 'game';

export type CommunityMediaKind =
  | 'Donghua'
  | 'Anime'
  | 'Movie'
  | 'Drakor'
  | 'Special'
  | 'Manga'
  | 'Manhua'
  | 'Manhwa';

export interface ChatGroupRecord {
  id: string;
  name: string;
  description: string;
  ownerUid: string;
  visibility: 'public' | 'private';
}

export interface PublicProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  equippedFrame: AnimatedFrameId;
  unlockedFrames: AnimatedFrameId[];
  frameExpirations?: Record<string, number>;
  equippedNameplate: string;
  activityType: ActivityType;
  activityTitle: string;
  activitySubtitle: string;
  activityExtra: string;
  roles: string[];
  exp: number;
  messageCount: number;
  isDaoSovereign: boolean;
  lastExpAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WatchedEpisodeRecord {
  episodeKey: string;
  seriesTitle: string;
  episodeLabel: string;
  watchedSeconds: number;
  durationSeconds: number;
  expGranted: number;
  createdAtMs: number;
}

export interface MediaCommentRecord {
  id: string;
  mediaKey: string;
  seriesSlug: string;
  episodeSlug: string;
  mediaTitle: string;
  mediaKind: CommunityMediaKind;
  uid: string;
  username: string;
  avatarUrl: string;
  equippedFrame: AnimatedFrameId;
  level: number;
  realmName: string;
  isDaoSovereign: boolean;
  text: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export type FrameOrderItemId = PaidFrameId | typeof VIP_BUNDLE_ITEM_ID;

export interface FrameOrderRecord {
  id: string;
  buyerUid: string;
  buyerName: string;
  frameId: FrameOrderItemId;
  frameName: string;
  amountIdr: number;
  paymentCode: string;
  payerAccountName: string;
  txReference: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MutedUserRecord {
  uid: string;
  username: string;
  reason: string;
  mutedByUid: string;
  mutedByName: string;
  durationMinutes: number;
  mutedAtMs: number;
  mutedUntilMs: number;
}

export interface TeamAdminRecord {
  uid: string;
  username: string;
  grantedByUid: string;
  grantedAtMs: number;
}

export interface ModeratorRecord {
  uid: string;
  username: string;
  grantedByUid: string;
  grantedAtMs: number;
}

const DOC_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const MEDIA_COMMENT_TTL_MS = 24 * 60 * 60 * 1000;

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof (val as any).toMillis === 'function') return (val as any).toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function isVerifiedOwnerDaoUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.trim().toLowerCase() === OWNER_EMAIL
  );
}

export function formatFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;

  const mapMsg = (msg: string): string | null => {
    const lower = msg.toLowerCase();
    if (
      lower.includes('unauthenticated') ||
      lower.includes('invalid authentication') ||
      lower.includes('authentication credential') ||
      lower.includes('auth/user-token-expired') ||
      lower.includes('auth/invalid-user-token') ||
      lower.includes('id token')
    ) {
      return 'Sesi autentikasi Anda kedaluwarsa. Silakan muat ulang atau masuk kembali.';
    }
    if (
      lower.includes('permission') ||
      lower.includes('missing or insufficient') ||
      lower.includes('insufficient permissions')
    ) {
      return 'Akses ditolak atau izin tidak mencukupi. Pastikan akun Anda terverifikasi dan tidak diblokir.';
    }
    if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
      return 'Koneksi ke server terganggu. Periksa internet Anda lalu coba kembali.';
    }
    if (lower.includes('resource-exhausted') || lower.includes('quota')) {
      return 'Batas permintaan tercapai. Tunggu beberapa saat lalu coba lagi.';
    }
    if (lower.includes('not-found') || lower.includes('no document to update')) {
      return 'Data yang dituju sudah tidak tersedia atau telah dihapus.';
    }
    return null;
  };

  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      const innerStr = String(parsed?.error || '');
      const mapped = mapMsg(innerStr);
      if (mapped) return mapped;
      if (innerStr && innerStr.length <= 160 && !innerStr.toLowerCase().includes('authentication')) {
        return innerStr;
      }
    } catch {
      // fall through
    }
    return fallback;
  }

  return mapMsg(raw) || raw;
}

export function sanitizeSafeMediaUrl(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('https://')) {
    if (/[\s"'`<>\\()]/.test(trimmed)) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && parsed.hostname) {
        return trimmed;
      }
    } catch {
      return '';
    }
  }
  return '';
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  maxChars: number
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas harus berupa gambar (PNG, JPG, atau WEBP).');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar yang dipilih.'));
      el.src = bitmapUrl;
    });

    let scale = Math.min(1, maxWidth / Math.max(1, img.width), maxHeight / Math.max(1, img.height));
    let attempts = 0;

    while (attempts < 7) {
      const w = Math.max(32, Math.round(img.width * scale));
      const h = Math.max(32, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
      ctx.drawImage(img, 0, 0, w, h);

      for (const quality of [0.84, 0.7, 0.56, 0.42, 0.3]) {
        const webpUrl = canvas.toDataURL('image/webp', quality);
        if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= maxChars) {
          return webpUrl;
        }
        const jpgUrl = canvas.toDataURL('image/jpeg', quality);
        if (jpgUrl.length <= maxChars) {
          return jpgUrl;
        }
      }

      scale *= 0.72;
      attempts += 1;
    }

    throw new Error('Ukuran gambar terlalu besar setelah kompresi. Pilih gambar lebih kecil.');
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function isFrameUnlockedForProfile(
  profile: Pick<PublicProfile, 'unlockedFrames' | 'frameExpirations' | 'isDaoSovereign'> | null | undefined,
  frameId: AnimatedFrameId | string,
  nowMs = Date.now(),
  isVerifiedOwner = false
): boolean {
  if (!frameId || frameId === 'none') return true;
  if (isVerifiedOwner && profile?.isDaoSovereign) return true;
  if (!profile) return false;
  if (!profile.unlockedFrames.includes(frameId as AnimatedFrameId)) return false;
  if (isVipChibiFrameId(frameId)) {
    const expMs = profile.frameExpirations?.[frameId];
    return typeof expMs === 'number' && Number.isFinite(expMs) && expMs > nowMs;
  }
  return true;
}

export function getFrameRemainingDays(
  profile: Pick<PublicProfile, 'frameExpirations'> | null | undefined,
  frameId: string,
  nowMs = Date.now()
): number | null {
  if (!isVipChibiFrameId(frameId)) return null;
  const expMs = profile?.frameExpirations?.[frameId];
  if (typeof expMs !== 'number' || !Number.isFinite(expMs)) return 0;
  if (expMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((expMs - nowMs) / 86_400_000));
}

function mapProfileDoc(uid: string, d: Record<string, any>): PublicProfile {
  const unlockedRaw: unknown[] = Array.isArray(d.unlockedFrames) ? d.unlockedFrames : ['none'];
  const unlockedFrames = unlockedRaw.filter(isValidFrameId);
  if (!unlockedFrames.includes('none')) unlockedFrames.unshift('none');

  const rawExpirations =
    d.frameExpirations && typeof d.frameExpirations === 'object' ? d.frameExpirations : {};
  const frameExpirations: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawExpirations)) {
    if (isValidFrameId(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
      frameExpirations[k] = Math.floor(v);
    }
  }

  let equippedFrame: AnimatedFrameId = isValidFrameId(d.equippedFrame) ? d.equippedFrame : 'none';
  if (
    !Boolean(d.isDaoSovereign) &&
    isVipChibiFrameId(equippedFrame) &&
    !(frameExpirations[equippedFrame] > Date.now())
  ) {
    equippedFrame = 'none';
  }

  const activityType: ActivityType =
    d.activityType === 'listen' || d.activityType === 'game' ? d.activityType : 'none';
  const roles = Array.isArray(d.roles)
    ? d.roles.filter((r: unknown): r is string => typeof r === 'string').slice(0, 8)
    : [];

  return {
    uid: String(d.uid || uid),
    username: String(d.username || 'Pembaca JST'),
    displayName: String(d.displayName || d.username || 'Pembaca JST'),
    bio: String(d.bio || ''),
    avatarUrl: String(d.avatarUrl || ''),
    bannerUrl: String(d.bannerUrl || ''),
    equippedFrame,
    unlockedFrames,
    frameExpirations,
    equippedNameplate: String(d.equippedNameplate || (d.isDaoSovereign ? 'oc_amber' : 'oc_blurple')),
    activityType,
    activityTitle: String(d.activityTitle || ''),
    activitySubtitle: String(d.activitySubtitle || ''),
    activityExtra: String(d.activityExtra || ''),
    roles,
    exp: typeof d.exp === 'number' && Number.isFinite(d.exp) ? Math.max(0, Math.floor(d.exp)) : 0,
    messageCount:
      typeof d.messageCount === 'number' && Number.isFinite(d.messageCount)
        ? Math.max(0, Math.floor(d.messageCount))
        : 0,
    isDaoSovereign: Boolean(d.isDaoSovereign),
    lastExpAtMs: tsToMs(d.lastExpAt),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export async function ensureUserAccountAndProfile(user: User): Promise<PublicProfile> {
  const uid = user.uid;
  const isOwnerDao = isVerifiedOwnerDaoUser(user);
  const safeEmail = (user.email || '').slice(0, 160);
  const rawName = (user.displayName || safeEmail.split('@')[0] || 'Pembaca JST')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
  const defaultUsername = rawName.length >= 2 ? rawName : 'Pembaca JST';

  // Ensure /users/{uid} private user document (matching unified rules)
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        displayName: defaultUsername,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  // Ensure /admins/{uid} sentinel strictly for Owner
  if (isOwnerDao) {
    try {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          email: safeEmail.toLowerCase(),
          grantedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
    }
  }

  const profilePath = `profiles/${uid}`;
  try {
    const profileRef = doc(db, 'profiles', uid);
    const profileSnap = await getDoc(profileRef);
    if (!profileSnap.exists()) {
      const safeAvatar = sanitizeSafeMediaUrl(user.photoURL || '', 28000);
      await setDoc(profileRef, {
        uid,
        username: defaultUsername,
        displayName: defaultUsername,
        bio: isOwnerDao
          ? 'Penguasa Tertinggi Level 99999 · Owner JST Readers'
          : 'Pembaca & Kultivator JST Readers',
        avatarUrl: safeAvatar,
        bannerUrl: '',
        equippedFrame: isOwnerDao ? 'dao_supreme' : 'none',
        unlockedFrames: isOwnerDao ? ALL_OWNER_FRAMES : ['none'],
        equippedNameplate: isOwnerDao ? 'oc_amber' : 'oc_blurple',
        activityType: 'none',
        activityTitle: '',
        activitySubtitle: '',
        activityExtra: '',
        roles: [],
        exp: 0,
        messageCount: 0,
        isDaoSovereign: isOwnerDao,
        lastExpAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const createdSnap = await getDoc(profileRef);
      return mapProfileDoc(uid, createdSnap.data() || {});
    }

    const existing = mapProfileDoc(uid, profileSnap.data() || {});
    if (
      isOwnerDao &&
      (!existing.isDaoSovereign ||
        !ALL_OWNER_FRAMES.every((f: AnimatedFrameId) => existing.unlockedFrames.includes(f)))
    ) {
      await updateDoc(profileRef, {
        isDaoSovereign: true,
        unlockedFrames: ALL_OWNER_FRAMES,
        equippedFrame: existing.equippedFrame === 'none' ? 'dao_supreme' : existing.equippedFrame,
        updatedAt: serverTimestamp(),
      });
      const updatedSnap = await getDoc(profileRef);
      return mapProfileDoc(uid, updatedSnap.data() || {});
    }

    return existing;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

export function subscribeMyProfile(
  uid: string,
  onProfile: (profile: PublicProfile | null) => void
): () => void {
  const path = `profiles/${uid}`;
  return onSnapshot(
    doc(db, 'profiles', uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
        return;
      }
      onProfile(mapProfileDoc(uid, snap.data() || {}));
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export async function fetchPublicProfile(uid: string): Promise<PublicProfile | null> {
  const path = `profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (!snap.exists()) return null;
    return mapProfileDoc(uid, snap.data() || {});
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchLeaderboardProfiles(maxRows = 25): Promise<PublicProfile[]> {
  try {
    const q = query(collection(db, 'profiles'), orderBy('exp', 'desc'), limit(Math.min(50, maxRows)));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => mapProfileDoc(d.id, d.data() || {}));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'profiles');
  }
}

export async function updateMyCosmeticProfile(
  uid: string,
  current: PublicProfile,
  patch: {
    username: string;
    displayName?: string;
    bio: string;
    avatarUrl: string;
    bannerUrl: string;
    equippedFrame: AnimatedFrameId;
    equippedNameplate?: string;
    activityType?: ActivityType;
    activityTitle?: string;
    activitySubtitle?: string;
    activityExtra?: string;
    roles?: string[];
  },
  isVerifiedAdmin = false
): Promise<void> {
  const cleanUsername = patch.username.replace(/\s+/g, ' ').trim().slice(0, 32);
  if (cleanUsername.length < 2) {
    throw new Error('Username minimal 2 karakter.');
  }
  const cleanDisplayName = (patch.displayName ?? current.displayName ?? cleanUsername)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
  const cleanBio = patch.bio.trim().slice(0, 180);
  const cleanAvatar = sanitizeSafeMediaUrl(patch.avatarUrl, 28000);
  const cleanBanner = sanitizeSafeMediaUrl(patch.bannerUrl, 65000);

  if (patch.avatarUrl.trim() && !cleanAvatar) {
    throw new Error('URL foto profil tidak valid atau ukurannya melebihi batas kompresi.');
  }
  if (patch.bannerUrl.trim() && !cleanBanner) {
    throw new Error('URL banner profil tidak valid atau ukurannya melebihi batas kompresi.');
  }

  let targetFrame = isValidFrameId(patch.equippedFrame) ? patch.equippedFrame : 'none';
  if (
    targetFrame !== 'none' &&
    !isFrameUnlockedForProfile(current, targetFrame, Date.now(), isVerifiedAdmin)
  ) {
    if (targetFrame === current.equippedFrame && isVipChibiFrameId(targetFrame)) {
      targetFrame = 'none';
    } else if (isVipChibiFrameId(targetFrame)) {
      throw new Error('Masa aktif Bingkai VIP Chibi ini belum dibuka atau sudah kedaluwarsa.');
    } else {
      throw new Error('Bingkai belum terbuka. Silakan lakukan aktivasi QRIS terlebih dahulu.');
    }
  }

  const cleanActivityType: ActivityType =
    patch.activityType === 'listen' || patch.activityType === 'game'
      ? patch.activityType
      : patch.activityType === 'none'
        ? 'none'
        : current.activityType || 'none';
  const cleanActivityTitle = (patch.activityTitle ?? current.activityTitle ?? '').trim().slice(0, 64);
  const cleanActivitySubtitle = (patch.activitySubtitle ?? current.activitySubtitle ?? '')
    .trim()
    .slice(0, 64);
  const cleanActivityExtra = (patch.activityExtra ?? current.activityExtra ?? '').trim().slice(0, 64);
  const cleanNameplate = String(patch.equippedNameplate ?? current.equippedNameplate ?? 'oc_blurple')
    .trim()
    .slice(0, 64);
  const cleanRoles = (patch.roles ?? current.roles ?? [])
    .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
    .map((r) => r.trim().slice(0, 48))
    .slice(0, 8);

  try {
    await updateDoc(doc(db, 'profiles', uid), {
      username: cleanUsername,
      displayName: cleanDisplayName || cleanUsername,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
      bannerUrl: cleanBanner,
      equippedFrame: targetFrame,
      equippedNameplate: cleanNameplate || 'oc_blurple',
      activityType: cleanActivityType,
      activityTitle: cleanActivityTitle,
      activitySubtitle: cleanActivitySubtitle,
      activityExtra: cleanActivityExtra,
      roles: cleanRoles,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
  }
}

// ==================== QRIS FRAME ORDERS ====================

function mapFrameOrderDoc(id: string, d: Record<string, any>): FrameOrderRecord {
  const defaultFrame: PaidFrameId = PAID_FRAME_IDS[0] || 'vip_chibi_samurai_moon';
  const rawFrameId = String(d.frameId || defaultFrame);
  const frameId: FrameOrderItemId =
    rawFrameId === VIP_BUNDLE_ITEM_ID
      ? VIP_BUNDLE_ITEM_ID
      : isValidFrameId(rawFrameId) && rawFrameId !== 'none' && rawFrameId !== 'dao_supreme'
        ? (rawFrameId as PaidFrameId)
        : defaultFrame;
  const defaultAmount =
    frameId === VIP_BUNDLE_ITEM_ID
      ? VIP_BUNDLE_PRICE_IDR
      : isVipChibiFrameId(frameId)
        ? VIP_FRAME_PRICE_IDR
        : FRAME_PRICE_IDR;

  return {
    id: String(d.id || id),
    buyerUid: String(d.buyerUid || ''),
    buyerName: String(d.buyerName || 'Pembaca JST'),
    frameId,
    frameName: String(d.frameName || 'Bingkai Animasi'),
    amountIdr: typeof d.amountIdr === 'number' ? d.amountIdr : defaultAmount,
    paymentCode: String(d.paymentCode || ''),
    payerAccountName: String(d.payerAccountName || ''),
    txReference: String(d.txReference || ''),
    status: d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
    adminNote: String(d.adminNote || ''),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export async function createQrisFrameOrder(params: {
  profile: PublicProfile;
  frameId: FrameOrderItemId;
  payerAccountName: string;
  txReference: string;
}): Promise<FrameOrderRecord> {
  const isBundle = params.frameId === VIP_BUNDLE_ITEM_ID;
  const frame = isBundle ? undefined : PROFILE_FRAMES_CATALOG.find((f) => f.id === params.frameId);
  if (!isBundle && (!frame || frame.exclusiveOwner)) {
    throw new Error('Pilihan bingkai tidak valid.');
  }
  const cleanPayer = params.payerAccountName.trim().slice(0, 64);
  if (cleanPayer.length < 2) {
    throw new Error('Masukkan nama pengirim / akun e-wallet atau bank Anda.');
  }
  const cleanRef = params.txReference.trim().slice(0, 64);
  const orderId = generateDocId('ord');
  const paymentCode = `JST-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const itemName = isBundle ? 'Paket VIP 1 Bulan (Acak + Badge VIP)' : frame!.name.slice(0, 64);
  const amountIdr = isBundle
    ? VIP_BUNDLE_PRICE_IDR
    : isVipChibiFrameId(params.frameId)
      ? VIP_FRAME_PRICE_IDR
      : FRAME_PRICE_IDR;

  const payload = {
    id: orderId,
    buyerUid: params.profile.uid,
    buyerName: (params.profile.username || 'Pembaca JST').slice(0, 32),
    frameId: params.frameId,
    frameName: itemName,
    amountIdr,
    paymentCode,
    payerAccountName: cleanPayer,
    txReference: cleanRef,
    status: 'pending' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'frame_orders', orderId), payload);
    return {
      ...payload,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `frame_orders/${orderId}`);
  }
}

export function subscribeMyFrameOrders(
  uid: string,
  onOrders: (orders: FrameOrderRecord[]) => void
): () => void {
  const q = query(collection(db, 'frame_orders'), where('buyerUid', '==', uid), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapFrameOrderDoc(d.id, d.data() || {}))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onOrders(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'frame_orders')
  );
}

export function subscribeAllFrameOrdersAdmin(
  onOrders: (orders: FrameOrderRecord[]) => void
): () => void {
  const q = query(collection(db, 'frame_orders'), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapFrameOrderDoc(d.id, d.data() || {}));
      onOrders(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'frame_orders')
  );
}

export async function reviewQrisFrameOrder(params: {
  order: FrameOrderRecord;
  approve: boolean;
  adminNote?: string;
  adminUid?: string;
}): Promise<{ grantedFrameId?: string; grantedBadgeId?: string }> {
  const { order, approve, adminNote } = params;
  const trimmedNote = (adminNote || '').trim();
  const cleanNote = (
    trimmedNote || (approve ? 'Pembayaran QRIS terverifikasi' : 'Bukti belum sesuai')
  ).slice(0, 160);
  const actorUid = (params.adminUid || auth.currentUser?.uid || '').trim();

  try {
    const batch = writeBatch(db);
    let grantedFrameId: string | undefined;
    let grantedBadgeId: string | undefined;

    batch.update(doc(db, 'frame_orders', order.id), {
      status: approve ? 'approved' : 'rejected',
      adminNote: cleanNote,
      updatedAt: serverTimestamp(),
    });

    if (approve) {
      const profileRef = doc(db, 'profiles', order.buyerUid);
      if (order.frameId === VIP_BUNDLE_ITEM_ID) {
        const randomVipId =
          VIP_CHIBI_FRAME_IDS[Math.floor(Math.random() * VIP_CHIBI_FRAME_IDS.length)] ||
          VIP_CHIBI_FRAME_IDS[0];
        const expiresAtMs = Math.floor(Date.now() + VIP_BUNDLE_TRIAL_DAYS * 86_400_000);
        batch.update(profileRef, {
          unlockedFrames: arrayUnion(randomVipId),
          [`frameExpirations.${randomVipId}`]: expiresAtMs,
          updatedAt: serverTimestamp(),
        });
        grantedFrameId = randomVipId;

        if (actorUid) {
          const userBadgesRef = doc(db, 'user_badges', order.buyerUid);
          const badgeSnap = await getDoc(userBadgesRef);
          const existingIds =
            badgeSnap.exists() && Array.isArray(badgeSnap.data()?.badgeIds)
              ? (badgeSnap.data()!.badgeIds as unknown[]).filter(
                  (x): x is string => typeof x === 'string'
                )
              : [];
          const nextBadgeIds = existingIds.includes(SYSTEM_VIP_BADGE.id)
            ? existingIds
            : [...existingIds.slice(0, 23), SYSTEM_VIP_BADGE.id];
          batch.set(userBadgesRef, {
            uid: order.buyerUid,
            badgeIds: nextBadgeIds,
            updatedByUid: actorUid,
            updatedAt: serverTimestamp(),
          });
          grantedBadgeId = SYSTEM_VIP_BADGE.id;
        }
      } else if (isVipChibiFrameId(order.frameId)) {
        const expiresAtMs = Math.floor(Date.now() + VIP_TRIAL_DAYS * 86_400_000);
        batch.update(profileRef, {
          unlockedFrames: arrayUnion(order.frameId),
          [`frameExpirations.${order.frameId}`]: expiresAtMs,
          updatedAt: serverTimestamp(),
        });
        grantedFrameId = order.frameId;
      } else {
        batch.update(profileRef, {
          unlockedFrames: arrayUnion(order.frameId),
          updatedAt: serverTimestamp(),
        });
        grantedFrameId = order.frameId;
      }
    }

    await batch.commit();
    return { grantedFrameId, grantedBadgeId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `frame_orders/${order.id}`);
  }
}

export async function ownerGiftFrameToUser(params: {
  targetUid: string;
  frameId: PaidFrameId;
  trialDays?: number;
  equipNow?: boolean;
}): Promise<{ expiresAtMs?: number }> {
  const cleanUid = params.targetUid.trim();
  if (!DOC_ID_REGEX.test(cleanUid)) {
    throw new Error('UID penerima tidak valid.');
  }
  if (!PAID_FRAME_IDS.includes(params.frameId)) {
    throw new Error('Bingkai hadiah tidak valid.');
  }
  const isVip = isVipChibiFrameId(params.frameId);
  const cleanDays = isVip
    ? Math.max(1, Math.min(365, Math.floor(params.trialDays ?? VIP_TRIAL_DAYS)))
    : undefined;
  const expiresAtMs = cleanDays ? Math.floor(Date.now() + cleanDays * 86_400_000) : undefined;
  const updatePayload: Record<string, any> = {
    unlockedFrames: arrayUnion(params.frameId),
    updatedAt: serverTimestamp(),
  };
  if (expiresAtMs) {
    updatePayload[`frameExpirations.${params.frameId}`] = expiresAtMs;
  }
  if (params.equipNow) {
    updatePayload.equippedFrame = params.frameId;
  }
  try {
    await updateDoc(doc(db, 'profiles', cleanUid), updatePayload);
    return { expiresAtMs };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${cleanUid}`);
  }
}

// ==================== ROLES, BADGES, MUTE & ACCOUNT BAN ====================

export function subscribeTeamAdmins(onList: (admins: TeamAdminRecord[]) => void): () => void {
  const q = query(collection(db, 'team_admins'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data() || {};
          return {
            uid: String(data.uid || d.id),
            username: String(data.username || 'Admin JST'),
            grantedByUid: String(data.grantedByUid || ''),
            grantedAtMs: tsToMs(data.grantedAt),
          };
        })
        .sort((a, b) => b.grantedAtMs - a.grantedAtMs);
      onList(list);
    },
    () => onList([])
  );
}

export function subscribeModerators(onList: (mods: ModeratorRecord[]) => void): () => void {
  const q = query(collection(db, 'moderators'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data() || {};
          return {
            uid: String(data.uid || d.id),
            username: String(data.username || 'Moderator JST'),
            grantedByUid: String(data.grantedByUid || ''),
            grantedAtMs: tsToMs(data.grantedAt),
          };
        })
        .sort((a, b) => b.grantedAtMs - a.grantedAtMs);
      onList(list);
    },
    () => onList([])
  );
}

export async function addModerator(params: {
  targetUid: string;
  targetUsername: string;
  adminUid: string;
}): Promise<void> {
  const cleanTargetUid = params.targetUid.trim();
  if (!DOC_ID_REGEX.test(cleanTargetUid)) {
    throw new Error('Format UID pengguna tidak valid.');
  }
  if (cleanTargetUid === params.adminUid) {
    throw new Error('Akun Administrator sudah memiliki kewenangan yang lebih tinggi.');
  }
  const cleanUsername = params.targetUsername.trim().slice(0, 32) || 'Moderator JST';
  try {
    await setDoc(doc(db, 'moderators', cleanTargetUid), {
      uid: cleanTargetUid,
      username: cleanUsername,
      grantedByUid: params.adminUid,
      grantedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `moderators/${cleanTargetUid}`);
  }
}

export async function removeModerator(targetUid: string): Promise<void> {
  const cleanTargetUid = targetUid.trim();
  if (!DOC_ID_REGEX.test(cleanTargetUid)) {
    throw new Error('Format UID tidak valid.');
  }
  try {
    await deleteDoc(doc(db, 'moderators', cleanTargetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `moderators/${cleanTargetUid}`);
  }
}

export async function banUserAccount(params: {
  targetUid: string;
  targetUsername: string;
  reason: string;
  adminUid: string;
}): Promise<void> {
  const cleanTargetUid = params.targetUid.trim();
  if (!DOC_ID_REGEX.test(cleanTargetUid)) {
    throw new Error('Format UID pengguna tidak valid.');
  }
  if (cleanTargetUid === params.adminUid) {
    throw new Error('Tidak dapat memblokir akun sendiri.');
  }
  const cleanReason = params.reason.trim().slice(0, 160) || 'Diblokir oleh Owner JST Readers';
  const cleanUsername = params.targetUsername.trim().slice(0, 32) || 'Pengguna';
  try {
    await setDoc(doc(db, 'banned_users', cleanTargetUid), {
      uid: cleanTargetUid,
      username: cleanUsername,
      reason: cleanReason,
      bannedByUid: params.adminUid,
      bannedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `banned_users/${cleanTargetUid}`);
  }
}

export async function unbanUserAccount(targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'banned_users', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `banned_users/${targetUid}`);
  }
}

export function subscribeBannedUids(onSet: (uids: Set<string>) => void): () => void {
  const q = query(collection(db, 'banned_users'), limit(150));
  return onSnapshot(
    q,
    (snap) => onSet(new Set(snap.docs.map((d) => d.id))),
    () => onSet(new Set())
  );
}

export function subscribeMyBanStatus(
  uid: string,
  onBanned: (banned: boolean, reason?: string) => void
): () => void {
  return onSnapshot(
    doc(db, 'banned_users', uid),
    (snap) => {
      if (!snap.exists()) {
        onBanned(false);
        return;
      }
      const data = snap.data() || {};
      onBanned(true, String(data.reason || 'Akun Anda telah diblokir oleh Owner JST Readers.'));
    },
    () => onBanned(false)
  );
}

function mapMutedUserDoc(uid: string, d: Record<string, any>): MutedUserRecord {
  return {
    uid: String(d.uid || uid),
    username: String(d.username || 'Pengguna'),
    reason: String(d.reason || 'Dibisukan oleh staf moderasi'),
    mutedByUid: String(d.mutedByUid || ''),
    mutedByName: String(d.mutedByName || 'Staf'),
    durationMinutes:
      typeof d.durationMinutes === 'number' && Number.isFinite(d.durationMinutes)
        ? Math.max(1, Math.floor(d.durationMinutes))
        : 15,
    mutedAtMs: tsToMs(d.mutedAt),
    mutedUntilMs: tsToMs(d.mutedUntil),
  };
}

export function isMuteActive(mute: MutedUserRecord | null | undefined, nowMs = Date.now()): boolean {
  return Boolean(mute && mute.mutedUntilMs > nowMs);
}

export function formatRemainingMute(mutedUntilMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.ceil((mutedUntilMs - nowMs) / 1000));
  if (diffSec <= 0) return 'Selesai';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) return `${days}h ${hours}j ${mins}m`;
  if (hours > 0) return `${hours}j ${mins}m ${secs}d`;
  if (mins > 0) return `${mins}m ${secs}d`;
  return `${secs}d`;
}

export function subscribeMyMuteStatus(
  uid: string,
  onMute: (mute: MutedUserRecord | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'muted_users', uid),
    (snap) => {
      if (!snap.exists()) {
        onMute(null);
        return;
      }
      onMute(mapMutedUserDoc(uid, snap.data() || {}));
    },
    () => onMute(null)
  );
}

export function subscribeAllMutedUsers(onList: (mutes: MutedUserRecord[]) => void): () => void {
  const q = query(collection(db, 'muted_users'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapMutedUserDoc(d.id, d.data() || {}))
        .sort((a, b) => b.mutedAtMs - a.mutedAtMs);
      onList(list);
    },
    () => onList([])
  );
}

export async function muteUserAccount(params: {
  targetUid: string;
  targetUsername: string;
  durationMinutes: number;
  reason: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const cleanTargetUid = params.targetUid.trim();
  if (!DOC_ID_REGEX.test(cleanTargetUid)) {
    throw new Error('Format UID pengguna tidak valid.');
  }
  if (cleanTargetUid === params.actorUid) {
    throw new Error('Tidak dapat melakukan mute pada akun sendiri.');
  }
  const mins = Math.floor(Number(params.durationMinutes));
  if (!Number.isFinite(mins) || mins < 1 || mins > 525600) {
    throw new Error('Durasi mute harus antara 1 menit hingga 365 hari.');
  }
  const cleanUsername = params.targetUsername.trim().slice(0, 32) || 'Pengguna';
  const cleanActorName = params.actorName.trim().slice(0, 32) || 'Owner';
  const cleanReason = params.reason.trim().slice(0, 160) || 'Melanggar tata tertib JST Readers.';
  const mutedUntilTs = Timestamp.fromMillis(Date.now() + mins * 60_000);
  try {
    await setDoc(doc(db, 'muted_users', cleanTargetUid), {
      uid: cleanTargetUid,
      username: cleanUsername,
      reason: cleanReason,
      mutedByUid: params.actorUid,
      mutedByName: cleanActorName,
      durationMinutes: mins,
      mutedAt: serverTimestamp(),
      mutedUntil: mutedUntilTs,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `muted_users/${cleanTargetUid}`);
  }
}

export async function unmuteUserAccount(targetUid: string): Promise<void> {
  const cleanTargetUid = targetUid.trim();
  if (!DOC_ID_REGEX.test(cleanTargetUid)) {
    throw new Error('Format UID tidak valid.');
  }
  try {
    await deleteDoc(doc(db, 'muted_users', cleanTargetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `muted_users/${cleanTargetUid}`);
  }
}

function mapAchievementBadgeDoc(id: string, d: Record<string, any>): AchievementBadgeRecord {
  return {
    id: String(d.id || id),
    name: String(d.name || 'BADGE').slice(0, 28),
    subtitle: String(d.subtitle || '').slice(0, 64),
    style: isValidBadgeStyle(d.style) ? d.style : 'neon',
    icon: isValidBadgeIcon(d.icon) ? d.icon : 'star',
    shape: isValidBadgeShape(d.shape) ? d.shape : 'rounded',
    glowLevel: isValidBadgeGlowLevel(d.glowLevel) ? d.glowLevel : 'medium',
    primaryColor: sanitizeHexColor(d.primaryColor, '#5865f2'),
    secondaryColor: sanitizeHexColor(d.secondaryColor, '#a855f7'),
    bgColor: sanitizeHexColor(d.bgColor, '#0f1016'),
    textColor: sanitizeHexColor(d.textColor, '#ffffff'),
    speed: isValidBadgeSpeed(d.speed) ? d.speed : 'normal',
    createdByUid: String(d.createdByUid || ''),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export function subscribeAchievementBadges(
  onList: (badges: AchievementBadgeRecord[]) => void
): () => void {
  const q = query(collection(db, 'achievement_badges'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapAchievementBadgeDoc(d.id, d.data() || {}))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onList(list);
    },
    () => onList([])
  );
}

export function subscribeAllUserBadges(
  onMap: (map: Record<string, string[]>) => void
): () => void {
  const q = query(collection(db, 'user_badges'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const next: Record<string, string[]> = {};
      for (const d of snap.docs) {
        const data = d.data() || {};
        const ids = Array.isArray(data.badgeIds)
          ? data.badgeIds.filter((x: unknown): x is string => typeof x === 'string').slice(0, 24)
          : [];
        if (ids.length > 0) {
          next[d.id] = ids;
        }
      }
      onMap(next);
    },
    () => onMap({})
  );
}

export async function assignBadgeToUser(params: {
  targetUid: string;
  badgeId: string;
  adminUid: string;
}): Promise<void> {
  const cleanUid = params.targetUid.trim();
  const cleanBadgeId = params.badgeId.trim();
  if (!DOC_ID_REGEX.test(cleanUid) || !DOC_ID_REGEX.test(cleanBadgeId)) {
    throw new Error('ID pengguna atau lencana tidak valid.');
  }
  try {
    const ref = doc(db, 'user_badges', cleanUid);
    const snap = await getDoc(ref);
    const current =
      snap.exists() && Array.isArray(snap.data()?.badgeIds)
        ? (snap.data()!.badgeIds as unknown[]).filter((x): x is string => typeof x === 'string')
        : [];
    if (current.includes(cleanBadgeId)) return;
    if (current.length >= 24) {
      throw new Error('Pengguna sudah mencapai batas maksimal 24 lencana.');
    }
    await setDoc(ref, {
      uid: cleanUid,
      badgeIds: [...current, cleanBadgeId],
      updatedByUid: params.adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err: any) {
    if (err instanceof Error && err.message.includes('maksimal 24 lencana')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `user_badges/${cleanUid}`);
  }
}

export async function revokeBadgeFromUser(params: {
  targetUid: string;
  badgeId: string;
  adminUid: string;
}): Promise<void> {
  const cleanUid = params.targetUid.trim();
  const cleanBadgeId = params.badgeId.trim();
  if (!DOC_ID_REGEX.test(cleanUid) || !DOC_ID_REGEX.test(cleanBadgeId)) {
    throw new Error('ID pengguna atau lencana tidak valid.');
  }
  try {
    const ref = doc(db, 'user_badges', cleanUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const current = Array.isArray(snap.data()?.badgeIds)
      ? (snap.data()!.badgeIds as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
    await setDoc(ref, {
      uid: cleanUid,
      badgeIds: current.filter((id) => id !== cleanBadgeId),
      updatedByUid: params.adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `user_badges/${cleanUid}`);
  }
}

// ==================== CHAPTER READ REWARD (+100 EXP) ====================

export async function computeEpisodeKey(seriesSlug: string, episodeSlug: string): Promise<string> {
  const normalized = `${seriesSlug.trim().toLowerCase()}::${episodeSlug.trim().toLowerCase()}`;
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(normalized));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 40);
  return `ep_${hex}`;
}

export function subscribeWatchedEpisodes(
  uid: string,
  onItems: (items: WatchedEpisodeRecord[]) => void
): () => void {
  if (!DOC_ID_REGEX.test(uid)) {
    onItems([]);
    return () => {};
  }
  const q = query(
    collection(db, 'profiles', uid, 'watched_episodes'),
    orderBy('createdAt', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: WatchedEpisodeRecord[] = snap.docs.map((d) => {
        const data = d.data() || {};
        return {
          episodeKey: String(data.episodeKey || d.id),
          seriesTitle: String(data.seriesTitle || 'Komik JST'),
          episodeLabel: String(data.episodeLabel || 'Chapter'),
          watchedSeconds: typeof data.watchedSeconds === 'number' ? data.watchedSeconds : 0,
          durationSeconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
          expGranted:
            typeof data.expGranted === 'number' ? data.expGranted : EXP_PER_ANIME_EPISODE,
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      onItems(items);
    },
    () => onItems([])
  );
}

export async function claimEpisodeWatchExpReward(params: {
  uid: string;
  seriesSlug: string;
  episodeSlug: string;
  seriesTitle: string;
  episodeLabel: string;
  watchedSeconds: number;
  durationSeconds: number;
}): Promise<{
  granted: boolean;
  expAdded: number;
  expGranted: number;
  alreadyClaimed?: boolean;
  cooldownRemainingSec?: number;
  reason?: string;
}> {
  const watchedSec = Math.floor(params.watchedSeconds);
  const durationSec = Math.max(watchedSec, Math.floor(params.durationSeconds));
  if (watchedSec < 120) {
    return {
      granted: false,
      expAdded: 0,
      expGranted: 0,
      reason: 'Waktu baca minimal 2 menit untuk klaim +100 EXP.',
    };
  }
  const episodeKey = await computeEpisodeKey(params.seriesSlug, params.episodeSlug);
  const watchRef = doc(db, 'profiles', params.uid, 'watched_episodes', episodeKey);
  const profileRef = doc(db, 'profiles', params.uid);
  const cleanTitle = (params.seriesTitle || 'Komik JST').trim().slice(0, 120) || 'Komik JST';
  const cleanEpLabel = (params.episodeLabel || 'Chapter').trim().slice(0, 64) || 'Chapter';

  try {
    return await runTransaction(db, async (tx) => {
      const existingWatch = await tx.get(watchRef);
      if (existingWatch.exists()) {
        return {
          granted: false,
          expAdded: 0,
          expGranted: 0,
          alreadyClaimed: true,
          reason: 'Chapter ini sudah pernah diklaim.',
        };
      }
      const profileSnap = await tx.get(profileRef);
      if (!profileSnap.exists()) {
        return { granted: false, expAdded: 0, expGranted: 0, reason: 'Profil belum siap.' };
      }
      const pData = profileSnap.data() || {};
      const lastRewardMs = pData.lastWatchRewardAt ? tsToMs(pData.lastWatchRewardAt) : 0;
      if (lastRewardMs > 0 && Date.now() - lastRewardMs < 120_000) {
        const remainingSec = Math.max(1, Math.ceil((120_000 - (Date.now() - lastRewardMs)) / 1000));
        return {
          granted: false,
          expAdded: 0,
          expGranted: 0,
          cooldownRemainingSec: remainingSec,
          reason: 'Jeda klaim +100 EXP 2 menit sedang berjalan.',
        };
      }
      const currentExp = typeof pData.exp === 'number' && Number.isFinite(pData.exp) ? pData.exp : 0;
      tx.set(watchRef, {
        episodeKey,
        seriesTitle: cleanTitle,
        episodeLabel: cleanEpLabel,
        watchedSeconds: Math.min(86400, watchedSec),
        durationSeconds: Math.min(86400, Math.max(120, durationSec)),
        expGranted: EXP_PER_ANIME_EPISODE,
        createdAt: serverTimestamp(),
      });
      tx.update(profileRef, {
        exp: currentExp + EXP_PER_ANIME_EPISODE,
        lastWatchRewardAt: serverTimestamp(),
        lastWatchedEpisodeKey: episodeKey,
        updatedAt: serverTimestamp(),
      });
      return { granted: true, expAdded: EXP_PER_ANIME_EPISODE, expGranted: EXP_PER_ANIME_EPISODE };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `profiles/${params.uid}/watched_episodes/${episodeKey}`);
  }
}

// ==================== 24H EPHEMERAL CHAPTER COMMENTS ====================

export async function computeMediaThreadKey(seriesSlug: string, episodeSlug: string): Promise<string> {
  const normalized = `${(seriesSlug || episodeSlug).trim().toLowerCase()}::${episodeSlug
    .trim()
    .toLowerCase()}`;
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(normalized));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 40);
  return `mt_${hex}`;
}

export function subscribeMediaComments(
  mediaKey: string,
  onComments: (comments: MediaCommentRecord[]) => void,
  onError?: (friendlyError: string) => void
): () => void {
  if (!mediaKey || !DOC_ID_REGEX.test(mediaKey)) {
    onComments([]);
    return () => {};
  }
  if (!auth.currentUser) {
    onComments([]);
    onError?.('Masuk terlebih dahulu untuk melihat & mengirim komentar chapter.');
    return () => {};
  }

  const q = query(
    collection(db, 'media_threads', mediaKey, 'comments'),
    orderBy('createdAt', 'desc'),
    limit(60)
  );

  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const active: MediaCommentRecord[] = [];
      const expiredRefs: ReturnType<typeof doc>[] = [];

      for (const docSnap of snap.docs) {
        const d = docSnap.data() || {};
        const createdAtMs = tsToMs(d.createdAt) || nowMs;
        const expiresAtMs = tsToMs(d.expiresAt) || createdAtMs + MEDIA_COMMENT_TTL_MS;
        if (expiresAtMs <= nowMs) {
          if (expiredRefs.length < 20) {
            expiredRefs.push(docSnap.ref);
          }
          continue;
        }
        const kindRaw = String(d.mediaKind || 'Manga');
        const mediaKind: CommunityMediaKind =
          kindRaw === 'Manga' ||
          kindRaw === 'Manhua' ||
          kindRaw === 'Manhwa' ||
          kindRaw === 'Donghua' ||
          kindRaw === 'Anime' ||
          kindRaw === 'Movie' ||
          kindRaw === 'Drakor' ||
          kindRaw === 'Special'
            ? kindRaw
            : 'Manga';

        active.push({
          id: String(d.id || docSnap.id),
          mediaKey: String(d.mediaKey || mediaKey),
          seriesSlug: String(d.seriesSlug || ''),
          episodeSlug: String(d.episodeSlug || ''),
          mediaTitle: String(d.mediaTitle || ''),
          mediaKind,
          uid: String(d.uid || ''),
          username: String(d.username || 'Pembaca JST'),
          avatarUrl: String(d.avatarUrl || ''),
          equippedFrame: isValidFrameId(d.equippedFrame) ? d.equippedFrame : 'none',
          level: typeof d.level === 'number' ? d.level : 1,
          realmName: String(d.realmName || 'Alam Pembangunan Fondasi'),
          isDaoSovereign: Boolean(d.isDaoSovereign),
          text: String(d.text || ''),
          createdAtMs,
          expiresAtMs,
        });
      }

      onComments(active);

      if (expiredRefs.length > 0) {
        void Promise.allSettled(expiredRefs.map((r) => deleteDoc(r)));
      }
    },
    (err) => {
      onError?.(formatFriendlyError(err, 'Gagal memuat komentar chapter.'));
    }
  );
}

export async function postMediaComment(params: {
  mediaKey: string;
  seriesSlug: string;
  episodeSlug: string;
  mediaTitle: string;
  mediaKind: CommunityMediaKind;
  profile: PublicProfile;
  isVerifiedAdmin: boolean;
  text: string;
}): Promise<void> {
  if (!DOC_ID_REGEX.test(params.mediaKey)) {
    throw new Error('Identitas chapter komentar tidak valid.');
  }
  if (!DOC_ID_REGEX.test(params.profile.uid)) {
    throw new Error('UID akun tidak valid.');
  }
  const cleanText = params.text.replace(/\r\n/g, '\n').trim().slice(0, 600);
  if (!cleanText) {
    throw new Error('Tulis komentar terlebih dahulu sebelum mengirim.');
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== params.profile.uid || !currentUser.emailVerified) {
    throw new Error('Akun Anda belum terverifikasi untuk mengirim komentar.');
  }

  await currentUser.getIdToken().catch(() => null);
  const isDao = Boolean(
    isVerifiedOwnerDaoUser(currentUser) &&
      params.isVerifiedAdmin &&
      params.profile.isDaoSovereign
  );
  const progress = calculateCultivationProgress(params.profile.exp, isDao);
  const effectiveLevel = isDao ? 99999 : Math.max(1, Math.min(100, progress.level));
  const cleanUsername =
    (params.profile.displayName || params.profile.username || 'Pembaca JST')
      .trim()
      .slice(0, 32) || 'Pembaca JST';
  const cleanAvatar = sanitizeSafeMediaUrl(params.profile.avatarUrl, 28000);
  const cleanFrame: AnimatedFrameId =
    params.profile.equippedFrame === 'dao_supreme' && !isDao
      ? 'none'
      : isValidFrameId(params.profile.equippedFrame)
        ? params.profile.equippedFrame
        : 'none';

  const commentId = generateDocId('mc');
  const expiresAt = Timestamp.fromMillis(Date.now() + MEDIA_COMMENT_TTL_MS);

  try {
    await setDoc(doc(db, 'media_threads', params.mediaKey, 'comments', commentId), {
      id: commentId,
      mediaKey: params.mediaKey,
      seriesSlug: params.seriesSlug.slice(0, 140),
      episodeSlug: params.episodeSlug.slice(0, 140),
      mediaTitle: params.mediaTitle.slice(0, 140) || 'Chapter Komik',
      mediaKind: params.mediaKind,
      uid: params.profile.uid,
      username: cleanUsername,
      avatarUrl: cleanAvatar,
      equippedFrame: cleanFrame,
      level: effectiveLevel,
      realmName: progress.realmName.slice(0, 48),
      isDaoSovereign: isDao,
      text: cleanText,
      createdAt: serverTimestamp(),
      expiresAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `media_threads/${params.mediaKey}/comments/${commentId}`);
  }
}

export async function deleteMediaComment(mediaKey: string, commentId: string): Promise<void> {
  if (!DOC_ID_REGEX.test(mediaKey) || !DOC_ID_REGEX.test(commentId)) return;
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sesi akun belum aktif untuk menghapus komentar.');
  }
  const ref = doc(db, 'media_threads', mediaKey, 'comments', commentId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `media_threads/${mediaKey}/comments/${commentId}`);
  }
}
