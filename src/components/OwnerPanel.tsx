import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  Ban,
  CheckCircle2,
  Crown,
  Gift,
  QrCode,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { isOwnerUser, OWNER_EMAIL } from '../lib/firebase';
import {
  addEmailBan,
  addIpBan,
  fetchOwnerBans,
  fetchVisitorLogs,
  removeEmailBan,
  removeIpBan,
} from '../lib/storage';
import {
  addModerator,
  assignBadgeToUser,
  banUserAccount,
  fetchLeaderboardProfiles,
  formatFriendlyError,
  formatRemainingMute,
  isMuteActive,
  muteUserAccount,
  ownerGiftFrameToUser,
  removeModerator,
  reviewQrisFrameOrder,
  revokeBadgeFromUser,
  subscribeAllFrameOrdersAdmin,
  unbanUserAccount,
  unmuteUserAccount,
  type FrameOrderRecord,
  type MutedUserRecord,
  type PublicProfile,
} from '../services/communityService';
import {
  PROFILE_FRAMES_CATALOG,
  type PaidFrameId,
  VIP_TRIAL_DAYS,
  calculateCultivationProgress,
  getFrameCatalogItem,
} from '../shared/cultivationSystem';
import { SYSTEM_VIP_BADGE, type AchievementBadgeRecord } from '../shared/achievementBadges';
import LuxuryAvatarFrame from './community/LuxuryAvatarFrame';
import type { BanEntry, VisitorLogEntry } from '../types';

interface OwnerPanelProps {
  user: User;
  moderatorUids: Set<string>;
  bannedUids: Set<string>;
  allBadges: AchievementBadgeRecord[];
  userBadgesMap: Record<string, string[]>;
  mutedUsersMap: Record<string, MutedUserRecord>;
}

const ADMIN_API_BASE = Capacitor.isNativePlatform() ? 'https://jst-readers.vercel.app' : '';

export const OwnerPanel: React.FC<OwnerPanelProps> = (props) => {
  if (!isOwnerUser(props.user)) {
    return null;
  }
  return <OwnerPanelInner {...props} />;
};

export default OwnerPanel;

const OwnerPanelInner: React.FC<OwnerPanelProps> = ({
  user,
  moderatorUids,
  bannedUids,
  allBadges,
  userBadgesMap,
  mutedUsersMap,
}) => {

  const [subTab, setSubTab] = useState<'qris' | 'users' | 'visitors' | 'bans'>('qris');
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tab 1: QRIS Orders
  const [orders, setOrders] = useState<FrameOrderRecord[]>([]);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [reviewingOrderId, setReviewingOrderId] = useState<string | null>(null);

  // Tab 2: Users, Frames & Staff
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserUid, setSelectedUserUid] = useState<string | null>(null);
  const [giftFrameId, setGiftFrameId] = useState<PaidFrameId>(
    (PROFILE_FRAMES_CATALOG.find((f) => !f.exclusiveOwner && f.id !== 'none')?.id as PaidFrameId) ||
      'vip_chibi_samurai_moon'
  );
  const [giftEquipNow, setGiftEquipNow] = useState(true);
  const [giftBusy, setGiftBusy] = useState(false);

  // Tab 3 & 4: Visitors & Bans
  const [visitors, setVisitors] = useState<VisitorLogEntry[]>([]);
  const [emailBans, setEmailBans] = useState<BanEntry[]>([]);
  const [ipBans, setIpBans] = useState<BanEntry[]>([]);
  const [banType, setBanType] = useState<'email' | 'ip'>('email');
  const [banTarget, setBanTarget] = useState('');
  const [banReason, setBanReason] = useState('');

  useEffect(() => {
    const unsub = subscribeAllFrameOrdersAdmin((next) => {
      setOrders(next);
    });
    return unsub;
  }, []);

  const loadOwnerData = useCallback(async () => {
    if (!isOwnerUser(user)) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await user.getIdToken();
      const [overviewRes, logs, bans, fetchedProfiles] = await Promise.all([
        fetch(`${ADMIN_API_BASE}/api/admin/overview`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetchVisitorLogs(user),
        fetchOwnerBans(user),
        fetchLeaderboardProfiles(80),
      ]);

      if (!overviewRes.ok) {
        throw new Error('Verifikasi server Owner gagal.');
      }

      setVisitors(logs);
      setEmailBans(bans.emails);
      setIpBans(bans.ips);
      setProfiles(fetchedProfiles);

      await fetch(`${ADMIN_API_BASE}/api/admin/bans/sync`, {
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
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memuat data panel Owner.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadOwnerData();
  }, [loadOwnerData]);

  const handleReviewOrder = async (order: FrameOrderRecord, approve: boolean) => {
    setReviewingOrderId(order.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await reviewQrisFrameOrder({
        order,
        approve,
        adminNote: adminNotes[order.id] || '',
        adminUid: user.uid,
      });
      if (approve) {
        const frameName = getFrameCatalogItem(result.grantedFrameId || order.frameId)?.name || order.frameName;
        setStatusMsg(
          `Pesanan QRIS milik ${order.buyerName} disetujui! Bingkai "${frameName}" aktif untuk pengguna.`
        );
      } else {
        setStatusMsg(`Pesanan QRIS milik ${order.buyerName} ditolak.`);
      }
      await loadOwnerData();
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memproses verifikasi pesanan QRIS.'));
    } finally {
      setReviewingOrderId(null);
    }
  };

  const handleGiftFrame = async () => {
    if (!selectedUserUid) return;
    setGiftBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await ownerGiftFrameToUser({
        targetUid: selectedUserUid,
        frameId: giftFrameId,
        trialDays: VIP_TRIAL_DAYS,
        equipNow: giftEquipNow,
      });
      const frameName = getFrameCatalogItem(giftFrameId)?.name || giftFrameId;
      setStatusMsg(`Bingkai "${frameName}" berhasil dikirim ke pengguna.`);
      await loadOwnerData();
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal mengirim bingkai hadiah.'));
    } finally {
      setGiftBusy(false);
    }
  };

  const handleToggleVipBadge = async (target: PublicProfile) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const currentBadges = userBadgesMap[target.uid] || [];
    const hasVip = currentBadges.includes(SYSTEM_VIP_BADGE.id);
    try {
      if (hasVip) {
        await revokeBadgeFromUser({ targetUid: target.uid, badgeId: SYSTEM_VIP_BADGE.id, adminUid: user.uid });
        setStatusMsg(`Lencana VIP dicabut dari ${target.username}.`);
      } else {
        await assignBadgeToUser({ targetUid: target.uid, badgeId: SYSTEM_VIP_BADGE.id, adminUid: user.uid });
        setStatusMsg(`Lencana VIP diberikan ke ${target.username}.`);
      }
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memperbarui lencana VIP.'));
    }
  };

  const handleToggleBadge = async (target: PublicProfile, badgeId: string, hasBadge: boolean) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (hasBadge) {
        await revokeBadgeFromUser({ targetUid: target.uid, badgeId, adminUid: user.uid });
        setStatusMsg(`Lencana dicabut dari ${target.username}.`);
      } else {
        await assignBadgeToUser({ targetUid: target.uid, badgeId, adminUid: user.uid });
        setStatusMsg(`Lencana disematkan ke ${target.username}.`);
      }
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal mengubah lencana pengguna.'));
    }
  };

  const handleToggleModerator = async (target: PublicProfile) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const isMod = moderatorUids.has(target.uid);
    try {
      if (isMod) {
        await removeModerator(target.uid);
        setStatusMsg(`${target.username} dihapus dari daftar Moderator.`);
      } else {
        await addModerator({ targetUid: target.uid, targetUsername: target.username, adminUid: user.uid });
        setStatusMsg(`${target.username} diangkat menjadi Moderator.`);
      }
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memperbarui status Moderator.'));
    }
  };

  const handleMuteToggle = async (target: PublicProfile, minutes?: number) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (!minutes) {
        await unmuteUserAccount(target.uid);
        setStatusMsg(`Mute dicabut dari ${target.username}.`);
      } else {
        await muteUserAccount({
          targetUid: target.uid,
          targetUsername: target.username,
          durationMinutes: minutes,
          reason: 'Pembatasan komentar oleh Owner',
          actorUid: user.uid,
          actorName: 'Owner JST',
        });
        setStatusMsg(`${target.username} di-mute selama ${minutes} menit.`);
      }
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memproses mute pengguna.'));
    }
  };

  const handleBanUidToggle = async (target: PublicProfile) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const isBanned = bannedUids.has(target.uid);
    try {
      if (isBanned) {
        await unbanUserAccount(target.uid);
        setStatusMsg(`Blokir akun UID ${target.username} dicabut.`);
      } else {
        await banUserAccount({
          targetUid: target.uid,
          targetUsername: target.username,
          reason: 'Diblokir oleh Owner JST Readers',
          adminUid: user.uid,
        });
        setStatusMsg(`Akun UID ${target.username} diblokir.`);
      }
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memperbarui status blokir akun.'));
    }
  };

  const handleBan = async (kind: 'email' | 'ip', targetVal: string, reasonVal: string) => {
    const clean = targetVal.trim();
    if (!clean) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${ADMIN_API_BASE}/api/admin/bans`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ kind, target: clean }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Gagal memblokir target.');

      if (kind === 'email') {
        await addEmailBan(user, clean, reasonVal || 'Diblokir oleh Owner');
      } else {
        await addIpBan(user, clean, reasonVal || 'IP diblokir oleh Owner');
      }
      setBanTarget('');
      setBanReason('');
      setStatusMsg(`${kind === 'email' ? 'Email' : 'IP'} "${clean}" berhasil diblokir.`);
      await loadOwnerData();
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Gagal memproses blokir.'));
    }
  };

  const handleUnban = async (kind: 'email' | 'ip', targetVal: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const token = await user.getIdToken();
      await fetch(`${ADMIN_API_BASE}/api/admin/bans`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ kind, target: targetVal }),
      });

      if (kind === 'email') {
        await removeEmailBan(user, targetVal);
      } else {
        await removeIpBan(user, targetVal);
      }
      setStatusMsg(`Blokir ${kind === 'email' ? 'Email' : 'IP'} "${targetVal}" dicabut.`);
      await loadOwnerData();
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Gagal mencabut blokir.'));
    }
  };

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const filteredProfiles = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => {
      const prog = calculateCultivationProgress(p.exp, p.isDaoSovereign);
      return (
        p.username.toLowerCase().includes(q) ||
        p.uid.toLowerCase().includes(q) ||
        prog.realmName.toLowerCase().includes(q)
      );
    });
  }, [profiles, userSearch]);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.uid === selectedUserUid) || null,
    [profiles, selectedUserUid]
  );

  const giftableFrames = useMemo(
    () => PROFILE_FRAMES_CATALOG.filter((f): f is typeof f & { id: PaidFrameId } => !f.exclusiveOwner && f.id !== 'none'),
    []
  );

  const bannedEmailSet = new Set(emailBans.map((b) => b.target.toLowerCase()));
  const bannedIpSet = new Set(ipBans.map((b) => b.target));

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-rose-400 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Ruang Kendali Eksklusif Owner</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            Panel Owner JST Readers
          </h1>
          <p className="text-xs text-zinc-400">
            Sesi Owner terverifikasi. Kelola pembayaran QRIS, bingkai pengguna, staf, dan keamanan akses.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOwnerData()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 bg-[#181922] hover:bg-[#222431] text-xs font-semibold text-zinc-200 transition-colors self-start cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          {
            id: 'qris',
            label: pendingOrdersCount > 0 ? `Verifikasi QRIS (${pendingOrdersCount} Menunggu)` : `Verifikasi QRIS (${orders.length})`,
            icon: QrCode,
          },
          { id: 'users', label: `Pengguna & Bingkai (${profiles.length})`, icon: Users },
          { id: 'visitors', label: `Catatan Pengunjung (${visitors.length})`, icon: Shield },
          { id: 'bans', label: `Blokir Email/IP (${emailBans.length + ipBans.length})`, icon: Ban },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-rose-600 text-white'
                  : 'bg-[#161821] border border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: QRIS VERIFICATION */}
      {subTab === 'qris' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#161821] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-amber-400" />
                  <span>Antrean & Riwayat Pembayaran QRIS</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Konfirmasi bukti transfer QRIS untuk membuka bingkai animasi, VIP Chibi, atau Paket VIP Bundle secara instan.
                </p>
              </div>
            </div>

            {orders.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">
                Belum ada pesanan pembayaran QRIS masuk.
              </p>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => {
                  const isPending = order.status === 'pending';
                  const busy = reviewingOrderId === order.id;
                  return (
                    <div
                      key={order.id}
                      className="rounded-xl border border-white/[0.08] bg-[#111218] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">{order.buyerName}</span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              order.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : order.status === 'rejected'
                                ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {order.status === 'approved'
                              ? 'Disetujui'
                              : order.status === 'rejected'
                              ? 'Ditolak'
                              : 'Menunggu Verifikasi'}
                          </span>
                          <span className="text-xs font-mono text-amber-300 font-semibold">
                            Rp {order.amountIdr.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300">
                          Item: <span className="font-semibold text-white">{order.frameName}</span>
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Pengirim: <span className="text-zinc-200">{order.payerAccountName || '-'}</span> · Ref/Catatan:{' '}
                          <span className="font-mono text-zinc-200">{order.txReference || order.paymentCode}</span>
                        </p>
                        {order.adminNote && !isPending && (
                          <p className="text-[11px] text-zinc-400">Catatan Owner: {order.adminNote}</p>
                        )}
                      </div>

                      {isPending && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={adminNotes[order.id] || ''}
                            onChange={(e) =>
                              setAdminNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            placeholder="Catatan verifikasi (opsional)"
                            className="h-9 px-3 rounded-lg border border-white/10 bg-[#1a1c26] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewOrder(order, true)}
                            className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Setujui</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewOrder(order, false)}
                            className="h-9 px-3.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 disabled:opacity-50 text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: USERS, FRAMES, BADGES & MODERATORS */}
      {subTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#161821] p-4 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Cari username, UID, atau alam kultivasi..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-white/10 bg-[#111218] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto oc-scrollbar pr-1">
              {filteredProfiles.map((p) => {
                const selected = p.uid === selectedUserUid;
                const isMod = moderatorUids.has(p.uid);
                const isBanned = bannedUids.has(p.uid);
                const muted = isMuteActive(mutedUsersMap[p.uid]);
                const badges = userBadgesMap[p.uid] || [];
                const prog = calculateCultivationProgress(p.exp, p.isDaoSovereign);
                return (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => setSelectedUserUid(p.uid)}
                    className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                      selected
                        ? 'border-rose-500/60 bg-rose-500/10'
                        : 'border-white/[0.06] bg-[#111218] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <LuxuryAvatarFrame
                        avatarUrl={p.avatarUrl}
                        username={p.username}
                        frameId={p.equippedFrame}
                        size="sm"
                        isDaoSovereign={p.isDaoSovereign}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-white truncate">
                            {p.username}
                          </span>
                          {p.isDaoSovereign && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                              OWNER
                            </span>
                          )}
                          {isMod && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-semibold">
                              MOD
                            </span>
                          )}
                          {badges.includes(SYSTEM_VIP_BADGE.id) && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-semibold">
                              VIP
                            </span>
                          )}
                          {muted && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                              Muted
                            </span>
                          )}
                          {isBanned && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                              Banned
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate">
                          Lv.{prog.level} · {prog.realmName} · {p.exp.toLocaleString('id-ID')} EXP
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                      {p.unlockedFrames.length} bingkai
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#161821] p-5 space-y-5">
            {!selectedProfile ? (
              <div className="text-center py-14 space-y-2">
                <Users className="w-8 h-8 text-zinc-600 mx-auto" />
                <p className="text-xs text-zinc-400">
                  Pilih pengguna di daftar sebelah kiri untuk menghadiahkan bingkai, memberi lencana VIP, mengatur moderator, atau mute/ban.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
                  <LuxuryAvatarFrame
                    avatarUrl={selectedProfile.avatarUrl}
                    username={selectedProfile.username}
                    frameId={selectedProfile.equippedFrame}
                    size="md"
                    isDaoSovereign={selectedProfile.isDaoSovereign}
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">
                      {selectedProfile.username}
                    </h3>
                    <p className="text-[11px] font-mono text-zinc-400 truncate">
                      UID: {selectedProfile.uid}
                    </p>
                    <p className="text-[11px] text-emerald-400">
                      Lv.{calculateCultivationProgress(selectedProfile.exp, selectedProfile.isDaoSovereign).level} ·{' '}
                      {calculateCultivationProgress(selectedProfile.exp, selectedProfile.isDaoSovereign).realmName}
                    </p>
                  </div>
                </div>

                {/* Gift Frame */}
                <div className="space-y-2.5">
                  <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-amber-400" />
                    <span>Hadiahkan Bingkai / VIP Chibi</span>
                  </label>
                  <select
                    value={giftFrameId}
                    onChange={(e) => setGiftFrameId(e.target.value as PaidFrameId)}
                    className="w-full h-10 px-3 rounded-xl border border-white/10 bg-[#111218] text-xs text-white"
                  >
                    {giftableFrames.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.categoryLabel})
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={giftEquipNow}
                      onChange={(e) => setGiftEquipNow(e.target.checked)}
                      className="accent-rose-500"
                    />
                    <span>Langsung pasang bingkai di avatar penerima</span>
                  </label>
                  <button
                    type="button"
                    disabled={giftBusy}
                    onClick={() => void handleGiftFrame()}
                    className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-xs font-bold cursor-pointer"
                  >
                    {giftBusy ? 'Mengirim...' : 'Kirim Hadiah Bingkai'}
                  </button>
                </div>

                {/* Badges */}
                <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-purple-400" />
                    <span>Lencana Prestasi</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleVipBadge(selectedProfile)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        (userBadgesMap[selectedProfile.uid] || []).includes(SYSTEM_VIP_BADGE.id)
                          ? 'bg-purple-500/20 border-purple-500/40 text-purple-200'
                          : 'bg-[#111218] border-white/10 text-zinc-300 hover:border-purple-400/50'
                      }`}
                    >
                      <Crown className="w-3 h-3 inline mr-1" />
                      {(userBadgesMap[selectedProfile.uid] || []).includes(SYSTEM_VIP_BADGE.id)
                        ? 'Cabut VIP Badge'
                        : 'Beri VIP Badge'}
                    </button>

                    {allBadges.map((badge) => {
                      const hasBadge = (userBadgesMap[selectedProfile.uid] || []).includes(badge.id);
                      return (
                        <button
                          key={badge.id}
                          type="button"
                          onClick={() => void handleToggleBadge(selectedProfile, badge.id, hasBadge)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            hasBadge
                              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                              : 'bg-[#111218] border-white/10 text-zinc-300'
                          }`}
                        >
                          {hasBadge ? `✓ ${badge.name}` : `+ ${badge.name}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Staff & Moderation */}
                {!selectedProfile.isDaoSovereign && (
                  <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
                    <div className="text-xs font-semibold text-white">Moderasi & Peran Staf</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleModerator(selectedProfile)}
                        className="h-9 px-3 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {moderatorUids.has(selectedProfile.uid) ? (
                          <>
                            <ShieldOff className="w-3.5 h-3.5" />
                            <span>Copot Moderator</span>
                          </>
                        ) : (
                          <>
                            <Shield className="w-3.5 h-3.5" />
                            <span>Angkat Moderator</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleBanUidToggle(selectedProfile)}
                        className="h-9 px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{bannedUids.has(selectedProfile.uid) ? 'Cabut Ban UID' : 'Ban Akun UID'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {isMuteActive(mutedUsersMap[selectedProfile.uid]) ? (
                        <button
                          type="button"
                          onClick={() => void handleMuteToggle(selectedProfile)}
                          className="h-8 px-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>
                            Unmute ({formatRemainingMute(mutedUsersMap[selectedProfile.uid]!.mutedUntilMs)})
                          </span>
                        </button>
                      ) : (
                        [
                          { label: 'Mute 15m', m: 15 },
                          { label: 'Mute 1j', m: 60 },
                          { label: 'Mute 24j', m: 1440 },
                        ].map((preset) => (
                          <button
                            key={preset.m}
                            type="button"
                            onClick={() => void handleMuteToggle(selectedProfile, preset.m)}
                            className="h-8 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <VolumeX className="w-3 h-3" />
                            <span>{preset.label}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: VISITOR AUDIT LOGS */}
      {subTab === 'visitors' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#161821] overflow-hidden">
          <div className="p-4 border-b border-white/[0.08] flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">
              Catatan Pengunjung Aplikasi (Email, Waktu, IP)
            </h2>
          </div>

          {visitors.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              Belum ada catatan pengunjung terekam.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111218] text-zinc-400 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Alamat IP</th>
                    <th className="px-4 py-3">Waktu Kunjungan</th>
                    <th className="px-4 py-3 text-right">Aksi Blokir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {visitors.map((v) => {
                    const isSelf = v.email.toLowerCase() === OWNER_EMAIL;
                    const emailBanned = bannedEmailSet.has(v.email.toLowerCase());
                    const ipBanned = bannedIpSet.has(v.ip);
                    return (
                      <tr key={v.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-medium text-zinc-100">
                          {v.email}
                          {isSelf && (
                            <span className="ml-2 text-[10px] font-mono text-rose-400">(Owner)</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-300">{v.ip}</td>
                        <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">
                          {new Date(v.visitedAtMs).toLocaleString('id-ID')}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                disabled={emailBanned}
                                onClick={() =>
                                  void handleBan('email', v.email, 'Diblokir dari catatan pengunjung')
                                }
                                className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 font-medium transition-colors cursor-pointer"
                              >
                                {emailBanned ? 'Email Diblokir' : 'Ban Email'}
                              </button>
                              <button
                                type="button"
                                disabled={ipBanned || v.ip === 'unknown'}
                                onClick={() =>
                                  void handleBan('ip', v.ip, 'IP diblokir dari catatan pengunjung')
                                }
                                className="px-2.5 py-1 rounded-lg border border-amber-500/40 text-amber-400 hover:bg-amber-500/10 disabled:opacity-40 font-medium transition-colors cursor-pointer"
                              >
                                {ipBanned ? 'IP Diblokir' : 'Ban IP'}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BAN MANAGEMENT (EMAIL/GMAIL & IP) */}
      {subTab === 'bans' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleBan(banType, banTarget, banReason);
            }}
            className="rounded-2xl border border-white/[0.08] bg-[#161821] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-white">
              Tambah Blokir Baru (Email / IP)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={banType}
                onChange={(e) => setBanType(e.target.value as 'email' | 'ip')}
                className="h-10 px-3 rounded-xl border border-white/10 bg-[#111218] text-xs font-medium text-white"
              >
                <option value="email">Blokir Email / Gmail</option>
                <option value="ip">Blokir Alamat IP</option>
              </select>

              <input
                type="text"
                required
                value={banTarget}
                onChange={(e) => setBanTarget(e.target.value)}
                placeholder={banType === 'email' ? 'contoh@gmail.com' : '192.168.1.1'}
                className="h-10 px-3 rounded-xl border border-white/10 bg-[#111218] text-xs text-white focus:outline-none focus:border-rose-500"
              />

              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Alasan blokir (opsional)"
                className="h-10 px-3 rounded-xl border border-white/10 bg-[#111218] text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Terapkan Blokir
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-white/[0.08] bg-[#161821] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">
                Email / Gmail Diblokir ({emailBans.length})
              </h3>
              {emailBans.length === 0 ? (
                <p className="text-xs text-zinc-500">Belum ada email diblokir.</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {emailBans.map((b) => (
                    <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-100 truncate">{b.target}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{b.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleUnban('email', b.target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-emerald-400 hover:bg-emerald-500/10 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cabut</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#161821] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">
                Alamat IP Diblokir ({ipBans.length})
              </h3>
              {ipBans.length === 0 ? (
                <p className="text-xs text-zinc-500">Belum ada IP diblokir.</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {ipBans.map((b) => (
                    <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono font-medium text-zinc-100 truncate">{b.target}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{b.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleUnban('ip', b.target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-emerald-400 hover:bg-emerald-500/10 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cabut</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
