import React, { useEffect, useState } from 'react';
import { GoogleAuthProvider } from 'firebase/auth';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import {
  NATIVE_DEEP_LINK_SCHEME,
  signInWithGooglePopupForBridge,
} from '../lib/firebase';
import { JstLogo } from './JstLogo';

export const NativeAuthBridge: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deepLinkUrl, setDeepLinkUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!deepLinkUrl) return;
    const clearTimer = window.setTimeout(() => setDeepLinkUrl(null), 90_000);
    const onVisibilityChange = () => {
      if (document.hidden) {
        window.setTimeout(() => setDeepLinkUrl(null), 4000);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearTimeout(clearTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [deepLinkUrl]);

  const handleStartGoogleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await signInWithGooglePopupForBridge();
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken || '';
      const accessToken = cred?.accessToken || '';

      if (!idToken && !accessToken) {
        throw new Error('Token Google OAuth tidak ditemukan dari hasil login.');
      }

      const params = new URLSearchParams();
      if (idToken) params.set('idToken', idToken);
      if (accessToken) params.set('accessToken', accessToken);

      const targetUrl = `${NATIVE_DEEP_LINK_SCHEME}://auth#${params.toString()}`;
      setDeepLinkUrl(targetUrl);
      window.location.replace(targetUrl);
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code.includes('popup-closed-by-user')) {
        setError('Pemilihan akun Google dibatalkan. Ketuk tombol di bawah untuk mencoba lagi.');
      } else if (code.includes('popup-blocked')) {
        setError('Popup diblokir oleh browser. Izinkan popup lalu ketuk tombol di bawah lagi.');
      } else {
        setError('Gagal menyelesaikan login Google. Silakan coba lagi.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0B0B0F] text-zinc-100 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <JstLogo size="xl" subtitle="Autentikasi Google Aplikasi Android" />
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#14141A] p-6 sm:p-7 space-y-5 shadow-2xl text-center">
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-bold text-white">
              Masuk ke Aplikasi JST Readers
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Pilih akun Google Anda di browser aman ini. Setelah berhasil, Anda akan otomatis
              diarahkan kembali ke aplikasi APK JST Readers.
            </p>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-400 flex items-start gap-2 text-left">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {deepLinkUrl ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-300">
                Login berhasil! Mengembalikan Anda ke aplikasi JST Readers...
              </div>
              <a
                href={deepLinkUrl}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Buka Aplikasi JST Readers</span>
              </a>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartGoogleLogin}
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
              <span>{busy ? 'Menunggu Google...' : 'Pilih Akun Google'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
