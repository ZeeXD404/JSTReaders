import fs from 'fs';
import net from 'net';
import path from 'path';
import type { AppSourceConfig, ProviderSelection } from './types';

interface RuntimeState {
  sourceConfig: AppSourceConfig;
  bannedEmails: string[];
  bannedIps: string[];
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const STATE_FILE = path.join(DATA_DIR, 'runtime-state.json');

const DEFAULT_STATE: RuntimeState = {
  sourceConfig: {
    activeProvider: 'auto',
    customApiUrl: '',
    updatedAt: Date.now(),
    updatedBy: 'system',
  },
  bannedEmails: [],
  bannedIps: [],
};

let state: RuntimeState = loadStateFromDisk();

function loadStateFromDisk(): RuntimeState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<RuntimeState>;
      return {
        sourceConfig: {
          ...DEFAULT_STATE.sourceConfig,
          ...(raw.sourceConfig || {}),
        },
        bannedEmails: Array.isArray(raw.bannedEmails)
          ? raw.bannedEmails.map((e) => String(e).toLowerCase().trim()).filter(Boolean)
          : [],
        bannedIps: Array.isArray(raw.bannedIps)
          ? raw.bannedIps.map((ip) => String(ip).trim()).filter(Boolean)
          : [],
      };
    }
  } catch {
    // fallback to defaults
  }
  return {
    sourceConfig: { ...DEFAULT_STATE.sourceConfig },
    bannedEmails: [],
    bannedIps: [],
  };
}

function persistState(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist runtime state:', err);
  }
}

export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower === '0.0.0.0' ||
    lower === '::1'
  ) {
    return true;
  }

  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }

  if (net.isIPv6(lower)) {
    if (
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    ) {
      return true;
    }
  }

  return false;
}

export function validateExternalApiUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'URL API kustom wajib diisi.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, normalized: '', error: 'URL API harus menggunakan http atau https.' };
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      return { valid: false, normalized: '', error: 'Host privat/lokal tidak diizinkan demi keamanan.' };
    }
    return { valid: true, normalized: parsed.toString().replace(/\/+$/, '') };
  } catch {
    return { valid: false, normalized: '', error: 'Format URL API tidak valid.' };
  }
}

export function getActiveSourceConfig(): AppSourceConfig {
  return { ...state.sourceConfig };
}

export function setActiveSourceConfig(
  activeProvider: ProviderSelection,
  customApiUrl: string,
  updatedBy: string
): AppSourceConfig {
  state.sourceConfig = {
    activeProvider,
    customApiUrl: customApiUrl.trim().replace(/\/+$/, ''),
    updatedAt: Date.now(),
    updatedBy,
  };
  persistState();
  return getActiveSourceConfig();
}

export function isEmailBanned(email?: string | null): boolean {
  if (!email) return false;
  return state.bannedEmails.includes(email.toLowerCase().trim());
}

export function isIpBanned(ip?: string | null): boolean {
  if (!ip) return false;
  const clean = ip.replace(/^::ffff:/, '').trim();
  return state.bannedIps.includes(clean);
}

export function addBannedEmail(email: string): void {
  const norm = email.toLowerCase().trim();
  if (!norm || norm === 'zencrimson18@gmail.com') return;
  if (!state.bannedEmails.includes(norm)) {
    state.bannedEmails.push(norm);
    persistState();
  }
}

export function removeBannedEmail(email: string): void {
  const norm = email.toLowerCase().trim();
  state.bannedEmails = state.bannedEmails.filter((e) => e !== norm);
  persistState();
}

export function addBannedIp(ip: string): void {
  const norm = ip.replace(/^::ffff:/, '').trim();
  if (!norm || norm === 'unknown') return;
  if (!state.bannedIps.includes(norm)) {
    state.bannedIps.push(norm);
    persistState();
  }
}

export function removeBannedIp(ip: string): void {
  const norm = ip.replace(/^::ffff:/, '').trim();
  state.bannedIps = state.bannedIps.filter((i) => i !== norm);
  persistState();
}

export function syncBansSnapshot(emails: string[], ips: string[]): void {
  state.bannedEmails = Array.from(
    new Set(
      emails
        .map((e) => e.toLowerCase().trim())
        .filter((e) => Boolean(e) && e !== 'zencrimson18@gmail.com')
    )
  );
  state.bannedIps = Array.from(
    new Set(ips.map((i) => i.replace(/^::ffff:/, '').trim()).filter(Boolean))
  );
  persistState();
}

export function getBansList(): { emails: string[]; ips: string[] } {
  return {
    emails: [...state.bannedEmails],
    ips: [...state.bannedIps],
  };
}
