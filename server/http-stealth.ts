import dns from 'dns';
import net from 'net';
import { promisify } from 'util';

const lookupAll = promisify(dns.lookup);

export interface BrowserProfile {
  id: string;
  userAgent: string;
  secChUa: string;
  secChUaMobile: string;
  secChUaPlatform: string;
  acceptLanguage: string;
}

export const BROWSER_PROFILES: BrowserProfile[] = [
  {
    id: 'chrome-win-133',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
    secChUa: '"Not(A:Brand";v="99", "Google Chrome";v="133", "Chromium";v="133"',
    secChUaMobile: '?0',
    secChUaPlatform: '"Windows"',
    acceptLanguage: 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  },
  {
    id: 'chrome-mac-132',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
    secChUa: '"Not A(Brand";v="24", "Chromium";v="132", "Google Chrome";v="132"',
    secChUaMobile: '?0',
    secChUaPlatform: '"macOS"',
    acceptLanguage: 'en-US,en;q=0.9,id;q=0.8',
  },
  {
    id: 'edge-win-133',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36 Edg/133.0.0.0',
    secChUa: '"Not(A:Brand";v="99", "Microsoft Edge";v="133", "Chromium";v="133"',
    secChUaMobile: '?0',
    secChUaPlatform: '"Windows"',
    acceptLanguage: 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  },
  {
    id: 'chrome-android-133',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.6943.89 Mobile Safari/537.36',
    secChUa: '"Not(A:Brand";v="99", "Google Chrome";v="133", "Chromium";v="133"',
    secChUaMobile: '?1',
    secChUaPlatform: '"Android"',
    acceptLanguage: 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  },
];

let profileCursor = 0;

export function pickStealthProfile(preferDesktop = false): BrowserProfile {
  const pool = preferDesktop
    ? BROWSER_PROFILES.filter((p) => p.secChUaMobile === '?0')
    : BROWSER_PROFILES;
  const idx = profileCursor % pool.length;
  profileCursor = (profileCursor + 1) % 10000;
  return pool[idx];
}

export function buildBrowserHtmlHeaders(
  targetUrl: string,
  options?: {
    profile?: BrowserProfile;
    referer?: string;
    preferDesktop?: boolean;
    acceptLanguage?: string;
  }
): Record<string, string> {
  const profile = options?.profile ?? pickStealthProfile(options?.preferDesktop ?? false);
  const headers: Record<string, string> = {
    'User-Agent': profile.userAgent,
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': options?.acceptLanguage || profile.acceptLanguage,
    'Sec-CH-UA': profile.secChUa,
    'Sec-CH-UA-Mobile': profile.secChUaMobile,
    'Sec-CH-UA-Platform': profile.secChUaPlatform,
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': options?.referer ? 'cross-site' : 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
    'Cache-Control': 'max-age=0',
  };
  if (options?.referer) {
    headers.Referer = options.referer;
  } else {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'https:') {
        headers.Referer = 'https://www.google.com/';
        headers['Sec-Fetch-Site'] = 'cross-site';
      }
    } catch {
      // ignore
    }
  }
  return headers;
}

export function buildBrowserJsonHeaders(
  targetUrl: string,
  options?: {
    profile?: BrowserProfile;
    referer?: string;
    acceptLanguage?: string;
  }
): Record<string, string> {
  const profile = options?.profile ?? pickStealthProfile(false);
  const headers: Record<string, string> = {
    'User-Agent': profile.userAgent,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': options?.acceptLanguage || profile.acceptLanguage,
    'Sec-CH-UA': profile.secChUa,
    'Sec-CH-UA-Mobile': profile.secChUaMobile,
    'Sec-CH-UA-Platform': profile.secChUaPlatform,
  };
  if (options?.referer) {
    headers.Referer = options.referer;
  } else {
    try {
      const parsed = new URL(targetUrl);
      headers.Referer = `${parsed.origin}/`;
    } catch {
      // ignore
    }
  }
  return headers;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

export async function resolvePublicDomain(domain: string): Promise<string | null> {
  try {
    const records = await lookupAll(domain, { all: true });
    if (!Array.isArray(records) || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return null;
      }
    }
    return records[0].address;
  } catch {
    return null;
  }
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    if (/^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
      return false;
    }
    const m172 = host.match(/^172\.(\d+)\./);
    if (m172) {
      const oct = parseInt(m172[1], 10);
      if (oct >= 16 && oct <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

const SAFE_RASTER_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

export function normalizeSafeRasterImageMime(rawContentType: string): string | null {
  const mime = rawContentType.split(';')[0]?.trim().toLowerCase() || '';
  if (mime === 'application/octet-stream') return 'image/jpeg';
  if (SAFE_RASTER_IMAGE_MIMES.has(mime)) return mime === 'image/jpg' ? 'image/jpeg' : mime;
  return null;
}
