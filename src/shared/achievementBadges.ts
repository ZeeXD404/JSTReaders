export type BadgeAnimationStyle =
  | 'glitch'
  | 'neon'
  | 'explosion'
  | 'holo'
  | 'terminal'
  | 'royal'
  | 'prism'
  | 'matrix'
  | 'aurora'
  | 'cybergrid'
  | 'flame';

export type BadgeIconKey =
  | 'crown'
  | 'shield'
  | 'star'
  | 'flame'
  | 'bolt'
  | 'trophy'
  | 'code'
  | 'bug'
  | 'eye'
  | 'gem'
  | 'rocket'
  | 'sword'
  | 'heart'
  | 'medal'
  | 'skull'
  | 'terminal'
  | 'music'
  | 'headphones'
  | 'sparkles'
  | 'dragon'
  | 'lightning'
  | 'lock'
  | 'globe'
  | 'cpu';

export type BadgeShape = 'rounded' | 'shield' | 'cyber' | 'ribbon' | 'hex';
export type BadgeGlowLevel = 'soft' | 'medium' | 'intense';
export type BadgeAnimationSpeed = 'slow' | 'normal' | 'fast';

export interface AchievementBadgeRecord {
  id: string;
  name: string;
  subtitle: string;
  style: BadgeAnimationStyle;
  icon: BadgeIconKey;
  shape?: BadgeShape;
  glowLevel?: BadgeGlowLevel;
  primaryColor: string;
  secondaryColor: string;
  bgColor: string;
  textColor: string;
  speed: BadgeAnimationSpeed;
  createdByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserBadgesRecord {
  uid: string;
  badgeIds: string[];
  updatedByUid: string;
  updatedAtMs: number;
}

export const BADGE_STYLE_OPTIONS: Array<{
  key: BadgeAnimationStyle;
  label: string;
  hint: string;
}> = [
  { key: 'glitch', label: 'Cyberpunk Glitch', hint: 'RGB split & garis scan laser' },
  { key: 'neon', label: 'Neon Sign', hint: 'Cahaya neon berkedip halus' },
  { key: 'explosion', label: 'Burst Flare', hint: 'Pancaran energi & partikel kilau' },
  { key: 'holo', label: 'Holographic', hint: 'Kilau diagonal metalik modern' },
  { key: 'terminal', label: 'GitHub Terminal', hint: 'Plakat kode gelap & kursor aktif' },
  { key: 'royal', label: 'Royal Crest', hint: 'Bingkai emas & berlian sudut' },
  { key: 'prism', label: 'Prism Spectrum', hint: 'Gradasi spektrum pelangi bergerak' },
  { key: 'matrix', label: 'Matrix Rain', hint: 'Hujan biner kode digital vertikal' },
  { key: 'aurora', label: 'Aurora Wave', hint: 'Gelombang cahaya kutub lembut' },
  { key: 'cybergrid', label: 'Cyber HUD', hint: 'Garis target & radar sudut futuristik' },
  { key: 'flame', label: 'Inferno Ember', hint: 'Bara api & gelombang panas aktif' }
];

export const BADGE_SHAPE_OPTIONS: Array<{ key: BadgeShape; label: string }> = [
  { key: 'rounded', label: 'Klasik Membulat' },
  { key: 'cyber', label: 'Cyber Chamfer' },
  { key: 'ribbon', label: 'Banner Pita' },
  { key: 'shield', label: 'Pelat Perisai' },
  { key: 'hex', label: 'Heksagonal' }
];

export const BADGE_GLOW_OPTIONS: Array<{ key: BadgeGlowLevel; label: string }> = [
  { key: 'soft', label: 'Halus' },
  { key: 'medium', label: 'Standar' },
  { key: 'intense', label: 'Maksimal' }
];

export const BADGE_ICON_OPTIONS: Array<{ key: BadgeIconKey; label: string }> = [
  { key: 'crown', label: 'Mahkota' },
  { key: 'shield', label: 'Perisai' },
  { key: 'star', label: 'Bintang' },
  { key: 'flame', label: 'Api' },
  { key: 'bolt', label: 'Petir' },
  { key: 'trophy', label: 'Trofi' },
  { key: 'code', label: 'Kode' },
  { key: 'bug', label: 'Bug Hunter' },
  { key: 'eye', label: 'OSINT Eye' },
  { key: 'gem', label: 'Permata' },
  { key: 'rocket', label: 'Roket' },
  { key: 'sword', label: 'Pedang' },
  { key: 'heart', label: 'Hati' },
  { key: 'medal', label: 'Medali' },
  { key: 'skull', label: 'Tengkorak' },
  { key: 'terminal', label: 'Terminal' },
  { key: 'music', label: 'Musik' },
  { key: 'headphones', label: 'Headphone' },
  { key: 'sparkles', label: 'Kilau VIP' },
  { key: 'dragon', label: 'Naga Langit' },
  { key: 'lightning', label: 'Kilat Turbo' },
  { key: 'lock', label: 'Vault Security' },
  { key: 'globe', label: 'Jaringan Dunia' },
  { key: 'cpu', label: 'Chip Inti' }
];

export const BADGE_SPEED_OPTIONS: Array<{ key: BadgeAnimationSpeed; label: string; factor: number }> = [
  { key: 'slow', label: 'Lambat', factor: 1.55 },
  { key: 'normal', label: 'Normal', factor: 1 },
  { key: 'fast', label: 'Cepat', factor: 0.6 }
];

export const BADGE_PRESET_TEMPLATES: Array<{
  label: string;
  name: string;
  subtitle: string;
  style: BadgeAnimationStyle;
  icon: BadgeIconKey;
  shape: BadgeShape;
  glowLevel: BadgeGlowLevel;
  primaryColor: string;
  secondaryColor: string;
  bgColor: string;
  textColor: string;
  speed: BadgeAnimationSpeed;
}> = [
  {
    label: 'Bug Hunter (Glitch)',
    name: 'BUG HUNTER',
    subtitle: 'Penemu Celah Kritis JST',
    style: 'glitch',
    icon: 'bug',
    shape: 'cyber',
    glowLevel: 'medium',
    primaryColor: '#00f0ff',
    secondaryColor: '#ff2a6d',
    bgColor: '#0d1117',
    textColor: '#f8fafc',
    speed: 'normal'
  },
  {
    label: 'Neon Elite (Neon)',
    name: 'NEON ELITE',
    subtitle: 'Anggota Terverifikasi',
    style: 'neon',
    icon: 'bolt',
    shape: 'rounded',
    glowLevel: 'intense',
    primaryColor: '#5865f2',
    secondaryColor: '#a855f7',
    bgColor: '#0f1016',
    textColor: '#ffffff',
    speed: 'normal'
  },
  {
    label: 'Zero-Day (Flame)',
    name: 'ZERO-DAY',
    subtitle: 'Riset Keamanan Tingkat Tinggi',
    style: 'flame',
    icon: 'flame',
    shape: 'shield',
    glowLevel: 'intense',
    primaryColor: '#ff6b35',
    secondaryColor: '#ffd166',
    bgColor: '#160d0b',
    textColor: '#fff7ed',
    speed: 'fast'
  },
  {
    label: 'OSINT Master (Holo)',
    name: 'OSINT MASTER',
    subtitle: 'Analis Investigasi Unggulan',
    style: 'holo',
    icon: 'eye',
    shape: 'hex',
    glowLevel: 'medium',
    primaryColor: '#38bdf8',
    secondaryColor: '#34d399',
    bgColor: '#0c1520',
    textColor: '#f0f9ff',
    speed: 'normal'
  },
  {
    label: 'Netrunner Matrix (Matrix)',
    name: 'CYBER BREAKER',
    subtitle: 'Operasi Jaringan Rahasia',
    style: 'matrix',
    icon: 'cpu',
    shape: 'cyber',
    glowLevel: 'medium',
    primaryColor: '#22c55e',
    secondaryColor: '#4ade80',
    bgColor: '#061209',
    textColor: '#dcfce7',
    speed: 'fast'
  },
  {
    label: 'Aurora Prism (Prism)',
    name: 'STARLIGHT VIP',
    subtitle: 'Kolektor Bingkai Chibi Eksklusif',
    style: 'prism',
    icon: 'sparkles',
    shape: 'ribbon',
    glowLevel: 'intense',
    primaryColor: '#ec4899',
    secondaryColor: '#38bdf8',
    bgColor: '#130c1c',
    textColor: '#fdf4ff',
    speed: 'normal'
  },
  {
    label: 'Celestial Dragon (Aurora)',
    name: 'DRAGON KING',
    subtitle: 'Penakluk Ranah Kultivasi',
    style: 'aurora',
    icon: 'dragon',
    shape: 'shield',
    glowLevel: 'medium',
    primaryColor: '#10b981',
    secondaryColor: '#fbbf24',
    bgColor: '#091512',
    textColor: '#ecfdf5',
    speed: 'normal'
  },
  {
    label: 'Cyber HUD Sentinel (HUD)',
    name: 'SENTINEL HUD',
    subtitle: 'Sistem Keamanan Lapis Inti',
    style: 'cybergrid',
    icon: 'lock',
    shape: 'cyber',
    glowLevel: 'medium',
    primaryColor: '#38bdf8',
    secondaryColor: '#f43f5e',
    bgColor: '#0b1019',
    textColor: '#f8fafc',
    speed: 'normal'
  }
];

/** Built-in automatic badge displayed on any user listed in /moderators/{uid} */
export const SYSTEM_MODERATOR_BADGE: AchievementBadgeRecord = {
  id: 'sys_moderator',
  name: 'MODERATOR',
  subtitle: 'Penjaga Resmi JST Room Chat',
  style: 'neon',
  icon: 'shield',
  shape: 'rounded',
  glowLevel: 'medium',
  primaryColor: '#23a55a',
  secondaryColor: '#38bdf8',
  bgColor: '#0b1612',
  textColor: '#ecfdf5',
  speed: 'normal',
  createdByUid: 'system',
  createdAtMs: 0,
  updatedAtMs: 0
};

/** Built-in automatic badge displayed on Administrator JakartaSecTeam (/team_admins/{uid}) */
export const SYSTEM_TEAM_ADMIN_BADGE: AchievementBadgeRecord = {
  id: 'sys_team_admin',
  name: 'ADMIN JST',
  subtitle: 'Administrator JakartaSecTeam',
  style: 'cybergrid',
  icon: 'lock',
  shape: 'cyber',
  glowLevel: 'intense',
  primaryColor: '#38bdf8',
  secondaryColor: '#6366f1',
  bgColor: '#0b1220',
  textColor: '#f0f9ff',
  speed: 'normal',
  createdByUid: 'system',
  createdAtMs: 0,
  updatedAtMs: 0
};

/** Built-in automatic badge displayed on Owner Admin (DAO SURGAWI) */
export const SYSTEM_OWNER_BADGE: AchievementBadgeRecord = {
  id: 'sys_owner_dao',
  name: 'DAO SURGAWI',
  subtitle: 'PEMILIK JST FRAMEWORK',
  style: 'royal',
  icon: 'crown',
  shape: 'shield',
  glowLevel: 'intense',
  primaryColor: '#f59e0b',
  secondaryColor: '#ef4444',
  bgColor: '#1a1108',
  textColor: '#fef3c7',
  speed: 'normal',
  createdByUid: 'system',
  createdAtMs: 0,
  updatedAtMs: 0
};

/** Built-in VIP Achievement Badge included in Paket VIP 1 Bulan bundle & admin gifting */
export const SYSTEM_VIP_BADGE: AchievementBadgeRecord = {
  id: 'sys_vip_patron',
  name: 'VIP CHIBI',
  subtitle: 'Anggota Resmi Paket VIP JST',
  style: 'prism',
  icon: 'sparkles',
  shape: 'ribbon',
  glowLevel: 'intense',
  primaryColor: '#f472b6',
  secondaryColor: '#fde047',
  bgColor: '#190e1b',
  textColor: '#fdf2f8',
  speed: 'normal',
  createdByUid: 'system',
  createdAtMs: 0,
  updatedAtMs: 0
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return fallback;
}

export function isValidBadgeStyle(raw: unknown): raw is BadgeAnimationStyle {
  return BADGE_STYLE_OPTIONS.some((opt) => opt.key === raw);
}

export function isValidBadgeIcon(raw: unknown): raw is BadgeIconKey {
  return BADGE_ICON_OPTIONS.some((opt) => opt.key === raw);
}

export function isValidBadgeShape(raw: unknown): raw is BadgeShape {
  return BADGE_SHAPE_OPTIONS.some((opt) => opt.key === raw);
}

export function isValidBadgeGlowLevel(raw: unknown): raw is BadgeGlowLevel {
  return BADGE_GLOW_OPTIONS.some((opt) => opt.key === raw);
}

export function isValidBadgeSpeed(raw: unknown): raw is BadgeAnimationSpeed {
  return raw === 'slow' || raw === 'normal' || raw === 'fast';
}

/** OwnCord Profile Banner Accent Themes (stored safely inside existing equippedNameplate field) */
export interface OwnCordProfileTheme {
  id: string;
  label: string;
  bannerGradient: string;
  accentHex: string;
  surfaceTint: string;
}

export const OWNCORD_PROFILE_THEMES: OwnCordProfileTheme[] = [
  {
    id: 'oc_blurple',
    label: 'OwnCord Blurple',
    bannerGradient: 'linear-gradient(135deg, #5865f2 0%, #3b44a8 55%, #1e1f22 100%)',
    accentHex: '#5865f2',
    surfaceTint: '#111214'
  },
  {
    id: 'oc_obsidian',
    label: 'Obsidian Dark',
    bannerGradient: 'linear-gradient(135deg, #313338 0%, #1e1f22 60%, #0e0f11 100%)',
    accentHex: '#80848e',
    surfaceTint: '#111214'
  },
  {
    id: 'oc_crimson',
    label: 'JST Crimson',
    bannerGradient: 'linear-gradient(135deg, #dc2626 0%, #7f1d1d 55%, #141114 100%)',
    accentHex: '#ef4444',
    surfaceTint: '#151012'
  },
  {
    id: 'oc_emerald',
    label: 'Sentinel Emerald',
    bannerGradient: 'linear-gradient(135deg, #23a55a 0%, #0f5132 55%, #111514 100%)',
    accentHex: '#23a55a',
    surfaceTint: '#0f1412'
  },
  {
    id: 'oc_amber',
    label: 'Sovereign Gold',
    bannerGradient: 'linear-gradient(135deg, #f59e0b 0%, #b45309 55%, #17130d 100%)',
    accentHex: '#f59e0b',
    surfaceTint: '#16130e'
  },
  {
    id: 'oc_cyan',
    label: 'Cyber Slate',
    bannerGradient: 'linear-gradient(135deg, #0284c7 0%, #1e3a5f 55%, #101419 100%)',
    accentHex: '#38bdf8',
    surfaceTint: '#0f1318'
  },
  {
    id: 'oc_plum',
    label: 'Midnight Plum',
    bannerGradient: 'linear-gradient(135deg, #9333ea 0%, #4c1d95 55%, #141019 100%)',
    accentHex: '#a855f7',
    surfaceTint: '#131018'
  },
  {
    id: 'oc_rose',
    label: 'Sakura Night',
    bannerGradient: 'linear-gradient(135deg, #e11d48 0%, #831843 55%, #161015 100%)',
    accentHex: '#f43f5e',
    surfaceTint: '#161014'
  }
];

export function resolveOwnCordProfileTheme(
  rawId?: string,
  isDaoSovereign = false
): OwnCordProfileTheme {
  const found = OWNCORD_PROFILE_THEMES.find((t) => t.id === rawId);
  if (found) return found;
  return isDaoSovereign ? OWNCORD_PROFILE_THEMES[4] : OWNCORD_PROFILE_THEMES[0];
}
