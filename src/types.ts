export type NavTab = 'comics' | 'profile' | 'store' | 'owner';

export interface VisitorLogEntry {
  id: string;
  userId: string;
  email: string;
  ip: string;
  userAgent: string;
  visitedAtMs: number;
}

export interface BanEntry {
  id: string;
  target: string;
  reason: string;
  bannedBy: string;
  createdAtMs: number;
}
