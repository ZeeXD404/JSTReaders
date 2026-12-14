import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BookOpen,
  LogOut,
  QrCode,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JstLogo } from './components/JstLogo';
import { NativeAuthBridge } from './components/NativeAuthBridge';
import { OwnerPanel } from './components/OwnerPanel';
import { SplashScreen } from './components/SplashScreen';
import { ComicReaderPanel } from './components/community/ComicReaderPanel';
import FrameStoreQrisPanel from './components/community/FrameStoreQrisPanel';
import LuxuryAvatarFrame from './components/community/LuxuryAvatarFrame';
import ProfileEditorPanel from './components/community/ProfileEditorPanel';
import {
  auth,
  initNativeAuthDeepLinkListener,
  isOwnerUser,
  signOutUser,
  testConnection,
} from './lib/firebase';
import { checkMyEmailBan, recordVisitorLog } from './lib/storage';
import {
  ensureUserAccountAndProfile,
  isMuteActive,
  subscribeAchievementBadges,
  subscribeAllMutedUsers,
  subscribeAllUserBadges,
  subscribeBannedUids,
  subscribeModerators,
  subscribeMyBanStatus,
  subscribeMyMuteStatus,
  subscribeMyProfile,
  subscribeTeamAdmins,
  subscribeWatchedEpisodes,
  type MutedUserRecord,
  type PublicProfile,
  type WatchedEpisodeRecord,
} from './services/communityService';
import type { AchievementBadgeRecord } from './shared/achievementBadges';
import { calculateCultivationProgress, type PaidFrameId } from './shared/cultivationSystem';
import type { NavTab } from './types';

function MainApp() {
  const [showSplash, setShowSplash] = useState(true);
  const [splashReady, setSplashReady] = useState(false);
  const [splashStatus, setSplashStatus] = useState('Menyiapkan layanan JST Readers...');

  const [activeTab, setActiveTab] = useState<NavTab>('comics');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [checkingSession, setCheckingSession] = useState(false);
  const [sessionAllowed, setSessionAllowed] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [nativeAuthError, setNativeAuthError] = useState<string | null>(null);
  const [sessionReloadNonce, setSessionReloadNonce] = useState(0);

  // Community & Reader Firestore States
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [watchedEpisodes, setWatchedEpisodes] = useState<WatchedEpisodeRecord[]>([]);
  const [allBadges, setAllBadges] = useState<AchievementBadgeRecord[]>([]);
  const [userBadgesMap, setUserBadgesMap] = useState<Record<string, string[]>>({});
  const [mutedUsersMap, setMutedUsersMap] = useState<Record<string, MutedUserRecord>>({});
  const [teamAdminUids, setTeamAdminUids] = useState<Set<string>>(new Set());
  const [moderatorUids, setModeratorUids] = useState<Set<string>>(new Set());
  const [bannedUids, setBannedUids] = useState<Set<string>>(new Set());
  const [preselectedFrameId, setPreselectedFrameId] = useState<PaidFrameId | null>(null);

  const loggedUidRef = useRef<string | null>(null);

  const isOwner = useMemo(() => isOwnerUser(user), [user]);
  const isTeamAdmin = useMemo(
    () => Boolean(user && teamAdminUids.has(user.uid)),
    [user, teamAdminUids]
  );
  const isMod = useMemo(
    () => Boolean(user && moderatorUids.has(user.uid)),
    [user, moderatorUids]
  );
  const isMyMuted = useMemo(() => {
    if (!user || isOwner) return false;
    return isMuteActive(mutedUsersMap[user.uid]);
  }, [user, isOwner, mutedUsersMap]);

  const watchedEpisodeKeys = useMemo(() => {
    const s = new Set<string>();
    for (const item of watchedEpisodes) {
      if (item.episodeKey) s.add(item.episodeKey);
    }
    return s;
  }, [watchedEpisodes]);

  // Ensure dark theme on root document for OwnCord / JSTReaders surface
  useEffect(() => {
    document.documentElement.classList.add('dark');
    return initNativeAuthDeepLinkListener((msg) => {
      console.error('Native Google auth deep-link error:', msg);
      setNativeAuthError(msg);
    });
  }, []);

  // Boot check & Firebase Auth listener
  useEffect(() => {
    let mounted = true;
    let unsubProfile: (() => void) | null = null;
    let unsubWatched: (() => void) | null = null;
    let unsubBadges: (() => void) | null = null;
    let unsubUserBadges: (() => void) | null = null;
    let unsubMutes: (() => void) | null = null;
    let unsubTeamAdmins: (() => void) | null = null;
    let unsubMods: (() => void) | null = null;
    let unsubBans: (() => void) | null = null;

    const cleanupSubs = () => {
      unsubProfile?.();
      unsubWatched?.();
      unsubBadges?.();
      unsubUserBadges?.();
      unsubMutes?.();
      unsubTeamAdmins?.();
      unsubMods?.();
      unsubBans?.();
      unsubProfile = null;
      unsubWatched = null;
      unsubBadges = null;
      unsubUserBadges = null;
      unsubMutes = null;
      unsubTeamAdmins = null;
      unsubMods = null;
      unsubBans = null;
    };

    const initBoot = async () => {
      setSplashStatus('Memeriksa koneksi database...');
      await testConnection();
      if (!mounted) return;
      setSplashStatus('Menunggu autentikasi...');
      setSplashReady(true);
    };

    void initBoot();

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!mounted) return;
      cleanupSubs();
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUser.emailVerified) {
        setSessionAllowed(false);
        setBanReason(null);
        setMyProfile(null);
        setWatchedEpisodes([]);
        loggedUidRef.current = null;
        return;
      }

      setCheckingSession(true);
      try {
        const token = await nextUser.getIdToken();
        if (!mounted) return;

        const ownerSession = isOwnerUser(nextUser);
        const visitUrl = Capacitor.isNativePlatform()
          ? 'https://jst-readers.vercel.app/api/session/visit'
          : '/api/session/visit';
        const [visitResRaw, emailBan] = await Promise.all([
          fetch(visitUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
          }).catch(() => null),
          nextUser.email && !ownerSession
            ? checkMyEmailBan(nextUser.email).catch(() => null)
            : Promise.resolve(null),
        ]);

        const visitData = visitResRaw
          ? await visitResRaw.json().catch(() => ({}))
          : {};

        if (
          !ownerSession &&
          (emailBan || (visitResRaw?.status === 403 && visitData?.banned === true))
        ) {
          if (mounted) {
            setBanReason(
              emailBan?.reason ||
                visitData?.reason ||
                'Akses akun atau alamat IP Anda telah diblokir oleh pengelola.'
            );
            setSessionAllowed(false);
            setCheckingSession(false);
          }
          return;
        }

        if (loggedUidRef.current !== nextUser.uid) {
          loggedUidRef.current = nextUser.uid;
          recordVisitorLog(nextUser, visitData.ip || 'unknown').catch(console.error);
        }

        const profile = await ensureUserAccountAndProfile(nextUser);
        if (!mounted) return;
        setMyProfile(profile);
        setBanReason(null);
        setSessionAllowed(true);

        // Subscribe real-time community state
        unsubProfile = subscribeMyProfile(nextUser.uid, (p) => {
          if (mounted && p) setMyProfile(p);
        });
        unsubWatched = subscribeWatchedEpisodes(nextUser.uid, (rows) => {
          if (mounted) setWatchedEpisodes(rows);
        });
        unsubBadges = subscribeAchievementBadges((badges) => {
          if (mounted) setAllBadges(badges);
        });
        unsubUserBadges = subscribeAllUserBadges((map) => {
          if (mounted) setUserBadgesMap(map);
        });
        unsubTeamAdmins = subscribeTeamAdmins((list) => {
          if (mounted) setTeamAdminUids(new Set(list.map((a) => a.uid)));
        });
        unsubMods = subscribeModerators((list) => {
          if (mounted) setModeratorUids(new Set(list.map((m) => m.uid)));
        });
        if (isOwnerUser(nextUser)) {
          unsubMutes = subscribeAllMutedUsers((list) => {
            if (!mounted) return;
            const nextMap: Record<string, MutedUserRecord> = {};
            for (const m of list) nextMap[m.uid] = m;
            setMutedUsersMap(nextMap);
          });
          unsubBans = subscribeBannedUids((uids) => {
            if (mounted) setBannedUids(uids);
          });
        } else {
          unsubMutes = subscribeMyMuteStatus(nextUser.uid, (mute) => {
            if (!mounted) return;
            setMutedUsersMap(mute ? { [nextUser.uid]: mute } : {});
          });
          unsubBans = subscribeMyBanStatus(nextUser.uid, (isBanned, reason) => {
            if (!mounted) return;
            if (isBanned) {
              setBanReason(reason || 'Akun Anda telah diblokir oleh Owner JST Readers.');
              setSessionAllowed(false);
            }
          });
        }
      } catch (err) {
        console.error('Session initialization error:', err);
      } finally {
        if (mounted) {
          setCheckingSession(false);
        }
      }
    });

    return () => {
      mounted = false;
      cleanupSubs();
      unsubscribe();
    };
  }, [sessionReloadNonce]);

  useEffect(() => {
    if (activeTab === 'owner' && !isOwner) {
      setActiveTab('comics');
    }
  }, [activeTab, isOwner]);

  // 1. Always show SplashScreen first on app launch
  if (showSplash) {
    return (
      <SplashScreen
        ready={splashReady && authReady}
        statusLabel={splashStatus}
        onFinish={() => setShowSplash(false)}
      />
    );
  }

  // 2. Mandatory Login Gate (Google or Email) + Ban Check before accessing app
  if (!user || !user.emailVerified || !sessionAllowed || banReason || !myProfile) {
    return (
      <AuthGate
        user={user}
        banReason={banReason}
        externalError={nativeAuthError}
        checkingSession={checkingSession}
        onUserVerified={() => setSessionReloadNonce((n) => n + 1)}
      />
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#111214] text-[#f2f3f5]">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#14151a]/95 backdrop-blur-md border-b border-white/[0.08] shrink-0">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-full flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('comics')}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-lg cursor-pointer"
          >
            <JstLogo size="sm" />
          </button>

          <nav className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            {[
              { id: 'comics', label: 'Komik', icon: BookOpen },
              { id: 'profile', label: 'Profil & Bingkai', icon: UserIcon },
              { id: 'store', label: 'Toko QRIS', icon: QrCode },
              ...(isOwner
                ? [{ id: 'owner', label: 'Panel Owner', icon: ShieldCheck }]
                : []),
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as NavTab)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="hidden sm:inline-flex items-center gap-2 pr-3 pl-1.5 py-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] transition-colors cursor-pointer"
              title="Buka Profil & Bingkai"
            >
              <LuxuryAvatarFrame
                avatarUrl={myProfile.avatarUrl}
                username={myProfile.username}
                frameId={myProfile.equippedFrame}
                size="sm"
                isDaoSovereign={myProfile.isDaoSovereign}
              />
              <div className="text-left min-w-0 max-w-[110px]">
                <p className="text-xs font-bold text-white truncate leading-tight">
                  {myProfile.username}
                </p>
                <p className="text-[10px] font-mono text-emerald-400 leading-tight">
                  Lv.{calculateCultivationProgress(myProfile.exp, myProfile.isDaoSovereign).level}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              title="Keluar Akun"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 flex flex-col">
        {activeTab === 'comics' && (
          <div className="flex-1 min-h-0 flex flex-col h-[calc(100dvh-4rem)]">
            <ComicReaderPanel
              profile={myProfile}
              isMuted={isMyMuted}
              isVerifiedAdmin={isOwner}
              isOwnerAdmin={isOwner}
              isStaff={isOwner || isTeamAdmin || isMod}
              canStartParty={false}
              groups={[]}
              watchedEpisodes={watchedEpisodes}
              watchedEpisodeKeys={watchedEpisodeKeys}
              onStartReadingPartyInGroup={async () => {}}
              onOpenProfile={() => setActiveTab('profile')}
              onOpenStore={() => setActiveTab('store')}
              onOpenOwnerPanel={isOwner ? () => setActiveTab('owner') : undefined}
              onSignOut={() => void signOutUser()}
              skipSplash={true}
            />
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
            <ProfileEditorPanel
              myProfile={myProfile}
              isVerifiedAdmin={isOwner}
              isVerifiedTeamAdmin={isTeamAdmin}
              isVerifiedModerator={isMod}
              teamAdminUids={teamAdminUids}
              moderatorUids={moderatorUids}
              bannedUids={bannedUids}
              allBadges={allBadges}
              userBadgesMap={userBadgesMap}
              mutedUsersMap={mutedUsersMap}
              onOpenFrameStore={(frameId) => {
                setPreselectedFrameId(frameId || null);
                setActiveTab('store');
              }}
            />
          </div>
        )}

        {activeTab === 'store' && (
          <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
            <FrameStoreQrisPanel
              myProfile={myProfile}
              isVerifiedAdmin={isOwner}
              preselectedFrameId={preselectedFrameId}
              onClearPreselected={() => setPreselectedFrameId(null)}
            />
          </div>
        )}

        {activeTab === 'owner' && isOwner && (
          <OwnerPanel
            user={user}
            moderatorUids={moderatorUids}
            bannedUids={bannedUids}
            allBadges={allBadges}
            userBadgesMap={userBadgesMap}
            mutedUsersMap={mutedUsersMap}
          />
        )}
      </main>
    </div>
  );
}

export function App() {
  const isNativeAuthBridge =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('native_google_auth') === '1';

  return (
    <ErrorBoundary>
      {isNativeAuthBridge ? <NativeAuthBridge /> : <MainApp />}
    </ErrorBoundary>
  );
}

export default App;
