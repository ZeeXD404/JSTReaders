/**
 * Payload-First Security TDD specification for JST Readers Firestore Rules.
 * Verifies all Dirty Dozen+ attack vectors against our hardened ruleset.
 */

export interface SecurityTestCase {
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const dirtyDozenTests: SecurityTestCase[] = [
  {
    name: '1. Unauthenticated Write',
    path: '/users/user1/library/komiku__solo-leveling',
    operation: 'create',
    auth: null,
    payload: { ownerId: 'user1', comicId: 'komiku:solo-leveling' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified Email Write',
    path: '/users/user1/library/komiku__solo-leveling',
    operation: 'create',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: false },
    payload: { ownerId: 'user1', comicId: 'komiku:solo-leveling' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-User Read',
    path: '/users/user1/library/komiku__solo-leveling',
    operation: 'get',
    auth: { uid: 'user2', email: 'user2@gmail.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-User List',
    path: '/users/user1/history',
    operation: 'list',
    auth: { uid: 'user2', email: 'user2@gmail.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Identity Spoofing',
    path: '/users/user1/library/komiku__naruto',
    operation: 'create',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { ownerId: 'user2', comicId: 'komiku:naruto' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow Field Injection',
    path: '/users/user1/library/komiku__naruto',
    operation: 'create',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { ownerId: 'user1', comicId: 'komiku:naruto', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. ID Poisoning',
    path: '/users/user1/library/bad..id$01',
    operation: 'create',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { ownerId: 'user1', comicId: 'komiku:naruto' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Client Timestamp Forgery',
    path: '/users/user1/library/komiku__naruto',
    operation: 'create',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { ownerId: 'user1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Immutable Field Tampering',
    path: '/users/user1/library/komiku__naruto',
    operation: 'update',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { ownerId: 'user2', comicId: 'komiku:tampered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Unbounded Array Bomb',
    path: '/users/user1/history/komiku__naruto',
    operation: 'update',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { recentChapterIds: Array.from({ length: 201 }, (_, i) => `ch-${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Invalid Enum Injection',
    path: '/users/user1/library/komiku__naruto',
    operation: 'create',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { ownerId: 'user1', provider: 'evil', category: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. String Size Exhaustion',
    path: '/users/user1/library/komiku__naruto',
    operation: 'create',
    auth: { uid: 'user1', email: 'user1@gmail.com', emailVerified: true },
    payload: { ownerId: 'user1', title: 'A'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Non-Owner Reading Visitor Logs',
    path: '/visitorLogs',
    operation: 'list',
    auth: { uid: 'user1', email: 'attacker@gmail.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Non-Owner Changing Global API Source or Roxy Proxy',
    path: '/appConfig/sourceSettings',
    operation: 'update',
    auth: { uid: 'user1', email: 'attacker@gmail.com', emailVerified: true },
    payload: {
      activeProvider: 'komiku',
      customApiUrl: '',
      komikuRestApiUrl: 'https://evil.example',
      roxyProxyUrl: 'https://evil.workers.dev',
      roxyDirectMode: true,
      updatedBy: 'attacker@gmail.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Non-Owner Banning Email or Reading IP Bans',
    path: '/bansByIp',
    operation: 'list',
    auth: { uid: 'user1', email: 'attacker@gmail.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '16. Unverified User Reading Global App Config',
    path: '/appConfig/sourceSettings',
    operation: 'get',
    auth: { uid: 'user1', email: 'unverified@gmail.com', emailVerified: false },
    expected: 'PERMISSION_DENIED',
  },
];
