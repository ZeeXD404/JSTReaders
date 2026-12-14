import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = String(error?.message || '').trim();
    const looksSensitive =
      raw.startsWith('{') ||
      raw.includes('authInfo') ||
      raw.includes('permission-denied') ||
      raw.includes('PERMISSION_DENIED') ||
      raw.length > 180;
    return {
      hasError: true,
      message: looksSensitive || !raw
        ? 'Terjadi kendala saat memproses data aplikasi. Silakan muat ulang halaman.'
        : raw,
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0B0F] text-[#F4F4F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-[#14141A] p-6 space-y-4">
            <h1 className="text-xl font-bold font-display text-white">
              Terjadi Gangguan Aplikasi
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Aplikasi mengalami kendala saat memproses data. Silakan muat ulang halaman untuk memulihkan sesi baca Anda.
            </p>
            <div className="text-xs text-rose-300 bg-zinc-950/70 border border-zinc-800 rounded-lg p-3 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors"
            >
              Muat Ulang JST Readers
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
