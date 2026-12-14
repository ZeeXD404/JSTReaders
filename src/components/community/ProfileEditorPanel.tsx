import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Ban,
  Camera,
  Check,
  Crown,
  Gift,
  Image as ImageIcon,
  Palette,
  Plus,
  QrCode,
  Save,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trophy,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import {
  AnimatedFrameId,
  CULTIVATION_REALMS_OVERVIEW,
  DC_FRAME_CATEGORIES,
  DcCategoryKey,
  PAID_FRAME_IDS,
  PROFILE_FRAMES_CATALOG,
  PaidFrameId,
  VIP_TRIAL_DAYS,
  calculateCultivationProgress,
  getFrameCatalogItem,
  isVipChibiFrameId
} from '../../shared/cultivationSystem';
import {
  AchievementBadgeRecord,
  OWNCORD_PROFILE_THEMES,
  SYSTEM_MODERATOR_BADGE,
  SYSTEM_OWNER_BADGE,
  SYSTEM_TEAM_ADMIN_BADGE,
  SYSTEM_VIP_BADGE
} from '../../shared/achievementBadges';
import {
  ActivityType,
  MutedUserRecord,
  PublicProfile,
  addModerator,
  assignBadgeToUser,
  banUserAccount,
  compressImageFileToDataUrl,
  fetchLeaderboardProfiles,
  formatFriendlyError,
  formatRemainingMute,
  getFrameRemainingDays,
  isFrameUnlockedForProfile,
  isMuteActive,
  muteUserAccount,
  ownerGiftFrameToUser,
  removeModerator,
  revokeBadgeFromUser,
  unbanUserAccount,
  unmuteUserAccount,
  updateMyCosmeticProfile
} from '../../services/communityService';
import LuxuryAvatarFrame from './LuxuryAvatarFrame';
import DiscordNameplateCard, { encodeRoleTag, parseRoleTags } from './DiscordNameplateCard';
import AchievementBadgeSvg from './AchievementBadgeSvg';

interface ProfileEditorPanelProps {
  myProfile: PublicProfile;
  isVerifiedAdmin?: boolean;
  isVerifiedTeamAdmin?: boolean;
  isVerifiedModerator?: boolean;
  teamAdminUids?: Set<string>;
  moderatorUids?: Set<string>;
  bannedUids?: Set<string>;
  allBadges?: AchievementBadgeRecord[];
  userBadgesMap?: Record<string, string[]>;
  mutedUsersMap?: Record<string, MutedUserRecord>;
  onOpenFrameStore: (frameId?: PaidFrameId) => void;
}

const QUICK_MUTE_PRESETS = [
  { label: '5m', minutes: 5 },
  { label: '15m', minutes: 15 },
  { label: '1j', minutes: 60 },
  { label: '24j', minutes: 1440 }
];

function resolveBadgesForUser(
  uid: string,
  allBadges: AchievementBadgeRecord[],
  userBadgesMap: Record<string, string[]>
): AchievementBadgeRecord[] {
  const ids = userBadgesMap[uid] || [];
  if (ids.length === 0) return [];
  const byId = new Map(allBadges.map((b) => [b.id, b]));
  byId.set(SYSTEM_VIP_BADGE.id, SYSTEM_VIP_BADGE);
  const out: AchievementBadgeRecord[] = [];
  for (const id of ids) {
    const found = byId.get(id);
    if (found) out.push(found);
  }
  return out;
}

export function PublicProfileModal({
  profile,
  onClose,
  viewerIsDaoAdmin = false,
  viewerIsTeamAdmin = false,
  viewerIsModerator = false,
  actorUid = '',
  actorName = '',
  adminUid = '',
  isTargetTeamAdmin = false,
  isTargetModerator = false,
  targetBadges = [],
  allBadges = [],
  activeMute = null,
  bannedUids,
  onBanChanged
}: {
  profile: PublicProfile | null;
  onClose: () => void;
  viewerIsDaoAdmin?: boolean;
  viewerIsTeamAdmin?: boolean;
  viewerIsModerator?: boolean;
  actorUid?: string;
  actorName?: string;
  adminUid?: string;
  isTargetTeamAdmin?: boolean;
  isTargetModerator?: boolean;
  targetBadges?: AchievementBadgeRecord[];
  allBadges?: AchievementBadgeRecord[];
  activeMute?: MutedUserRecord | null;
  bannedUids?: Set<string>;
  onBanChanged?: () => void;
}) {
  const effectiveActorUid = actorUid || adminUid;

  // Mute controls (Owner Admin, Admin JST & Moderator)
  const [muteMinutes, setMuteMinutes] = useState<number>(15);
  const [muteUnit, setMuteUnit] = useState<'m' | 'h' | 'd'>('m');
  const [muteAmount, setMuteAmount] = useState<string>('15');
  const [muteReason, setMuteReason] = useState('');
  const [muteBusy, setMuteBusy] = useState(false);
  const [muteFeedback, setMuteFeedback] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Owner Admin & Admin JST controls
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);
  const [banFeedback, setBanFeedback] = useState<string | null>(null);
  const [localBanned, setLocalBanned] = useState<boolean | null>(null);
  const [modBusy, setModBusy] = useState(false);
  const [badgeBusyId, setBadgeBusyId] = useState<string | null>(null);
  const [adminNote, setAdminNote] = useState<string | null>(null);
  const [giftFrameId, setGiftFrameId] = useState<PaidFrameId>(PAID_FRAME_IDS[0]);
  const [giftBusy, setGiftBusy] = useState(false);

  useEffect(() => {
    setBanReason('');
    setBanFeedback(null);
    setLocalBanned(null);
    setMuteReason('');
    setMuteFeedback(null);
    setAdminNote(null);
    setMuteMinutes(15);
    setMuteUnit('m');
    setMuteAmount('15');
  }, [profile?.uid]);

  const muteCurrentlyActive = isMuteActive(activeMute, nowMs);

  useEffect(() => {
    if (!muteCurrentlyActive) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [muteCurrentlyActive]);

  if (!profile) return null;

  const progress = calculateCultivationProgress(profile.exp, profile.isDaoSovereign);
  const isTargetBanned =
    localBanned !== null ? localBanned : Boolean(bannedUids?.has(profile.uid));

  const isSelf = Boolean(effectiveActorUid && profile.uid === effectiveActorUid);
  const canAdminTarget = viewerIsDaoAdmin && Boolean(effectiveActorUid) && !isSelf && !profile.isDaoSovereign;
  const canManageModTarget =
    (viewerIsDaoAdmin || viewerIsTeamAdmin) &&
    Boolean(effectiveActorUid) &&
    !isSelf &&
    !profile.isDaoSovereign &&
    !isTargetTeamAdmin;
  const canMuteTarget =
    (viewerIsDaoAdmin || viewerIsTeamAdmin || viewerIsModerator) &&
    Boolean(effectiveActorUid) &&
    !isSelf &&
    !profile.isDaoSovereign &&
    (viewerIsDaoAdmin ||
      (viewerIsTeamAdmin && !isTargetTeamAdmin) ||
      (viewerIsModerator && !isTargetModerator && !isTargetTeamAdmin));

  const targetBadgeIdSet = new Set(targetBadges.map((b) => b.id));
  const assignableModalBadges = [SYSTEM_VIP_BADGE, ...allBadges];

  const computeTotalMinutes = (): number => {
    const trimmed = muteAmount.trim();
    const parsed = trimmed !== '' ? Number(trimmed) : NaN;
    const raw = Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : Math.max(1, muteMinutes);
    const mult = muteUnit === 'd' ? 1440 : muteUnit === 'h' ? 60 : 1;
    return Math.min(525600, raw * mult);
  };

  const handleApplyMute = async () => {
    if (!canMuteTarget) return;
    setMuteBusy(true);
    setMuteFeedback(null);
    try {
      const mins = computeTotalMinutes();
      await muteUserAccount({
        targetUid: profile.uid,
        targetUsername: profile.displayName || profile.username,
        durationMinutes: mins,
        reason: muteReason || 'Melanggar tata tertib ruang obrolan JST.',
        actorUid: effectiveActorUid,
        actorName: actorName || (viewerIsDaoAdmin ? 'Admin' : 'Moderator')
      });
      setMuteReason('');
      setMuteFeedback(`${profile.displayName || profile.username} berhasil di-mute selama ${mins} menit.`);
    } catch (err: any) {
      setMuteFeedback(formatFriendlyError(err, 'Gagal melakukan mute pengguna.'));
    } finally {
      setMuteBusy(false);
    }
  };

  const handleUnmute = async () => {
    if (!canMuteTarget) return;
    setMuteBusy(true);
    setMuteFeedback(null);
    try {
      await unmuteUserAccount(profile.uid);
      setMuteFeedback(`Mute untuk ${profile.displayName || profile.username} telah dicabut.`);
    } catch (err: any) {
      setMuteFeedback(formatFriendlyError(err, 'Gagal mencabut mute.'));
    } finally {
      setMuteBusy(false);
    }
  };

  const handleToggleBan = async () => {
    if (!canAdminTarget) return;
    setBanBusy(true);
    setBanFeedback(null);
    try {
      if (isTargetBanned) {
        await unbanUserAccount(profile.uid);
        setLocalBanned(false);
        setBanFeedback(`Pemblokiran ${profile.username} telah dicabut.`);
      } else {
        await banUserAccount({
          targetUid: profile.uid,
          targetUsername: profile.displayName || profile.username,
          reason: banReason || 'Melanggar aturan komunitas JST.',
          adminUid: effectiveActorUid
        });
        setLocalBanned(true);
        setBanReason('');
        setBanFeedback(`${profile.username} resmi di-banned dari APK JST.`);
      }
      onBanChanged?.();
    } catch (err: any) {
      setBanFeedback(formatFriendlyError(err, 'Gagal memperbarui status banned.'));
    } finally {
      setBanBusy(false);
    }
  };

  const handleToggleModerator = async () => {
    if (!canManageModTarget) return;
    setModBusy(true);
    setAdminNote(null);
    try {
      if (isTargetModerator) {
        await removeModerator(profile.uid);
        setAdminNote(`${profile.displayName || profile.username} diberhentikan dari Moderator.`);
      } else {
        await addModerator({
          targetUid: profile.uid,
          targetUsername: profile.displayName || profile.username,
          adminUid: effectiveActorUid
        });
        setAdminNote(`${profile.displayName || profile.username} diangkat sebagai Moderator (lencana aktif otomatis).`);
      }
    } catch (err: any) {
      setAdminNote(formatFriendlyError(err, 'Gagal memperbarui status moderator.'));
    } finally {
      setModBusy(false);
    }
  };

  const handleGiftFrameModal = async () => {
    if (!viewerIsDaoAdmin || !effectiveActorUid) return;
    setGiftBusy(true);
    setAdminNote(null);
    try {
      const isVip = isVipChibiFrameId(giftFrameId);
      await ownerGiftFrameToUser({
        targetUid: profile.uid,
        frameId: giftFrameId,
        trialDays: isVip ? VIP_TRIAL_DAYS : undefined,
        equipNow: true
      });
      const cat = getFrameCatalogItem(giftFrameId);
      setAdminNote(
        `Bingkai "${cat?.name || giftFrameId}" berhasil dihadiahkan ke ${profile.displayName || profile.username} (${isVip ? `Trial ${VIP_TRIAL_DAYS} hari` : 'Permanen'}).`
      );
    } catch (err: any) {
      setAdminNote(formatFriendlyError(err, 'Gagal menghadiahkan bingkai.'));
    } finally {
      setGiftBusy(false);
    }
  };

  const handleToggleBadge = async (badgeId: string) => {
    if (!viewerIsDaoAdmin || !effectiveActorUid) return;
    setBadgeBusyId(badgeId);
    setAdminNote(null);
    try {
      if (targetBadgeIdSet.has(badgeId)) {
        await revokeBadgeFromUser({
          targetUid: profile.uid,
          badgeId,
          adminUid: effectiveActorUid
        });
      } else {
        await assignBadgeToUser({
          targetUid: profile.uid,
          badgeId,
          adminUid: effectiveActorUid
        });
      }
    } catch (err: any) {
      setAdminNote(formatFriendlyError(err, 'Gagal mengubah lencana pengguna.'));
    } finally {
      setBadgeBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] relative my-auto space-y-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Profil"
            className="absolute top-3 right-3 z-20 min-h-[36px] min-w-[36px] bg-black/70 border border-white/15 hover:bg-black text-white flex items-center justify-center rounded-full cursor-pointer"
          >
            <X className="size-4" />
          </button>

          <DiscordNameplateCard
            profile={profile}
            isTeamAdmin={isTargetTeamAdmin}
            isModerator={isTargetModerator}
            isMuted={muteCurrentlyActive}
            awardedBadges={targetBadges}
          />
        </div>

        {/* Quiet Cultivation Stats */}
        <div className="bg-[#1e1f22] border border-white/[0.08] rounded-xl px-4 py-3 grid grid-cols-2 gap-3 text-xs text-[#f2f3f5]">
          <div>
            <div className="text-[#949ba4] text-[11px]">Total EXP Kultivasi</div>
            <div className="font-bold text-sm tabular-nums mt-0.5">
              {profile.isDaoSovereign
                ? 'Tak Terbatas'
                : `${progress.currentExp.toLocaleString('id-ID')} EXP`}
            </div>
          </div>
          <div>
            <div className="text-[#949ba4] text-[11px]">Pesan Terkirim</div>
            <div className="font-bold text-sm tabular-nums mt-0.5">
              {profile.messageCount.toLocaleString('id-ID')} pesan
            </div>
          </div>
        </div>

        {/* Staff Mute Control (Visible to Moderator & Admin only, hidden for members) */}
        {canMuteTarget && (
          <div className="bg-[#1e1f22] border border-white/[0.08] rounded-xl p-3.5 space-y-2.5 text-[#f2f3f5]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#f2f3f5]">
                <VolumeX className="size-4 text-[#f0b232] shrink-0" />
                <span>Mute Member (Chat &amp; Call)</span>
              </div>
              {muteCurrentlyActive && activeMute && (
                <span className="text-[11px] font-semibold text-[#f0b232] tabular-nums">
                  Sisa {formatRemainingMute(activeMute.mutedUntilMs, nowMs)}
                </span>
              )}
            </div>

            {muteFeedback && (
              <div className="text-xs px-2.5 py-1.5 rounded-lg bg-[#2b2d31] text-[#dbdee1]">
                {muteFeedback}
              </div>
            )}

            {muteCurrentlyActive && activeMute ? (
              <div className="space-y-2">
                <div className="text-[11px] text-[#b5bac1]">
                  Alasan: <span className="text-[#f2f3f5]">{activeMute.reason}</span>
                </div>
                <button
                  type="button"
                  disabled={muteBusy}
                  onClick={() => void handleUnmute()}
                  className="w-full min-h-[40px] px-3 py-2 bg-[#23a55a] hover:bg-[#1f904e] text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Volume2 className="size-4" />
                  <span>{muteBusy ? 'Memproses...' : 'Cabut Mute Sekarang'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {QUICK_MUTE_PRESETS.map((p) => {
                    const active = muteUnit === 'm' && Number(muteAmount) === p.minutes;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setMuteMinutes(p.minutes);
                          setMuteUnit('m');
                          setMuteAmount(String(p.minutes));
                        }}
                        className={`min-h-[34px] text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#5865f2] text-white'
                            : 'bg-[#2b2d31] text-[#b5bac1] hover:bg-[#35373c] hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={525600}
                    value={muteAmount}
                    onChange={(e) => setMuteAmount(e.target.value)}
                    aria-label="Durasi Mute"
                    className="w-24 min-h-[38px] px-2.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] outline-none tabular-nums"
                  />
                  <select
                    value={muteUnit}
                    onChange={(e) => setMuteUnit(e.target.value as 'm' | 'h' | 'd')}
                    className="min-h-[38px] px-2.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] outline-none"
                  >
                    <option value="m">Menit</option>
                    <option value="h">Jam</option>
                    <option value="d">Hari</option>
                  </select>
                  <input
                    type="text"
                    maxLength={160}
                    value={muteReason}
                    onChange={(e) => setMuteReason(e.target.value)}
                    placeholder="Alasan mute..."
                    className="flex-1 min-w-0 min-h-[38px] px-2.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={muteBusy}
                  onClick={() => void handleApplyMute()}
                  className="w-full min-h-[40px] px-3 py-2 bg-[#f0b232] hover:bg-[#dda022] text-[#111214] text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <VolumeX className="size-4" />
                  <span>{muteBusy ? 'Memproses...' : 'Mute Pengguna'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TEAM ADMIN (Admin JST) Moderator Management Control */}
        {viewerIsTeamAdmin && !viewerIsDaoAdmin && canManageModTarget && (
          <div className="bg-[#1e1f22] border border-sky-500/35 rounded-xl p-3.5 space-y-2.5 text-[#f2f3f5]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400">
              <ShieldCheck className="size-4" />
              <span>Kelola Moderator (Admin JST)</span>
            </div>
            {adminNote && (
              <div className="text-xs px-2.5 py-1.5 rounded-lg bg-[#2b2d31] text-[#dbdee1]">
                {adminNote}
              </div>
            )}
            <button
              type="button"
              disabled={modBusy}
              onClick={() => void handleToggleModerator()}
              className={`w-full min-h-[38px] px-3 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                isTargetModerator
                  ? 'bg-[#2b2d31] hover:bg-[#35373c] text-[#f0b232] border border-[#f0b232]/30'
                  : 'bg-[#23a55a]/15 hover:bg-[#23a55a]/25 text-[#23a55a] border border-[#23a55a]/35'
              }`}
            >
              {isTargetModerator ? (
                <>
                  <ShieldOff className="size-4" />
                  <span>{modBusy ? 'Memproses...' : 'Berhentikan Moderator'}</span>
                </>
              ) : (
                <>
                  <Shield className="size-4" />
                  <span>{modBusy ? 'Memproses...' : 'Angkat Jadi Moderator'}</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* EXCLUSIVE OWNER ADMIN CONTROLS — Strictly zencrimson18@gmail.com ONLY */}
        {viewerIsDaoAdmin && Boolean(effectiveActorUid) && (
          <div className="bg-[#1e1f22] border border-[#da373c]/35 rounded-xl p-3.5 space-y-3 text-[#f2f3f5]">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#f2f3f5]">
              <span className="inline-flex items-center gap-1.5">
                <Crown className="size-4 text-[#f0b232]" />
                Kontrol Khusus Owner Admin
              </span>
              {isTargetBanned && (
                <span className="text-[10px] font-bold text-[#da373c] uppercase">Ter-Banned</span>
              )}
            </div>

            {adminNote && (
              <div className="text-xs px-2.5 py-1.5 rounded-lg bg-[#2b2d31] text-[#dbdee1]">
                {adminNote}
              </div>
            )}

            {/* Quick Award / Revoke Custom Badges + Official VIP Badge */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#949ba4] flex items-center gap-1">
                <Award className="size-3.5 text-[#5865f2]" />
                <span>Berikan / Tarik Lencana SVG &amp; VIP</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto oc-scrollbar">
                {assignableModalBadges.map((b) => {
                  const owned = targetBadgeIdSet.has(b.id);
                  const busy = badgeBusyId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleBadge(b.id)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                        owned
                          ? 'bg-[#5865f2]/20 border-[#5865f2] text-white'
                          : 'bg-[#111214] border-white/[0.08] text-[#b5bac1] hover:border-white/25'
                      }`}
                    >
                      <AchievementBadgeSvg badge={b} variant="compact" />
                      <span>{owned ? '✓' : '+'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Owner Frame Gift */}
            <div className="border-t border-white/[0.06] pt-2.5 space-y-2">
              <div className="text-[11px] font-semibold text-[#f0b232] flex items-center gap-1">
                <Gift className="size-3.5" />
                <span>Gift Bingkai ke Pengguna</span>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={giftFrameId}
                  onChange={(e) => setGiftFrameId(e.target.value as PaidFrameId)}
                  className="flex-1 min-w-0 min-h-[36px] px-2.5 bg-[#111214] border border-white/[0.08] rounded-lg text-xs text-[#f2f3f5] outline-none"
                >
                  {PAID_FRAME_IDS.map((fid) => {
                    const cat = getFrameCatalogItem(fid);
                    const isVip = isVipChibiFrameId(fid);
                    return (
                      <option key={fid} value={fid}>
                        {isVip ? '[VIP 50h]' : '[Permanen]'} {cat?.name || fid}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  disabled={giftBusy}
                  onClick={() => void handleGiftFrameModal()}
                  className="min-h-[36px] px-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-xs font-bold rounded-lg shrink-0 cursor-pointer"
                >
                  {giftBusy ? '...' : 'Gift'}
                </button>
              </div>
            </div>

            {canAdminTarget && (
              <>
                {canManageModTarget && (
                  <button
                    type="button"
                    disabled={modBusy}
                    onClick={() => void handleToggleModerator()}
                    className={`w-full min-h-[38px] px-3 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                      isTargetModerator
                        ? 'bg-[#2b2d31] hover:bg-[#35373c] text-[#f0b232] border border-[#f0b232]/30'
                        : 'bg-[#23a55a]/15 hover:bg-[#23a55a]/25 text-[#23a55a] border border-[#23a55a]/35'
                    }`}
                  >
                    {isTargetModerator ? (
                      <>
                        <ShieldOff className="size-4" />
                        <span>{modBusy ? 'Memproses...' : 'Berhentikan Moderator'}</span>
                      </>
                    ) : (
                      <>
                        <Shield className="size-4" />
                        <span>{modBusy ? 'Memproses...' : 'Angkat Jadi Moderator'}</span>
                      </>
                    )}
                  </button>
                )}

                {/* Ban / Unban */}
                <div className="border-t border-white/[0.06] pt-2.5 space-y-2">
                  {banFeedback && (
                    <div className="text-xs px-2.5 py-1.5 rounded-lg bg-[#2b2d31] text-[#dbdee1]">
                      {banFeedback}
                    </div>
                  )}
                  {!isTargetBanned && (
                    <input
                      type="text"
                      maxLength={160}
                      value={banReason}
                      onChange={(e) => setBanReason(e.target.value)}
                      placeholder="Alasan banned (opsional)..."
                      className="w-full min-h-[38px] px-3 py-1.5 bg-[#111214] border border-white/[0.08] focus:border-[#da373c] rounded-lg text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
                    />
                  )}
                  <button
                    type="button"
                    disabled={banBusy}
                    onClick={() => void handleToggleBan()}
                    className={`w-full min-h-[40px] px-3 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                      isTargetBanned
                        ? 'bg-[#23a55a] hover:bg-[#1f904e] text-white'
                        : 'bg-[#da373c] hover:bg-[#be2d32] text-white'
                    }`}
                  >
                    {isTargetBanned ? (
                      <>
                        <ShieldCheck className="size-4" />
                        <span>{banBusy ? 'Memproses...' : 'Cabut Status Banned'}</span>
                      </>
                    ) : (
                      <>
                        <Ban className="size-4" />
                        <span>{banBusy ? 'Memblokir...' : 'Banned dari APK JST'}</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProfileEditorPanel({
  myProfile,
  isVerifiedAdmin = false,
  isVerifiedTeamAdmin = false,
  isVerifiedModerator = false,
  teamAdminUids,
  moderatorUids,
  bannedUids,
  allBadges = [],
  userBadgesMap = {},
  mutedUsersMap = {},
  onOpenFrameStore
}: ProfileEditorPanelProps) {
  const [displayName, setDisplayName] = useState(myProfile.displayName || myProfile.username);
  const [username, setUsername] = useState(myProfile.username);
  const [bio, setBio] = useState(myProfile.bio);
  const [avatarUrl, setAvatarUrl] = useState(myProfile.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState(myProfile.bannerUrl);
  const [equippedFrame, setEquippedFrame] = useState<AnimatedFrameId>(myProfile.equippedFrame);
  const [equippedTheme, setEquippedTheme] = useState<string>(
    OWNCORD_PROFILE_THEMES.some((t) => t.id === myProfile.equippedNameplate)
      ? myProfile.equippedNameplate
      : myProfile.isDaoSovereign
        ? 'oc_amber'
        : 'oc_blurple'
  );

  const [activityType, setActivityType] = useState<ActivityType>(myProfile.activityType || 'none');
  const [activityTitle, setActivityTitle] = useState(myProfile.activityTitle || '');
  const [activitySubtitle, setActivitySubtitle] = useState(myProfile.activitySubtitle || '');
  const [activityExtra, setActivityExtra] = useState(myProfile.activityExtra || '');
  const [roles, setRoles] = useState<string[]>(myProfile.roles || []);
  const [newRoleColor, setNewRoleColor] = useState('#5865f2');
  const [newRoleName, setNewRoleName] = useState('');

  const [frameSearch, setFrameSearch] = useState('');
  const [frameCatFilter, setFrameCatFilter] = useState<'all' | 'owned' | DcCategoryKey>('all');

  const [saving, setSaving] = useState(false);
  const [processingImg, setProcessingImg] = useState<'avatar' | 'banner' | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [leaderboard, setLeaderboard] = useState<PublicProfile[]>([]);
  const [inspectProfile, setInspectProfile] = useState<PublicProfile | null>(null);

  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const lastSyncedUidRef = useRef<string>(myProfile.uid);
  const lastEquippedFrameRef = useRef<AnimatedFrameId>(myProfile.equippedFrame);

  useEffect(() => {
    if (lastSyncedUidRef.current !== myProfile.uid) {
      lastSyncedUidRef.current = myProfile.uid;
      lastEquippedFrameRef.current = myProfile.equippedFrame;
      setDisplayName(myProfile.displayName || myProfile.username);
      setUsername(myProfile.username);
      setBio(myProfile.bio);
      setAvatarUrl(myProfile.avatarUrl);
      setBannerUrl(myProfile.bannerUrl);
      setEquippedFrame(myProfile.equippedFrame);
      setEquippedTheme(
        OWNCORD_PROFILE_THEMES.some((t) => t.id === myProfile.equippedNameplate)
          ? myProfile.equippedNameplate
          : myProfile.isDaoSovereign
            ? 'oc_amber'
            : 'oc_blurple'
      );
      setActivityType(myProfile.activityType || 'none');
      setActivityTitle(myProfile.activityTitle || '');
      setActivitySubtitle(myProfile.activitySubtitle || '');
      setActivityExtra(myProfile.activityExtra || '');
      setRoles(myProfile.roles || []);
    } else if (lastEquippedFrameRef.current !== myProfile.equippedFrame) {
      lastEquippedFrameRef.current = myProfile.equippedFrame;
      setEquippedFrame(myProfile.equippedFrame);
    }
  }, [myProfile]);

  useEffect(() => {
    void fetchLeaderboardProfiles(20)
      .then(setLeaderboard)
      .catch(() => {});
  }, [myProfile.exp, myProfile.equippedFrame, myProfile.displayName]);

  const progress = calculateCultivationProgress(myProfile.exp, myProfile.isDaoSovereign);
  const parsedRoleTags = parseRoleTags(roles);
  const myAwardedBadges = resolveBadgesForUser(myProfile.uid, allBadges, userBadgesMap);

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaveError(null);
    setProcessingImg('avatar');
    try {
      const compressed = await compressImageFileToDataUrl(file, 200, 200, 27500);
      setAvatarUrl(compressed);
      setSaveMessage('Foto profil siap disimpan.');
    } catch (err: any) {
      setSaveError(err?.message || 'Gagal memproses foto profil.');
    } finally {
      setProcessingImg(null);
    }
  };

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaveError(null);
    setProcessingImg('banner');
    try {
      const compressed = await compressImageFileToDataUrl(file, 720, 240, 64000);
      setBannerUrl(compressed);
      setSaveMessage('Banner profil siap disimpan.');
    } catch (err: any) {
      setSaveError(err?.message || 'Gagal memproses banner profil.');
    } finally {
      setProcessingImg(null);
    }
  };

  const handleAddRoleTag = () => {
    const clean = newRoleName.replace(/\|/g, '').trim().slice(0, 24);
    if (!clean) return;
    if (roles.length >= 8) {
      setSaveError('Maksimal 8 role kustom pada profil.');
      return;
    }
    const isDuplicate = parseRoleTags(roles).some(
      (tag) => tag.name.toLowerCase() === clean.toLowerCase()
    );
    if (isDuplicate) {
      setSaveError(`Role "${clean}" sudah ada di profil Anda.`);
      return;
    }
    setRoles((prev) => [...prev, encodeRoleTag(newRoleColor, clean)]);
    setNewRoleName('');
    setSaveError(null);
  };

  const handleRemoveRoleTag = (targetName: string, targetColor: string) => {
    setRoles((prev) => {
      const encoded = `${targetColor}|${targetName}`;
      const matchIdx = prev.findIndex((entry) => entry.trim() === encoded);
      if (matchIdx >= 0) return prev.filter((_, i) => i !== matchIdx);
      return prev.filter((entry) => !entry.endsWith(`|${targetName}`));
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);
    setSaving(true);
    try {
      await updateMyCosmeticProfile(
        myProfile.uid,
        myProfile,
        {
          username,
          displayName,
          bio,
          avatarUrl,
          bannerUrl,
          equippedFrame,
          equippedNameplate: equippedTheme,
          activityType,
          activityTitle,
          activitySubtitle,
          activityExtra,
          roles
        },
        isVerifiedAdmin
      );
      lastEquippedFrameRef.current = equippedFrame;
      setSaveMessage('Perubahan kartu profil OwnCord berhasil disimpan.');
    } catch (err: any) {
      setSaveError(formatFriendlyError(err, 'Gagal menyimpan perubahan profil.'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full min-h-[42px] px-3 py-2 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] outline-none text-xs sm:text-sm text-[#f2f3f5] placeholder:text-[#80848e] rounded-lg transition-colors';

  return (
    <div className="space-y-6 text-[#f2f3f5]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live OwnCord Profile Card Preview */}
        <div className="lg:col-span-5 space-y-4">
          <div className="text-[11px] font-bold text-[#949ba4] uppercase tracking-wider">
            Pratinjau Kartu Profil Langsung
          </div>
          <DiscordNameplateCard
            profile={myProfile}
            isTeamAdmin={isVerifiedTeamAdmin || Boolean(teamAdminUids?.has(myProfile.uid))}
            isModerator={
              !isVerifiedTeamAdmin &&
              (isVerifiedModerator || Boolean(moderatorUids?.has(myProfile.uid)))
            }
            awardedBadges={myAwardedBadges}
            overrideDisplayName={displayName}
            overrideUsername={username || myProfile.username}
            overrideBio={bio}
            overrideAvatarUrl={avatarUrl}
            overrideBannerUrl={bannerUrl}
            overrideFrameId={equippedFrame}
            overrideNameplateId={equippedTheme}
            overrideActivityType={activityType}
            overrideActivityTitle={activityTitle}
            overrideActivitySubtitle={activitySubtitle}
            overrideActivityExtra={activityExtra}
            overrideRoles={roles}
          />

          {/* Cultivation Level Bar */}
          <div className="bg-[#1e1f22] border border-white/[0.07] p-4 rounded-xl space-y-2">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-[#b5bac1] font-semibold">Kemajuan Level Kultivasi</span>
              <span className="text-[#f2f3f5] font-bold">
                {myProfile.isDaoSovereign
                  ? 'MAX (99999)'
                  : progress.expNeededForNextLevel > 0
                    ? `${progress.expIntoLevel} / ${progress.expNeededForNextLevel} EXP`
                    : 'Level 100 Maksimal'}
              </span>
            </div>
            <div className="w-full h-2 bg-[#111214] rounded-full overflow-hidden">
              <div
                className="h-full transition-all duration-300 rounded-full"
                style={{
                  width: `${progress.progressPercent}%`,
                  backgroundColor: myProfile.isDaoSovereign ? '#f0b232' : '#5865f2'
                }}
              />
            </div>
            <div className="text-[11px] text-[#80848e] tabular-nums">
              Total EXP: {myProfile.exp.toLocaleString('id-ID')} · Pesan:{' '}
              {myProfile.messageCount.toLocaleString('id-ID')}
            </div>
          </div>
        </div>

        {/* Profile Editor Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-[#1e1f22] border border-white/[0.07] rounded-xl p-4 sm:p-5 space-y-5"
        >
          <div className="border-b border-white/[0.06] pb-3">
            <h4 className="text-sm font-bold text-[#f2f3f5]">
              Kustomisasi Profil, Tema Kartu &amp; Bingkai
            </h4>
            <p className="text-xs text-[#949ba4] mt-0.5">
              Lencana pencapaian animasi diberikan langsung oleh pengelola ruang.
            </p>
          </div>

          {saveError && (
            <div className="p-3 border border-[#da373c]/40 bg-[#da373c]/10 rounded-lg text-xs text-[#ff8b8e]">
              {saveError}
            </div>
          )}
          {saveMessage && (
            <div className="p-3 border border-[#23a55a]/40 bg-[#23a55a]/10 rounded-lg text-xs text-[#6ee7a0]">
              {saveMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#b5bac1] mb-1.5">
                Nama Tampilan
              </label>
              <input
                type="text"
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Nama tampilan Anda"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#b5bac1] mb-1.5">
                Username
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#b5bac1] mb-1.5">
              Tentang Saya / Bio Singkat
            </label>
            <textarea
              rows={2}
              maxLength={180}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tulis status atau bio singkat..."
              className="w-full px-3 py-2 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] outline-none text-xs sm:text-sm text-[#f2f3f5] placeholder:text-[#80848e] rounded-lg resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#b5bac1]">Foto Profil</label>
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleUploadAvatar(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={processingImg !== null}
                onClick={() => avatarFileRef.current?.click()}
                className="w-full min-h-[44px] px-3.5 py-2 border border-white/[0.08] bg-[#2b2d31] hover:bg-[#35373c] text-[#f2f3f5] text-xs font-semibold flex items-center justify-center gap-2 rounded-lg cursor-pointer"
              >
                <Camera className="size-4 text-[#b5bac1]" />
                <span>{processingImg === 'avatar' ? 'Memproses...' : 'Unggah Foto Profil'}</span>
              </button>
              <input
                type="url"
                value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="Atau URL gambar https://..."
                className="w-full min-h-[38px] px-3 py-1.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] outline-none text-xs text-[#f2f3f5] placeholder:text-[#80848e] rounded-lg"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#b5bac1]">Banner Cover</label>
              <input
                ref={bannerFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleUploadBanner(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={processingImg !== null}
                onClick={() => bannerFileRef.current?.click()}
                className="w-full min-h-[44px] px-3.5 py-2 border border-white/[0.08] bg-[#2b2d31] hover:bg-[#35373c] text-[#f2f3f5] text-xs font-semibold flex items-center justify-center gap-2 rounded-lg cursor-pointer"
              >
                <ImageIcon className="size-4 text-[#b5bac1]" />
                <span>{processingImg === 'banner' ? 'Memproses...' : 'Unggah Banner Cover'}</span>
              </button>
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={bannerUrl.startsWith('data:') ? '' : bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="Atau URL banner https://..."
                  className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] outline-none text-xs text-[#f2f3f5] placeholder:text-[#80848e] rounded-lg"
                />
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl('')}
                    title="Hapus banner gambar"
                    className="min-h-[38px] px-2.5 bg-[#2b2d31] hover:bg-[#35373c] text-[#b5bac1] hover:text-white rounded-lg text-xs cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* OwnCord Banner Accent Themes (Replaces old broken nameplate catalog) */}
          <div className="border-t border-white/[0.06] pt-4 space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#b5bac1]">
              <Palette className="size-3.5 text-[#5865f2]" />
              <span>Tema Kartu Profil OwnCord</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {OWNCORD_PROFILE_THEMES.map((t) => {
                const selected = equippedTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEquippedTheme(t.id)}
                    className={`rounded-xl overflow-hidden border text-left cursor-pointer transition-all ${
                      selected
                        ? 'border-[#5865f2] ring-1 ring-[#5865f2]'
                        : 'border-white/[0.08] hover:border-white/25'
                    }`}
                  >
                    <div
                      className="h-9 w-full relative"
                      style={{ background: t.bannerGradient }}
                    >
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center">
                          <Check className="size-2.5" />
                        </span>
                      )}
                    </div>
                    <div className="px-2 py-1.5 bg-[#111214] text-[11px] font-semibold text-[#dbdee1] truncate">
                      {t.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Activity Section */}
          <div className="border-t border-white/[0.06] pt-4 space-y-3">
            <label className="block text-xs font-semibold text-[#b5bac1]">
              Status Aktivitas
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'none', label: 'Tidak Ada' },
                  { key: 'listen', label: 'Mendengarkan' },
                  { key: 'game', label: 'Bermain Game' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setActivityType(opt.key)}
                  className={`min-h-[40px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                    activityType === opt.key
                      ? 'bg-[#5865f2] border-[#5865f2] text-white'
                      : 'bg-[#2b2d31] border-white/[0.06] text-[#b5bac1] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {activityType !== 'none' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  maxLength={64}
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  placeholder={activityType === 'listen' ? 'Judul Lagu' : 'Nama Game'}
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
                />
                <input
                  type="text"
                  maxLength={64}
                  value={activitySubtitle}
                  onChange={(e) => setActivitySubtitle(e.target.value)}
                  placeholder={activityType === 'listen' ? 'Artis' : 'Mode / Detail'}
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
                />
                <input
                  type="text"
                  maxLength={64}
                  value={activityExtra}
                  onChange={(e) => setActivityExtra(e.target.value)}
                  placeholder={activityType === 'listen' ? 'Album' : 'Catatan'}
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
                />
              </div>
            )}
          </div>

          {/* Custom Colored Roles */}
          <div className="border-t border-white/[0.06] pt-4 space-y-2.5">
            <label className="block text-xs font-semibold text-[#b5bac1]">
              Role Kustom Profil (maks. 8)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={newRoleColor}
                onChange={(e) => setNewRoleColor(e.target.value)}
                aria-label="Warna Role"
                className="w-10 h-10 p-1 bg-[#111214] border border-white/[0.1] rounded-lg cursor-pointer shrink-0"
              />
              <input
                type="text"
                maxLength={24}
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="Nama role (mis. Developer, Analis)"
                className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
              />
              <button
                type="button"
                onClick={handleAddRoleTag}
                className="min-h-[40px] px-3 py-1.5 bg-[#2b2d31] hover:bg-[#35373c] text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="size-3.5" />
                <span>Tambah</span>
              </button>
            </div>
            {parsedRoleTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {parsedRoleTags.map((tag, idx) => (
                  <span
                    key={`${tag.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#111214] border border-white/[0.08] text-[#dbdee1] text-xs rounded-md"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tag.color }}
                    />
                    <span>{tag.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveRoleTag(tag.name, tag.color)}
                      className="text-[#80848e] hover:text-white cursor-pointer ml-0.5"
                      aria-label={`Hapus role ${tag.name}`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 65 Animated APNG Avatar Frame Selector */}
          <div className="border-t border-white/[0.06] pt-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[#b5bac1]">
                Bingkai Profil ({PROFILE_FRAMES_CATALOG.length - 1} Animasi APNG)
              </label>
              <input
                type="text"
                value={frameSearch}
                onChange={(e) => setFrameSearch(e.target.value)}
                placeholder="Cari bingkai..."
                className="w-full sm:w-44 min-h-[34px] px-3 py-1 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] rounded-lg text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                { key: 'all' as const, label: 'Semua' },
                { key: 'owned' as const, label: 'Dimiliki' },
                ...DC_FRAME_CATEGORIES.map((c) => ({ key: c.key, label: c.label }))
              ].map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setFrameCatFilter(cat.key)}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    frameCatFilter === cat.key
                      ? 'bg-[#5865f2] text-white'
                      : 'bg-[#2b2d31] text-[#b5bac1] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[320px] overflow-y-auto oc-scrollbar pr-1">
              <button
                type="button"
                onClick={() => setEquippedFrame('none')}
                className={`min-h-[54px] p-3 border text-left rounded-xl flex items-center justify-between gap-2 cursor-pointer ${
                  equippedFrame === 'none'
                    ? 'border-[#5865f2] bg-[#5865f2]/15 text-white'
                    : 'border-white/[0.06] bg-[#111214] text-[#b5bac1] hover:border-white/20'
                }`}
              >
                <span className="text-xs font-semibold">Tanpa Bingkai</span>
                {equippedFrame === 'none' && <Check className="size-4 text-[#5865f2]" />}
              </button>

              {PROFILE_FRAMES_CATALOG.filter((frame) => {
                if (frame.exclusiveOwner && !myProfile.isDaoSovereign) return false;
                const unlocked = isFrameUnlockedForProfile(
                  myProfile,
                  frame.id,
                  Date.now(),
                  isVerifiedAdmin
                );
                if (frameCatFilter === 'owned' && !unlocked) return false;
                if (
                  frameCatFilter !== 'all' &&
                  frameCatFilter !== 'owned' &&
                  frame.category !== frameCatFilter
                ) {
                  return false;
                }
                if (frameSearch.trim()) {
                  const q = frameSearch.trim().toLowerCase();
                  return (
                    frame.name.toLowerCase().includes(q) ||
                    frame.categoryLabel.toLowerCase().includes(q)
                  );
                }
                return true;
              }).map((frame) => {
                const unlocked = isFrameUnlockedForProfile(
                  myProfile,
                  frame.id,
                  Date.now(),
                  isVerifiedAdmin
                );
                const remDays = getFrameRemainingDays(myProfile, frame.id);
                const selected = equippedFrame === frame.id;
                const priceLabel = isVipChibiFrameId(frame.id)
                  ? `Rp 20.000 (${VIP_TRIAL_DAYS}h)`
                  : 'Rp 15.000';

                return (
                  <div
                    key={frame.id}
                    className={`p-2.5 border rounded-xl flex items-center justify-between gap-2 ${
                      selected
                        ? 'border-[#5865f2] bg-[#5865f2]/15'
                        : 'border-white/[0.06] bg-[#111214]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-1 rounded-full bg-[#2b2d31] shrink-0">
                        <LuxuryAvatarFrame
                          avatarUrl={avatarUrl}
                          username={username || myProfile.username}
                          frameId={frame.id}
                          size="xs"
                          isDaoSovereign={myProfile.isDaoSovereign}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#f2f3f5] truncate">
                          {frame.name}
                        </div>
                        <div className="text-[11px] text-[#80848e] truncate">
                          {unlocked
                            ? remDays !== null
                              ? `VIP · Sisa ${remDays} hari`
                              : 'Terbuka'
                            : priceLabel}
                        </div>
                      </div>
                    </div>

                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => setEquippedFrame(frame.id)}
                        className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer shrink-0 ${
                          selected
                            ? 'bg-[#5865f2] text-white'
                            : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1]'
                        }`}
                      >
                        {selected ? 'Dipilih' : 'Pilih'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenFrameStore(frame.id as PaidFrameId)}
                        className="min-h-[34px] px-2.5 py-1 bg-[#5865f2] hover:bg-[#4752c4] text-xs font-semibold text-white rounded-lg flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <QrCode className="size-3" />
                        <span>Beli</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] px-5 py-3 bg-[#5865f2] hover:bg-[#4752c4] disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="size-4" />
            <span>{saving ? 'Menyimpan Perubahan...' : 'Simpan Profil'}</span>
          </button>
        </form>
      </div>

      {/* Leaderboard & Realm Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-[#1e1f22] border border-white/[0.07] rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-2.5">
            <Trophy className="size-4 text-[#f0b232]" />
            <h4 className="text-xs font-bold text-[#f2f3f5] uppercase tracking-wider">
              Peringkat Kultivator Teratas
            </h4>
          </div>
          <div className="space-y-1.5 max-h-72 overflow-y-auto oc-scrollbar pr-1">
            {leaderboard.map((row, idx) => {
              const p = calculateCultivationProgress(row.exp, row.isDaoSovereign);
              const isRowTa = Boolean(teamAdminUids?.has(row.uid)) && !row.isDaoSovereign;
              const isRowMod = !isRowTa && Boolean(moderatorUids?.has(row.uid)) && !row.isDaoSovereign;
              return (
                <button
                  key={row.uid}
                  type="button"
                  onClick={() => setInspectProfile(row)}
                  className="w-full p-2.5 hover:bg-[#2b2d31] bg-[#111214]/60 border border-white/[0.04] rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-bold text-[#80848e] w-6 tabular-nums shrink-0">
                      #{idx + 1}
                    </span>
                    <LuxuryAvatarFrame
                      avatarUrl={row.avatarUrl}
                      username={row.username}
                      frameId={row.equippedFrame}
                      size="xs"
                      isDaoSovereign={row.isDaoSovereign}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#f2f3f5] truncate flex items-center gap-1.5">
                        <span className="truncate">{row.displayName || row.username}</span>
                        {row.isDaoSovereign && (
                          <AchievementBadgeSvg badge={SYSTEM_OWNER_BADGE} variant="compact" />
                        )}
                        {isRowTa && (
                          <AchievementBadgeSvg badge={SYSTEM_TEAM_ADMIN_BADGE} variant="compact" />
                        )}
                        {isRowMod && (
                          <AchievementBadgeSvg badge={SYSTEM_MODERATOR_BADGE} variant="compact" />
                        )}
                      </div>
                      <div className="text-[11px] text-[#949ba4] truncate">
                        Lv. {p.level} · {p.realmName}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#b5bac1] tabular-nums shrink-0">
                    {row.isDaoSovereign ? '∞ EXP' : `${row.exp.toLocaleString('id-ID')} EXP`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#1e1f22] border border-white/[0.07] rounded-xl p-4 space-y-2.5">
          <h4 className="text-xs font-bold text-[#f2f3f5] uppercase tracking-wider border-b border-white/[0.06] pb-2">
            Tingkatan Alam Kultivasi
          </h4>
          <div className="space-y-1 text-xs">
            {CULTIVATION_REALMS_OVERVIEW.map((r) => (
              <div
                key={r.range}
                className="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.04] last:border-none"
              >
                <span className="font-semibold text-[#dbdee1]">{r.name}</span>
                <span className="text-[#80848e] shrink-0 tabular-nums">{r.range}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#80848e] pt-1 leading-relaxed">
            Baca komik minimal 2 menit per chapter untuk memperoleh +100 EXP kultivasi.
          </p>
        </div>
      </div>

      <PublicProfileModal
        profile={inspectProfile}
        onClose={() => setInspectProfile(null)}
        viewerIsDaoAdmin={isVerifiedAdmin}
        viewerIsTeamAdmin={isVerifiedTeamAdmin}
        viewerIsModerator={isVerifiedModerator}
        actorUid={myProfile.uid}
        actorName={myProfile.displayName || myProfile.username}
        isTargetTeamAdmin={Boolean(inspectProfile && !inspectProfile.isDaoSovereign && teamAdminUids?.has(inspectProfile.uid))}
        isTargetModerator={Boolean(inspectProfile && !inspectProfile.isDaoSovereign && !teamAdminUids?.has(inspectProfile.uid) && moderatorUids?.has(inspectProfile.uid))}
        targetBadges={
          inspectProfile ? resolveBadgesForUser(inspectProfile.uid, allBadges, userBadgesMap) : []
        }
        allBadges={allBadges}
        activeMute={inspectProfile ? mutedUsersMap[inspectProfile.uid] || null : null}
        bannedUids={bannedUids}
      />
    </div>
  );
}
