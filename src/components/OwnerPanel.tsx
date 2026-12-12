import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  Ban,
  CheckCircle2,
  Globe,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { isOwnerUser, OWNER_EMAIL } from '../lib/firebase';
import {
  addEmailBan,
  addIpBan,
  fetchOwnerBans,
  fetchVisitorLogs,
  removeEmailBan,
  removeIpBan,
  saveAppSourceConfig,
} from '../lib/storage';
import type {
  BanEntry,
  ProviderHealth,
  ProviderSelection,
  VisitorLogEntry,
} from '../types';

interface OwnerPanelProps {
  user: User;
  onSourceUpdated: () => void;
}

export const OwnerPanel: React.FC<OwnerPanelProps> = ({ user, onSourceUpdated }) => {
  if (!isOwnerUser(user)) {
    return null;
  }

  const [subTab, setSubTab] = useState<'api' | 'visitors' | 'bans'>('api');
  const [loading, setLoading] = useState(true);
  const [providers, setProviders] = useState<ProviderHealth[]>([]);
  const [activeProvider, setActiveProvider] = useState<ProviderSelection>('auto');
  const [customApiUrl, setCustomApiUrl] = useState('');
  const [savingSource, setSavingSource] = useState(false);

  const [visitors, setVisitors] = useState<VisitorLogEntry[]>([]);
  const [emailBans, setEmailBans] = useState<BanEntry[]>([]);
  const [ipBans, setIpBans] = useState<BanEntry[]>([]);

  const [banType, setBanType] = useState<'email' | 'ip'>('email');
  const [banTarget, setBanTarget] = useState('');
  const [banReason, setBanReason] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOwnerData = useCallback(async () => {
    if (!isOwnerUser(user)) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await user.getIdToken();
      const [overviewRes, logs, bans] = await Promise.all([
        fetch('/api/admin/overview', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetchVisitorLogs(user),
        fetchOwnerBans(user),
      ]);

      if (!overviewRes.ok) {
        throw new Error('Verifikasi server Owner gagal.');
      }

      const overview = await overviewRes.json();
      setProviders(overview.providers || []);
      if (overview.sourceConfig) {
        setActiveProvider(overview.sourceConfig.activeProvider || 'auto');
        setCustomApiUrl(overview.sourceConfig.customApiUrl || '');
      }
      setVisitors(logs);
      setEmailBans(bans.emails);
      setIpBans(bans.ips);

      // Keep server ban state synchronized with Firestore
      await fetch('/api/admin/bans/sync', {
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
      setErrorMsg(err?.message || 'Gagal memuat data panel Owner.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadOwnerData();
  }, [loadOwnerData]);

  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSource(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/source', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ activeProvider, customApiUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengganti sumber API.');
      }
      await saveAppSourceConfig(user, activeProvider, customApiUrl);
      setStatusMsg(
        `Sumber API global berhasil diubah ke "${activeProvider.toUpperCase()}". Seluruh aplikasi otomatis diperbarui.`
      );
      onSourceUpdated();
      await loadOwnerData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan konfigurasi API.');
    } finally {
      setSavingSource(false);
    }
  };

  const handleBan = async (kind: 'email' | 'ip', targetVal: string, reasonVal: string) => {
    const clean = targetVal.trim();
    if (!clean) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/bans', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ kind, target: clean }),
      });
      const body = await res.json();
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
      setErrorMsg(err?.message || 'Gagal memproses blokir.');
    }
  };

  const handleUnban = async (kind: 'email' | 'ip', targetVal: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const token = await user.getIdToken();
      await fetch('/api/admin/bans', {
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
      setErrorMsg(err?.message || 'Gagal mencabut blokir.');
    }
  };

  const bannedEmailSet = new Set(emailBans.map((b) => b.target.toLowerCase()));
  const bannedIpSet = new Set(ipBans.map((b) => b.target));

  return (
    <section className="max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-rose-500 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Ruang Kendali Eksklusif Owner</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">
            Panel Owner JST Readers
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Login terverifikasi sebagai {OWNER_EMAIL}. Pengaturan di halaman ini terkunci di sisi server & Firestore.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOwnerData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] text-xs font-semibold hover:border-zinc-400 transition-colors self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'api', label: 'Sumber API & Kesehatan', icon: Server },
          { id: 'visitors', label: `Catatan Pengunjung (${visitors.length})`, icon: Users },
          {
            id: 'bans',
            label: `Daftar Blokir (${emailBans.length + ipBans.length})`,
            icon: Ban,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as 'api' | 'visitors' | 'bans')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-rose-600 text-white'
                  : 'bg-white dark:bg-[#14141A] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-500 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: API SWITCHER & MULTI-PROVIDER HEALTH */}
      {subTab === 'api' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveSource}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-5 space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-rose-500" />
                <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
                  Pengalih Sumber API Global
                </h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Ubah sumber utama untuk seluruh pembaca. Pembaca tidak dapat melihat atau mengganti sumber ini.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Sumber Aktif Seluruh Aplikasi
                </label>
                <select
                  value={activeProvider}
                  onChange={(e) =>
                    setActiveProvider(e.target.value as ProviderSelection)
                  }
                  className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium"
                >
                  <option value="auto">Auto Multi-Feedback (Rekomendasi)</option>
                  <option value="komiku">Komiku</option>
                  <option value="mangadex">MangaDex ID</option>
                  <option value="shinigami">Shinigami</option>
                  <option value="aquareader">AquaReader</option>
                  <option value="custom">API Kustom Eksternal (URL Sendiri)</option>
                </select>
              </div>

              {activeProvider === 'custom' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Base URL API Kustom
                  </label>
                  <input
                    type="url"
                    required
                    value={customApiUrl}
                    onChange={(e) => setCustomApiUrl(e.target.value)}
                    placeholder="https://api-komik-anda.example.com"
                    className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={savingSource}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              {savingSource
                ? 'Menyimpan...'
                : 'Simpan & Terapkan ke Seluruh Aplikasi'}
            </button>
          </form>

          {/* Provider Health Table (Owner-Only) */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-rose-500" />
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
                Kesehatan Sumber Multi-Provider
              </h2>
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="py-3 flex items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {p.name}
                    </p>
                    {p.lastError && (
                      <p className="text-zinc-500 truncate max-w-md">{p.lastError}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono shrink-0">
                    {p.latencyMs !== null && (
                      <span className="text-zinc-400">{p.latencyMs}ms</span>
                    )}
                    <span
                      className={
                        p.status === 'healthy'
                          ? 'text-emerald-500 font-semibold'
                          : p.status === 'degraded'
                          ? 'text-amber-500 font-semibold'
                          : 'text-rose-500 font-semibold'
                      }
                    >
                      {p.status === 'healthy'
                        ? 'Aktif'
                        : p.status === 'degraded'
                        ? 'Pemulihan'
                        : 'Cooldown'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VISITOR AUDIT LOGS */}
      {subTab === 'visitors' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] overflow-hidden">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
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
                <thead className="bg-zinc-100 dark:bg-zinc-900/60 text-zinc-500 dark:text-zinc-400 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Alamat IP</th>
                    <th className="px-4 py-3">Waktu Kunjungan</th>
                    <th className="px-4 py-3 text-right">Aksi Blokir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {visitors.map((v) => {
                    const isSelf = v.email.toLowerCase() === OWNER_EMAIL;
                    const emailBanned = bannedEmailSet.has(v.email.toLowerCase());
                    const ipBanned = bannedIpSet.has(v.ip);
                    return (
                      <tr key={v.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/30">
                        <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                          {v.email}
                          {isSelf && (
                            <span className="ml-2 text-[10px] font-mono text-rose-500">
                              (Owner)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-600 dark:text-zinc-300">
                          {v.ip}
                        </td>
                        <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          {new Date(v.visitedAtMs).toLocaleString('id-ID')}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                disabled={emailBanned}
                                onClick={() =>
                                  handleBan(
                                    'email',
                                    v.email,
                                    'Diblokir dari catatan pengunjung'
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 disabled:opacity-40 font-medium transition-colors"
                              >
                                {emailBanned ? 'Email Diblokir' : 'Ban Email'}
                              </button>
                              <button
                                type="button"
                                disabled={ipBanned || v.ip === 'unknown'}
                                onClick={() =>
                                  handleBan(
                                    'ip',
                                    v.ip,
                                    'IP diblokir dari catatan pengunjung'
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-amber-500/40 text-amber-500 hover:bg-amber-500/10 disabled:opacity-40 font-medium transition-colors"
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

      {/* TAB 3: BAN MANAGEMENT (EMAIL/GMAIL & IP) */}
      {subTab === 'bans' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleBan(banType, banTarget, banReason);
            }}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
              Tambah Blokir Baru (Email / IP)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={banType}
                onChange={(e) => setBanType(e.target.value as 'email' | 'ip')}
                className="h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium"
              >
                <option value="email">Blokir Email / Gmail</option>
                <option value="ip">Blokir Alamat IP</option>
              </select>

              <input
                type="text"
                required
                value={banTarget}
                onChange={(e) => setBanTarget(e.target.value)}
                placeholder={
                  banType === 'email' ? 'contoh@gmail.com' : '192.168.1.1'
                }
                className="h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs focus:outline-none focus:border-rose-500"
              />

              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Alasan blokir (opsional)"
                className="h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs focus:outline-none focus:border-rose-500"
              />
            </div>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
            >
              Terapkan Blokir
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Email Bans List */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-white">
                Email / Gmail Diblokir ({emailBans.length})
              </h3>
              {emailBans.length === 0 ? (
                <p className="text-xs text-zinc-500">Belum ada email diblokir.</p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {emailBans.map((b) => (
                    <div
                      key={b.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {b.target}
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate">{b.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnban('email', b.target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-emerald-500 hover:bg-emerald-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cabut</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* IP Bans List */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141A] p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-white">
                Alamat IP Diblokir ({ipBans.length})
              </h3>
              {ipBans.length === 0 ? (
                <p className="text-xs text-zinc-500">Belum ada IP diblokir.</p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {ipBans.map((b) => (
                    <div
                      key={b.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {b.target}
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate">{b.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnban('ip', b.target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-emerald-500 hover:bg-emerald-500/10 shrink-0"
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
