import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  refreshAuthUser,
  registerWithEmail,
  resendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import { JstLogo } from './JstLogo';

interface AuthGateProps {
  user: User | null;
  banReason: string | null;
  externalError?: string | null;
  checkingSession: boolean;
  onUserVerified: () => void;
}

function mapFirebaseAuthError(err: any): string {
  const code = String(err?.code || '');
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Email atau kata sandi salah. Periksa kembali data Anda.';
  }
  if (code.includes('email-already-in-use')) {
    return 'Email ini sudah terdaftar. Silakan masuk menggunakan tab Masuk Email.';
  }
  if (code.includes('weak-password')) {
    return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
  }
  if (code.includes('invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (code.includes('popup-closed-by-user')) {
    return 'Login Google dibatalkan sebelum selesai.';
  }
  if (code.includes('popup-blocked')) {
    return 'Popup browser diblokir. Izinkan popup untuk melanjutkan login Google.';
  }
  if (code.includes('too-many-requests')) {
    return 'Terlalu banyak percobaan login. Tunggu sebentar lalu coba lagi.';
  }
  return err?.message || 'Gagal melakukan autentikasi.';
}

export const AuthGate: React.FC<AuthGateProps> = ({
  user,
  banReason,
  externalError,
  checkingSession,
  onUserVerified,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // 1. Blocked / Banned Screen
  if (banReason) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0B0F] text-zinc-100 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#14141A] p-7 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-rose-600/15 text-rose-500 flex items-center justify-center mx-auto">
            <Ban className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-white">
              Akses Aplikasi Diblokir
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">{banReason}</p>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => signOutUser()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar dari Akun</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 2. Unverified Email Screen
  if (user && !user.emailVerified) {
    const handleCheckVerified = async () => {
      setBusy(true);
      setError(null);
      try {
        const updated = await refreshAuthUser();
        if (updated?.emailVerified) {
          onUserVerified();
        } else {
          setInfoMsg('Email belum terverifikasi. Cek kotak masuk atau folder spam Anda.');
        }
      } catch (err: any) {
        setError(mapFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const handleResend = async () => {
      setBusy(true);
      setError(null);
      try {
        await resendVerificationEmail();
        setInfoMsg(`Tautan verifikasi baru telah dikirim ke ${user.email}.`);
      } catch (err: any) {
        setError(mapFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0B0F] text-zinc-100 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#14141A] p-7 space-y-5 shadow-2xl">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <Mail className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold text-white">
              Verifikasi Alamat Email
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Kami telah mengirim tautan verifikasi ke{' '}
              <span className="text-white font-medium">{user.email}</span>. Klik tautan
              tersebut sebelum masuk ke aplikasi.
            </p>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-400">
              {infoMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckVerified}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
              <span>Saya Sudah Verifikasi</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleResend}
              className="w-full min-h-[44px] rounded-xl border border-zinc-700 hover:bg-zinc-800 text-xs font-semibold text-zinc-200 transition-colors"
            >
              Kirim Ulang Email Verifikasi
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => signOutUser()}
              className="w-full py-2 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Ganti akun atau keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Session verification spinner while verifying IP/bans right after login
  if (user && checkingSession) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0B0F] text-zinc-100 px-6 gap-4">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-700 border-t-rose-500 animate-spin" />
        <p className="text-sm text-zinc-400">Memverifikasi sesi pembaca...</p>
      </div>
    );
  }

  // 4. Primary Login / Register Gate (Google + Email)
  const handleGoogleLogin = async () => {
    setBusy(true);
    setError(null);
    setInfoMsg(null);
    try {
      await signInWithGoogle();
      if (Capacitor.isNativePlatform()) {
        setInfoMsg(
          'Pilih akun Google di browser aman yang terbuka. Setelah selesai, aplikasi akan otomatis masuk.'
        );
      }
    } catch (err: any) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfoMsg(null);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        if (!displayName.trim()) {
          throw new Error('Nama tampilan wajib diisi untuk akun baru.');
        }
        await registerWithEmail(displayName, email, password);
        setInfoMsg('Akun berhasil dibuat. Periksa email Anda untuk verifikasi.');
      }
    } catch (err: any) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0B0B0F] text-zinc-100 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <JstLogo
            size="xl"
            subtitle="Baca Manhwa, Manhua, Manga Berbahasa Indonesia"
          />
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#14141A] p-6 sm:p-7 space-y-5 shadow-2xl">
          <div className="space-y-1 text-center">
            <h1 className="font-display text-lg font-bold text-white">
              Masuk untuk Mulai Membaca
            </h1>
            <p className="text-xs text-zinc-400">
              Simpan pustaka baca, riwayat chapter, dan komentar Anda.
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full min-h-[46px] flex items-center justify-center gap-3 rounded-xl bg-white hover:bg-zinc-100 text-zinc-900 font-semibold text-sm transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>Masuk dengan Google</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-zinc-800" />
            <span className="shrink mx-3 text-[11px] text-zinc-500 uppercase tracking-wider">
              atau gunakan email
            </span>
            <div className="flex-grow border-t border-zinc-800" />
          </div>

          {/* Email Mode Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'login'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Masuk Email
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'register'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {(error || externalError) && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-400 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error || externalError}</span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-400">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {mode === 'register' && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-400">
                  Nama Tampilan
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Contoh: Raka Pratama"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-800 bg-zinc-900 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-400">
                Alamat Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-800 bg-zinc-900 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-400">
                Kata Sandi
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-800 bg-zinc-900 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {busy
                ? 'Memproses...'
                : mode === 'login'
                ? 'Masuk dengan Email'
                : 'Daftar Akun Baru'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
