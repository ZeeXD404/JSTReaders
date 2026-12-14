import fs from 'fs';
import path from 'path';

interface RuntimeBanState {
  bannedEmails: string[];
  bannedIps: string[];
}

const IS_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const DATA_DIR = IS_VERCEL
  ? path.join('/tmp', 'jst-readers-data')
  : path.resolve(process.cwd(), 'server', 'data');
const STATE_FILE = path.join(DATA_DIR, 'runtime-state.json');

const DEFAULT_STATE: RuntimeBanState = {
  bannedEmails: [],
  bannedIps: [],
};

let state: RuntimeBanState = loadStateFromDisk();

function loadStateFromDisk(): RuntimeBanState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<RuntimeBanState>;
      return {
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
  return { ...DEFAULT_STATE };
}

function persistState(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error('Failed to persist runtime ban state:', err);
  }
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
