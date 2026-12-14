export type LegacyFrameId =
  | 'celestial_crimson'
  | 'imperial_dragon'
  | 'void_nebula'
  | 'phoenix_inferno'
  | 'immortal_jade';

export type DcCategoryKey =
  | 'vip_chibi'
  | 'anime'
  | 'cyberpunk'
  | 'scifi'
  | 'fantasy'
  | 'lunar'
  | 'elemental'
  | 'cozy'
  | 'valorant'
  | 'spring'
  | 'cosmic'
  | 'gyoko';

export const DC_FRAME_CATEGORIES: { key: DcCategoryKey; prefix: number; label: string }[] = [
  { key: 'vip_chibi', prefix: 12, label: 'VIP Chibi Anime' },
  { key: 'anime', prefix: 1, label: 'Anime & Ekspresi' },
  { key: 'cyberpunk', prefix: 2, label: 'Cyberpunk' },
  { key: 'scifi', prefix: 3, label: 'Sci-Fi & Audio' },
  { key: 'fantasy', prefix: 4, label: 'Fantasi & Sihir' },
  { key: 'lunar', prefix: 5, label: 'Naga & Imlek' },
  { key: 'elemental', prefix: 6, label: 'Elemen Alam' },
  { key: 'cozy', prefix: 7, label: 'Cozy & Lofi' },
  { key: 'valorant', prefix: 8, label: 'Taktis & Agent' },
  { key: 'spring', prefix: 9, label: 'Bunga & Alam' },
  { key: 'cosmic', prefix: 10, label: 'Kosmik & Galaksi' },
  { key: 'gyoko', prefix: 11, label: 'Gyoko' }
];

export const DC_DECORATION_FILENAMES = [
  '1_Angry.png',
  '1_cat-ears.png',
  '1_dismay.png',
  '1_heartbloom.png',
  '1_In-Love.png',
  '1_in-tears.png',
  '1_ki-energy.png',
  '1_Radiating-Energy.png',
  '1_rage.png',
  '1_Shocked.png',
  '1_Soul-Leaving-Body.png',
  '1_Starry-Eyed.png',
  '1_Sweat-Drops.png',
  '2_Cybernetic.png',
  '2_Digital Sunrise.png',
  '2_Glitch.png',
  '2_Implant.png',
  '3_DISXCORE Headset.png',
  '3_Futuristic UI.png',
  '3_Smoke.png',
  '4_Defensive Shield.png',
  '4_Fairy Sprites.png',
  '4_Flaming Sword.png',
  '4_GLowing Runes.png',
  '4_Magical Potion.png',
  '4_Skull Medallion.png',
  '4_Treasure and Key.png',
  "4_Wizard's Staff.png",
  "5_Dragon's Smile.png",
  '5_Fan Fluorish.png',
  '5_Firecrackers.png',
  '5_Koi Pond.png',
  '5_Lucky Envelopes.png',
  '5_Lunar Lanterns.png',
  '6_Air.png',
  '6_Balance.png',
  '6_Earth.png',
  '6_Fire.png',
  '6_Lightning.png',
  '6_Water.png',
  '7_Chromawave.png',
  '7_Cozy-Cat.png',
  '7_Cozy-Headphones.png',
  '7_Doodling.png',
  '7_Oasis.png',
  '7_Rainy-Mood.png',
  '8_a-hint-of-clove.png',
  '8_blade-storm.png',
  '8_frag-out.png',
  '8_omens-cowl.png',
  '8_reynas-leer.png',
  '9_butterflies.png',
  '9_dandelion-duo.png',
  '9_honeyblossom.png',
  '9_hug-the-rainbow.png',
  '9_strawberry-vine.png',
  '9_the-petal-pack.png',
  '10_Astronaut-Helmet.png',
  '10_Black-Hole.png',
  '10_Constellations.png',
  '10_Solar-Orbit.png',
  '10_Stardust.png',
  '10_UFO.png',
  '11_Gyoko-Green.png',
  '11_Gyoko-Pink.png'
] as const;

export const VIP_CHIBI_FRAME_DEFS = [
  {
    id: 'vip_chibi_neko_sakura',
    name: 'Miyu · Heartbloom',
    characterName: 'Miyu',
    subtitle: 'Anime Chibi Miyu + Bingkai Discord Heartbloom · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/miyu.webp',
    frameAssetUrl: '/assets/dc-decorations/1_heartbloom.png',
    primaryHex: '#f472b6',
    secondaryHex: '#fbcfe8',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_kitsune_flame',
    name: 'Hu Tao · Flaming Sword',
    characterName: 'Hu Tao',
    subtitle: 'Anime Chibi Hu Tao + Bingkai Discord Flaming Sword · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/hu-tao.webp',
    frameAssetUrl: '/assets/dc-decorations/4_Flaming%20Sword.png',
    primaryHex: '#ef4444',
    secondaryHex: '#fde047',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_cyber_hacker',
    name: 'March 7th · Cyber Glitch',
    characterName: 'March 7th',
    subtitle: 'Anime Chibi March 7th + Bingkai Discord Glitch · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/march-7th.webp',
    frameAssetUrl: '/assets/dc-decorations/2_Glitch.png',
    primaryHex: '#06b6d4',
    secondaryHex: '#f472b6',
    effect: 'prism'
  },
  {
    id: 'vip_chibi_maid_star',
    name: 'Pina · Cat Ears Maid',
    characterName: 'Pina',
    subtitle: 'Anime Chibi Pina + Bingkai Discord Cat Ears · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/pina.webp',
    frameAssetUrl: '/assets/dc-decorations/1_cat-ears.png',
    primaryHex: '#a855f7',
    secondaryHex: '#f9a8d4',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_samurai_moon',
    name: 'Ayaka · Sakura Petals',
    characterName: 'Kamisato Ayaka',
    subtitle: 'Anime Chibi Ayaka + Bingkai Discord Petal Pack · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/ayaka.webp',
    frameAssetUrl: '/assets/dc-decorations/9_the-petal-pack.png',
    primaryHex: '#60a5fa',
    secondaryHex: '#fbcfe8',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_dragon_emperor',
    name: 'Yura · Koi Pond',
    characterName: 'Yura',
    subtitle: 'Anime Chibi Yura + Bingkai Discord Koi Pond · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/yura.webp',
    frameAssetUrl: '/assets/dc-decorations/5_Koi%20Pond.png',
    primaryHex: '#38bdf8',
    secondaryHex: '#fde047',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_angel_seraph',
    name: 'Lumi · Fairy Sprites',
    characterName: 'Lumi',
    subtitle: 'Anime Chibi Lumi + Bingkai Discord Fairy Sprites · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/lumi.webp',
    frameAssetUrl: '/assets/dc-decorations/4_Fairy%20Sprites.png',
    primaryHex: '#34d399',
    secondaryHex: '#fef08a',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_devil_imp',
    name: 'Raiden · Lightning',
    characterName: 'Raiden Shogun',
    subtitle: 'Anime Chibi Raiden + Bingkai Discord Lightning · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/raiden.webp',
    frameAssetUrl: '/assets/dc-decorations/6_Lightning.png',
    primaryHex: '#a855f7',
    secondaryHex: '#e879f9',
    effect: 'pulse'
  },
  {
    id: 'vip_chibi_mage_arcane',
    name: 'Codi · Glowing Runes',
    characterName: 'Codi',
    subtitle: 'Anime Chibi Codi + Bingkai Discord Glowing Runes · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/codi.webp',
    frameAssetUrl: '/assets/dc-decorations/4_GLowing%20Runes.png',
    primaryHex: '#8b5cf6',
    secondaryHex: '#2dd4bf',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_idol_neon',
    name: 'Karina · Gyoko Pink',
    characterName: 'Karina',
    subtitle: 'Anime Chibi Karina + Bingkai Discord Gyoko Pink · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/karina.webp',
    frameAssetUrl: '/assets/dc-decorations/11_Gyoko-Pink.png',
    primaryHex: '#ec4899',
    secondaryHex: '#fda4af',
    effect: 'prism'
  },
  {
    id: 'vip_chibi_shinobi_shadow',
    name: 'Klee · Ki Energy',
    characterName: 'Klee',
    subtitle: 'Anime Chibi Klee + Bingkai Discord Ki Energy · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/klee.webp',
    frameAssetUrl: '/assets/dc-decorations/1_ki-energy.png',
    primaryHex: '#f97316',
    secondaryHex: '#fde047',
    effect: 'pulse'
  },
  {
    id: 'vip_chibi_astronaut_cosmo',
    name: 'Furina · Solar Orbit',
    characterName: 'Furina',
    subtitle: 'Anime Chibi Furina + Bingkai Discord Solar Orbit · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/furina.webp',
    frameAssetUrl: '/assets/dc-decorations/10_Solar-Orbit.png',
    primaryHex: '#38bdf8',
    secondaryHex: '#818cf8',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_vampire_noble',
    name: 'Anya · Starry Eyed',
    characterName: 'Anya Forger',
    subtitle: 'Anime Chibi Anya + Bingkai Discord Starry Eyed · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/anya.webp',
    frameAssetUrl: '/assets/dc-decorations/1_Starry-Eyed.png',
    primaryHex: '#fb7185',
    secondaryHex: '#fde047',
    effect: 'prism'
  },
  {
    id: 'vip_chibi_frost_yuki',
    name: 'Ganyu · Constellations',
    characterName: 'Ganyu',
    subtitle: 'Anime Chibi Ganyu + Bingkai Discord Constellations · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/ganyu.webp',
    frameAssetUrl: '/assets/dc-decorations/10_Constellations.png',
    primaryHex: '#67e8f9',
    secondaryHex: '#c4b5fd',
    effect: 'aura'
  },
  {
    id: 'vip_chibi_dao_lotus',
    name: 'Dekomori · Radiating Energy',
    characterName: 'Dekomori',
    subtitle: 'Anime Chibi Dekomori + Bingkai Discord Radiating Energy · Trial 50 Hari',
    chibiAssetUrl: '/assets/vip-chibi/dekomori.webp',
    frameAssetUrl: '/assets/dc-decorations/1_Radiating-Energy.png',
    primaryHex: '#f59e0b',
    secondaryHex: '#fef08a',
    effect: 'pulse'
  }
] as const;

export type VipChibiFrameId = (typeof VIP_CHIBI_FRAME_DEFS)[number]['id'];
export type AnimatedFrameId = 'none' | 'dao_supreme' | LegacyFrameId | `dc_${string}` | VipChibiFrameId;
export type PaidFrameId = Exclude<AnimatedFrameId, 'none' | 'dao_supreme'>;

export interface ProfileFrameCatalogItem {
  id: AnimatedFrameId;
  name: string;
  subtitle: string;
  category: DcCategoryKey | 'sovereign';
  categoryLabel: string;
  assetFileName?: string;
  assetUrl?: string;
  priceIdr: number;
  exclusiveOwner?: boolean;
  isVip?: boolean;
  trialDays?: number;
  chibiMeta?: (typeof VIP_CHIBI_FRAME_DEFS)[number];
  rarityLabel: string;
}

export const OWNER_DAO_EMAIL = 'zencrimson18@gmail.com';
export const FRAME_PRICE_IDR = 15000;
export const VIP_FRAME_PRICE_IDR = 20000;
export const VIP_BUNDLE_PRICE_IDR = 35000;
export const VIP_TRIAL_DAYS = 50;
export const VIP_BUNDLE_TRIAL_DAYS = 30;
export const VIP_BUNDLE_ITEM_ID = 'vip_bundle_30d';
export const EXP_PER_CHAT_MESSAGE = 25;
export const EXP_PER_ANIME_EPISODE = 100;
export const MAX_CHAT_VISIBLE_LIMIT = 50;
export const MAX_GROUP_CALL_PARTICIPANTS = 5;
export const QRIS_MERCHANT_IMAGE_PATH = '/assets/aistudio/1796741381532_ab1c28ac.png';

function toFrameIdFromFilename(fileName: string): `dc_${string}` {
  const base = fileName.replace(/\.png$/i, '');
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `dc_${slug}`;
}

function toDisplayNameFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.png$/i, '');
  const withoutPrefix = withoutExt.replace(/^\d+_/, '');
  return withoutPrefix
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function encodeDecorationAssetUrl(fileName: string): string {
  return `/assets/dc-decorations/${encodeURIComponent(fileName).replace(/'/g, '%27')}`;
}

const VIP_CHIBI_CATALOG_ITEMS: ProfileFrameCatalogItem[] = VIP_CHIBI_FRAME_DEFS.map((meta) => ({
  id: meta.id,
  name: meta.name,
  subtitle: meta.subtitle,
  category: 'vip_chibi',
  categoryLabel: 'VIP Chibi Anime',
  priceIdr: VIP_FRAME_PRICE_IDR,
  isVip: true,
  trialDays: VIP_TRIAL_DAYS,
  chibiMeta: meta,
  rarityLabel: 'VIP Chibi 50 Hari · Rp 20.000'
}));

const DC_CATALOG_ITEMS: ProfileFrameCatalogItem[] = DC_DECORATION_FILENAMES.map((fileName) => {
  const prefixMatch = /^(\d+)_/.exec(fileName);
  const prefixNum = prefixMatch ? Number(prefixMatch[1]) : 1;
  const catMeta =
    DC_FRAME_CATEGORIES.find((c) => c.prefix === prefixNum) || DC_FRAME_CATEGORIES[1];
  return {
    id: toFrameIdFromFilename(fileName),
    name: toDisplayNameFromFilename(fileName),
    subtitle: `Koleksi ${catMeta.label} · Animated APNG`,
    category: catMeta.key,
    categoryLabel: catMeta.label,
    assetFileName: fileName,
    assetUrl: encodeDecorationAssetUrl(fileName),
    priceIdr: FRAME_PRICE_IDR,
    rarityLabel: `${catMeta.label} · Rp 15.000`
  };
});

export const VIP_CHIBI_FRAME_IDS: VipChibiFrameId[] = VIP_CHIBI_FRAME_DEFS.map((d) => d.id);

export const PROFILE_FRAMES_CATALOG: ProfileFrameCatalogItem[] = [
  ...VIP_CHIBI_CATALOG_ITEMS,
  ...DC_CATALOG_ITEMS,
  {
    id: 'dao_supreme',
    name: 'DAO SURGAWI — Lotus Takhta Langit',
    subtitle: 'Mahkota ilahi khusus Pemilik JST Framework Level 99999 DAO SURGAWI',
    category: 'sovereign',
    categoryLabel: 'Eksklusif DAO SURGAWI',
    priceIdr: 0,
    exclusiveOwner: true,
    rarityLabel: 'Eksklusif DAO SURGAWI'
  }
];

export const PAID_FRAME_IDS: PaidFrameId[] = [
  ...VIP_CHIBI_CATALOG_ITEMS.map((item) => item.id as PaidFrameId),
  ...DC_CATALOG_ITEMS.map((item) => item.id as PaidFrameId)
];

export const ALL_OWNER_FRAMES: AnimatedFrameId[] = [
  'none',
  'dao_supreme',
  ...PAID_FRAME_IDS
];

const FRAME_ASSET_MAP = new Map<string, ProfileFrameCatalogItem>(
  PROFILE_FRAMES_CATALOG.map((item) => [item.id, item])
);

export function getFrameCatalogItem(frameId: string | undefined | null): ProfileFrameCatalogItem | undefined {
  if (!frameId) return undefined;
  return FRAME_ASSET_MAP.get(frameId);
}

export function isVipChibiFrameId(frameId: string | undefined | null): frameId is VipChibiFrameId {
  return typeof frameId === 'string' && frameId.startsWith('vip_chibi_');
}

const LEGACY_FRAME_IDS: string[] = [
  'none',
  'dao_supreme',
  'celestial_crimson',
  'imperial_dragon',
  'void_nebula',
  'phoenix_inferno',
  'immortal_jade'
];

export function isValidFrameId(val: unknown): val is AnimatedFrameId {
  if (typeof val !== 'string' || val.length === 0 || val.length > 64) return false;
  if (LEGACY_FRAME_IDS.includes(val)) return true;
  return FRAME_ASSET_MAP.has(val);
}

export interface CultivationProgress {
  level: number;
  realmName: string;
  realmBadgeHex: string;
  currentExp: number;
  expIntoLevel: number;
  expNeededForNextLevel: number;
  progressPercent: number;
  isDaoSovereign: boolean;
}

/**
 * EXP needed to step from level L -> L + 1.
 * Scales progressively steeper at higher cultivation realms.
 */
export function getExpRequiredForStep(level: number): number {
  const safeLevel = Math.max(1, Math.min(100, Math.floor(level)));
  return 50 + Math.floor(25 * Math.pow(safeLevel, 1.35));
}

/**
 * Total cumulative EXP required to reach a target level (1..100).
 */
export function getTotalExpForLevel(targetLevel: number): number {
  const safeTarget = Math.max(1, Math.min(100, Math.floor(targetLevel)));
  let total = 0;
  for (let lvl = 1; lvl < safeTarget; lvl += 1) {
    total += getExpRequiredForStep(lvl);
  }
  return total;
}

export function getRealmForLevel(level: number, isDaoSovereign = false): {
  realmName: string;
  realmBadgeHex: string;
} {
  if (isDaoSovereign || level >= 99999) {
    return { realmName: 'DAO SURGAWI', realmBadgeHex: '#fde047' };
  }
  if (level <= 10) {
    return { realmName: 'Alam Pembangunan Fondasi', realmBadgeHex: '#94a3b8' };
  }
  if (level <= 20) {
    return { realmName: 'Alam Inti Emas', realmBadgeHex: '#fbbf24' };
  }
  if (level <= 30) {
    return { realmName: 'Alam Jiwa Baru Lahir', realmBadgeHex: '#38bdf8' };
  }
  if (level <= 40) {
    return { realmName: 'Alam Zenith', realmBadgeHex: '#2dd4bf' };
  }
  if (level <= 50) {
    return { realmName: 'Alam Quasi-Saint', realmBadgeHex: '#a78bfa' };
  }
  if (level <= 59) {
    return { realmName: 'Puncak Quasi-Saint', realmBadgeHex: '#c084fc' };
  }
  if (level <= 70) {
    return { realmName: 'Alam Saint', realmBadgeHex: '#f472b6' };
  }
  if (level <= 80) {
    return { realmName: 'Alam Saint King', realmBadgeHex: '#fb7185' };
  }
  if (level <= 90) {
    return { realmName: 'Immortal King', realmBadgeHex: '#fb923c' };
  }
  if (level <= 95) {
    return { realmName: 'HALF STEP IMMORTAL EMPEROR', realmBadgeHex: '#f97316' };
  }
  if (level === 96) {
    return { realmName: 'Puncak Half Step Immortal Emperor', realmBadgeHex: '#ef4444' };
  }
  return { realmName: 'IMMORTAL EMPEROR VENERABLE', realmBadgeHex: '#dc2626' };
}

export function calculateCultivationProgress(
  totalExpInput: number,
  isDaoSovereign = false
): CultivationProgress {
  const safeExp = Math.max(0, Math.floor(Number.isFinite(totalExpInput) ? totalExpInput : 0));

  if (isDaoSovereign) {
    return {
      level: 99999,
      realmName: 'DAO SURGAWI',
      realmBadgeHex: '#fde047',
      currentExp: safeExp,
      expIntoLevel: safeExp,
      expNeededForNextLevel: 0,
      progressPercent: 100,
      isDaoSovereign: true
    };
  }

  let level = 1;
  let remainingExp = safeExp;
  while (level < 100) {
    const stepCost = getExpRequiredForStep(level);
    if (remainingExp < stepCost) {
      const realm = getRealmForLevel(level, false);
      return {
        level,
        realmName: realm.realmName,
        realmBadgeHex: realm.realmBadgeHex,
        currentExp: safeExp,
        expIntoLevel: remainingExp,
        expNeededForNextLevel: stepCost,
        progressPercent: Math.min(100, Math.round((remainingExp / stepCost) * 100)),
        isDaoSovereign: false
      };
    }
    remainingExp -= stepCost;
    level += 1;
  }

  const maxRealm = getRealmForLevel(100, false);
  return {
    level: 100,
    realmName: maxRealm.realmName,
    realmBadgeHex: maxRealm.realmBadgeHex,
    currentExp: safeExp,
    expIntoLevel: remainingExp,
    expNeededForNextLevel: 0,
    progressPercent: 100,
    isDaoSovereign: false
  };
}

export const CULTIVATION_REALMS_OVERVIEW = [
  { range: 'Lv. 1 – 10', name: 'Alam Pembangunan Fondasi', color: '#94a3b8' },
  { range: 'Lv. 11 – 20', name: 'Alam Inti Emas', color: '#fbbf24' },
  { range: 'Lv. 21 – 30', name: 'Alam Jiwa Baru Lahir', color: '#38bdf8' },
  { range: 'Lv. 31 – 40', name: 'Alam Zenith', color: '#2dd4bf' },
  { range: 'Lv. 41 – 50', name: 'Alam Quasi-Saint', color: '#a78bfa' },
  { range: 'Lv. 51 – 59', name: 'Puncak Quasi-Saint', color: '#c084fc' },
  { range: 'Lv. 60 – 70', name: 'Alam Saint', color: '#f472b6' },
  { range: 'Lv. 71 – 80', name: 'Alam Saint King', color: '#fb7185' },
  { range: 'Lv. 81 – 90', name: 'Immortal King', color: '#fb923c' },
  { range: 'Lv. 91 – 95', name: 'HALF STEP IMMORTAL EMPEROR', color: '#f97316' },
  { range: 'Lv. 96', name: 'Puncak Half Step Immortal Emperor', color: '#ef4444' },
  { range: 'Lv. 97 – 100', name: 'IMMORTAL EMPEROR VENERABLE', color: '#dc2626' },
  { range: 'Lv. 99999', name: 'DAO SURGAWI (Eksklusif)', color: '#fde047' }
];

export interface RealmMilestoneOption {
  realmName: string;
  minLevel: number;
  maxLevel: number;
  expForMinLevel: number;
  color: string;
}

export function getSelectableRealmMilestones(): RealmMilestoneOption[] {
  const tiers: Array<{ realmName: string; minLevel: number; maxLevel: number; color: string }> = [
    { realmName: 'Alam Pembangunan Fondasi', minLevel: 1, maxLevel: 10, color: '#94a3b8' },
    { realmName: 'Alam Inti Emas', minLevel: 11, maxLevel: 20, color: '#fbbf24' },
    { realmName: 'Alam Jiwa Baru Lahir', minLevel: 21, maxLevel: 30, color: '#38bdf8' },
    { realmName: 'Alam Zenith', minLevel: 31, maxLevel: 40, color: '#2dd4bf' },
    { realmName: 'Alam Quasi-Saint', minLevel: 41, maxLevel: 50, color: '#a78bfa' },
    { realmName: 'Puncak Quasi-Saint', minLevel: 51, maxLevel: 59, color: '#c084fc' },
    { realmName: 'Alam Saint', minLevel: 60, maxLevel: 70, color: '#f472b6' },
    { realmName: 'Alam Saint King', minLevel: 71, maxLevel: 80, color: '#fb7185' },
    { realmName: 'Immortal King', minLevel: 81, maxLevel: 90, color: '#fb923c' },
    { realmName: 'HALF STEP IMMORTAL EMPEROR', minLevel: 91, maxLevel: 95, color: '#f97316' },
    { realmName: 'Puncak Half Step Immortal Emperor', minLevel: 96, maxLevel: 96, color: '#ef4444' },
    { realmName: 'IMMORTAL EMPEROR VENERABLE', minLevel: 97, maxLevel: 100, color: '#dc2626' }
  ];
  return tiers.map((t) => ({
    ...t,
    expForMinLevel: getTotalExpForLevel(t.minLevel)
  }));
}
