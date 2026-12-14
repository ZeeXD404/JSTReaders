import catalogData from './discordNameplatesCatalog.json';

export interface DiscordNameplateItem {
  id: string;
  name: string;
  assetUrl: string;
  posterUrl?: string;
  category: string;
  categoryLabel: string;
  originalFile?: string;
}

export const DISCORD_NAMEPLATE_CATEGORIES = [
  { key: 'all', label: 'Semua (236)' },
  { key: 'gaming_cyber', label: 'Gaming & Cyber' },
  { key: 'cute_anime', label: 'Cute & Anime' },
  { key: 'nature_elements', label: 'Nature & Elements' },
  { key: 'fantasy_magic', label: 'Fantasy & Magic' },
  { key: 'zodiac', label: 'Zodiac & Stars' },
  { key: 'countries', label: 'Flags & Nations' },
  { key: 'special', label: 'Special Discord Shop' }
] as const;

export const DISCORD_NAMEPLATES_CATALOG: DiscordNameplateItem[] =
  catalogData as DiscordNameplateItem[];

const NAMEPLATES_MAP = new Map<string, DiscordNameplateItem>(
  DISCORD_NAMEPLATES_CATALOG.map((item) => [item.id, item])
);

export function getNameplateItem(id?: string | null): DiscordNameplateItem | undefined {
  if (!id || id === 'none') return undefined;
  return NAMEPLATES_MAP.get(id);
}

export function isValidNameplateId(id?: unknown): boolean {
  if (typeof id !== 'string') return false;
  if (id === 'none') return true;
  return NAMEPLATES_MAP.has(id);
}

export function getNameplateCssGradient(category: string, id: string): { bg: string; border: string; glow: string } {
  switch (category) {
    case 'gaming_cyber':
      return {
        bg: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 40%, #0f172a 100%)',
        border: 'border-cyan-500/40',
        glow: 'shadow-[0_0_20px_rgba(6,182,212,0.25)]'
      };
    case 'cute_anime':
      return {
        bg: 'linear-gradient(135deg, #831843 0%, #500724 40%, #1e1b4b 100%)',
        border: 'border-pink-500/40',
        glow: 'shadow-[0_0_20px_rgba(236,72,153,0.25)]'
      };
    case 'nature_elements':
      return {
        bg: 'linear-gradient(135deg, #064e3b 0%, #022c22 40%, #0f172a 100%)',
        border: 'border-emerald-500/40',
        glow: 'shadow-[0_0_20px_rgba(16,185,129,0.25)]'
      };
    case 'fantasy_magic':
      return {
        bg: 'linear-gradient(135deg, #581c87 0%, #3b0764 40%, #1e1b4b 100%)',
        border: 'border-purple-500/40',
        glow: 'shadow-[0_0_20px_rgba(168,85,247,0.25)]'
      };
    case 'zodiac':
      return {
        bg: 'linear-gradient(135deg, #172554 0%, #1e3a8a 40%, #0f172a 100%)',
        border: 'border-blue-500/40',
        glow: 'shadow-[0_0_20px_rgba(59,130,246,0.25)]'
      };
    case 'countries':
      return {
        bg: 'linear-gradient(135deg, #111827 0%, #1f2937 40%, #374151 100%)',
        border: 'border-amber-500/40',
        glow: 'shadow-[0_0_20px_rgba(245,158,11,0.2)]'
      };
    default:
      return {
        bg: 'linear-gradient(135deg, #78350f 0%, #451a03 40%, #111827 100%)',
        border: 'border-amber-400/50',
        glow: 'shadow-[0_0_25px_rgba(251,191,36,0.3)]'
      };
  }
}

