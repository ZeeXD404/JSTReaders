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
} from 'firebase/firestore';
import type { BanEntry, VisitorLogEntry } from '../types';
import { OperationType, db, handleFirestoreError, isOwnerUser, safeDocId } from './firebase';

function isVerifiedUser(user: User | null): user is User {
  return Boolean(user && user.uid && user.emailVerified);
}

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
