import React, { useEffect, useState } from 'react';
import { Award, Crown, Disc3, Gamepad2, Shield, VolumeX } from 'lucide-react';
import { calculateCultivationProgress } from '../../shared/cultivationSystem';
import {
  AchievementBadgeRecord,
  SYSTEM_MODERATOR_BADGE,
  SYSTEM_OWNER_BADGE,
  SYSTEM_TEAM_ADMIN_BADGE,
  resolveOwnCordProfileTheme
} from '../../shared/achievementBadges';
import { PublicProfile, sanitizeSafeMediaUrl } from '../../services/communityService';
import LuxuryAvatarFrame from './LuxuryAvatarFrame';
import AchievementBadgeSvg from './AchievementBadgeSvg';

export interface NameplateRoleTag {
  color: string;
  name: string;
}

export function parseRoleTags(rawRoles?: string[]): NameplateRoleTag[] {
  if (!Array.isArray(rawRoles)) return [];
  const parsed: NameplateRoleTag[] = [];
  for (const entry of rawRoles) {
    if (typeof entry !== 'string') continue;
    const pipeIdx = entry.indexOf('|');
    if (pipeIdx > 0) {
      const color = entry.slice(0, pipeIdx).trim();
      const name = entry.slice(pipeIdx + 1).trim();
      if (/^#[0-9a-fA-F]{6}$/.test(color) && name) {
        parsed.push({ color, name });
      }
    }
  }
  return parsed;
}

export function encodeRoleTag(color: string, name: string): string {
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? color.trim() : '#5865f2';
  const cleanName = name.replace(/\|/g, '').trim().slice(0, 24);
  return `${safeColor}|${cleanName}`;
}

function formatMemberSince(ms: number): string {
  try {
    return new Date(ms || Date.now()).toLocaleDateString('id-ID', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return 'Baru bergabung';
  }
}

interface DiscordNameplateCardProps {
  profile: PublicProfile;
  isTeamAdmin?: boolean;
  isModerator?: boolean;
  isMuted?: boolean;
  awardedBadges?: AchievementBadgeRecord[];
  /** Optional live overrides for previewing unsaved edits */
  overrideDisplayName?: string;
  overrideUsername?: string;
  overrideBio?: string;
  overrideAvatarUrl?: string;
  overrideBannerUrl?: string;
  overrideFrameId?: string;
  overrideNameplateId?: string;
  overrideActivityType?: 'none' | 'listen' | 'game';
  overrideActivityTitle?: string;
  overrideActivitySubtitle?: string;
  overrideActivityExtra?: string;
  overrideRoles?: string[];
  className?: string;
}

/**
 * OwnCord-style Profile Card with animated APNG avatar frame, theme banner accent,
 * automatic system badges (DAO SURGAWI / MODERATOR), and custom animated SVG achievement badges.
 */
export default function DiscordNameplateCard({
  profile,
  isTeamAdmin = false,
  isModerator = false,
  isMuted = false,
  awardedBadges = [],
  overrideDisplayName,
  overrideUsername,
  overrideBio,
  overrideAvatarUrl,
  overrideBannerUrl,
  overrideFrameId,
  overrideNameplateId,
  overrideActivityType,
  overrideActivityTitle,
  overrideActivitySubtitle,
  overrideActivityExtra,
  overrideRoles,
  className = ''
}: DiscordNameplateCardProps) {
  const username = overrideUsername ?? profile.username;
  const displayName = (overrideDisplayName ?? profile.displayName ?? '').trim() || username;
  const bio = overrideBio ?? profile.bio;
  const avatarUrl = overrideAvatarUrl ?? profile.avatarUrl;
  const safeBanner = sanitizeSafeMediaUrl(overrideBannerUrl ?? profile.bannerUrl, 65000);
  const frameId = overrideFrameId ?? profile.equippedFrame;
  const theme = resolveOwnCordProfileTheme(
    overrideNameplateId ?? profile.equippedNameplate,
    profile.isDaoSovereign
  );
  const activityType = overrideActivityType ?? profile.activityType ?? 'none';
  const activityTitle = overrideActivityTitle ?? profile.activityTitle ?? '';
  const activitySubtitle = overrideActivitySubtitle ?? profile.activitySubtitle ?? '';
  const activityExtra = overrideActivityExtra ?? profile.activityExtra ?? '';
  const customRoles = parseRoleTags(overrideRoles ?? profile.roles);

  const [bannerFailed, setBannerFailed] = useState(false);

  useEffect(() => {
    setBannerFailed(false);
  }, [safeBanner]);

  const progress = calculateCultivationProgress(profile.exp, profile.isDaoSovereign);

  const allDisplayBadges: AchievementBadgeRecord[] = [];
  if (profile.isDaoSovereign) {
    allDisplayBadges.push(SYSTEM_OWNER_BADGE);
  } else if (isTeamAdmin) {
    allDisplayBadges.push(SYSTEM_TEAM_ADMIN_BADGE);
  } else if (isModerator) {
    allDisplayBadges.push(SYSTEM_MODERATOR_BADGE);
  }
  for (const b of awardedBadges) {
    if (!allDisplayBadges.some((x) => x.id === b.id)) {
      allDisplayBadges.push(b);
    }
  }

  return (
    <div
      className={`relative rounded-2xl bg-[#1e1f22] text-[#f2f3f5] overflow-hidden border border-white/[0.08] shadow-2xl w-full ${className}`}
    >
      {/* Cover Banner */}
      <div
        className="w-full h-[112px] relative overflow-hidden"
        style={{ background: theme.bannerGradient }}
      >
        {safeBanner && !bannerFailed && (
          <img
            src={safeBanner}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="w-full h-full object-cover pointer-events-none select-none"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#1e1f22]/70 via-transparent to-black/15 pointer-events-none" />
      </div>

      {/* Overlapping Avatar + Compact Role Indicators */}
      <div className="px-4 flex items-end justify-between gap-2 relative">
        <div className="-mt-[54px] inline-flex rounded-full bg-[#1e1f22] p-1 border-[5px] border-[#1e1f22]">
          <LuxuryAvatarFrame
            avatarUrl={avatarUrl}
            username={displayName}
            frameId={frameId}
            size="lg"
            isDaoSovereign={profile.isDaoSovereign}
          />
        </div>

        <div className="pb-1.5 flex items-center gap-2 text-[11px] font-semibold">
          {isTeamAdmin && !profile.isDaoSovereign && (
            <span className="inline-flex items-center gap-1 text-sky-400">
              <Shield className="size-3.5" />
              Admin JST
            </span>
          )}
          {isModerator && !isTeamAdmin && !profile.isDaoSovereign && (
            <span className="inline-flex items-center gap-1 text-[#23a55a]">
              <Shield className="size-3.5" />
              Moderator
            </span>
          )}
          {isMuted && (
            <span className="inline-flex items-center gap-1 text-[#da373c]">
              <VolumeX className="size-3.5" />
              Mute
            </span>
          )}
        </div>
      </div>

      {/* Identity & Details Inner Card */}
      <div
        className="rounded-xl p-4 mx-3.5 mb-3.5 mt-2 space-y-3.5 border border-white/[0.06]"
        style={{ backgroundColor: theme.surfaceTint }}
      >
        {/* Display Name & Quiet Metadata */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[20px] font-extrabold text-[#f2f3f5] leading-tight break-words">
              {displayName}
            </span>
            {profile.isDaoSovereign && (
              <Crown className="size-4.5 text-[#f0b232] shrink-0" />
            )}
          </div>
          <div className="text-xs text-[#b5bac1] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-medium">@{username}</span>
            <span className="text-[#80848e]" aria-hidden="true">·</span>
            <span className="font-semibold tabular-nums" style={{ color: progress.realmBadgeHex }}>
              Lv. {progress.level}
            </span>
            <span className="text-[#80848e]" aria-hidden="true">·</span>
            <span className="text-[#b5bac1]">{progress.realmName}</span>
          </div>
        </div>

        {/* Animated SVG Achievement Badges (github-profile-badge style) */}
        {allDisplayBadges.length > 0 && (
          <div className="border-t border-white/[0.06] pt-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">
              <span className="inline-flex items-center gap-1.5">
                <Award className="size-3.5" style={{ color: theme.accentHex }} />
                Lencana Pencapaian
              </span>
              <span className="tabular-nums text-[#80848e] font-semibold">
                {allDisplayBadges.length}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 max-h-[220px] overflow-y-auto oc-scrollbar pr-0.5">
              {allDisplayBadges.map((b) => (
                <div key={b.id}>
                  <AchievementBadgeSvg badge={b} variant="plaque" />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-white/[0.06]" />

        {/* About Me */}
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">
            Tentang Saya
          </div>
          <p className="text-[13px] text-[#dbdee1] leading-relaxed break-words">
            {bio || 'Kultivator aktif di JST Readers.'}
          </p>
        </div>

        {/* Member Since */}
        <div className="space-y-0.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">
            Bergabung Sejak
          </div>
          <div className="text-xs text-[#dbdee1]">
            {formatMemberSince(profile.createdAtMs)}
          </div>
        </div>

        {/* Optional Activity (Listening / Playing) */}
        {activityType !== 'none' && (
          <div className="border-t border-white/[0.06] pt-3 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">
              {activityType === 'listen' ? 'Sedang Mendengarkan' : 'Sedang Bermain'}
            </div>
            <div className="flex items-center gap-3 bg-[#1e1f22] border border-white/[0.05] p-2.5 rounded-lg">
              <div className="w-10 h-10 rounded-lg bg-[#2b2d31] flex items-center justify-center shrink-0">
                {activityType === 'listen' ? (
                  <Disc3 className="size-5 text-[#23a55a]" />
                ) : (
                  <Gamepad2 className="size-5 text-[#5865f2]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f2f3f5] truncate">
                  {activityTitle ||
                    (activityType === 'listen' ? 'Mendengarkan Musik' : 'Bermain Game')}
                </div>
                {activitySubtitle && (
                  <div className="text-[11px] text-[#b5bac1] truncate">{activitySubtitle}</div>
                )}
                {activityExtra && (
                  <div className="text-[10px] text-[#80848e] truncate">{activityExtra}</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Custom Roles */}
        {customRoles.length > 0 && (
          <div className="border-t border-white/[0.06] pt-3 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">
              Role Kustom
            </div>
            <div className="flex flex-wrap gap-1.5">
              {customRoles.map((r, idx) => (
                <div
                  key={`${r.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 bg-[#1e1f22] border border-white/[0.06] px-2 py-0.5 rounded-md"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="text-[11px] font-medium text-[#dbdee1]">{r.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
