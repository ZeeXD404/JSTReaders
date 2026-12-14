# JST Readers — Security Specification & Dirty Dozen TDD

## 1. Data Invariants
1. Every user document, library entry, reading history record, and preference document under `/users/{userId}` can only be read or written by the verified authenticated non-banned owner (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. Every document ID (`userId`, `comicDocId`, `settingDocId`) must conform to `^[a-zA-Z0-9_\-]+$` with length `1..128`.
3. `ownerId` is immutable after creation and must always equal `request.auth.uid`.
4. `createdAt` / `addedAt` / `visitedAt` / `updatedAt` timestamps must match `request.time` (server timestamps only).
5. `recentChapterIds` array in `ReadingHistory` is strictly bounded (`size() <= 200`) and type-checked.
6. No shadow/unlisted fields are accepted on `create` or `update`.
7. Owner-only administrative collections (`/visitorLogs`, `/bansByIp`, write access to `/appConfig`, write/list access to `/bansByEmail`) are strictly locked to `request.auth.token.email.lower() == 'zencrimson18@gmail.com' && request.auth.token.email_verified == true`. Global configuration fields (`activeProvider`, `customApiUrl`, `komikuRestApiUrl`, `roxyProxyUrl`, `roxyDirectMode`) can only be written by Owner and are readable only by verified non-banned users.
8. Chapter comments (`/chapterComments`) require `email_verified == true`, reject banned emails (`!exists(/bansByEmail/...)`), enforce `authorId == request.auth.uid`, and bound `content` to `1..500` characters.

## 2. The "Dirty Dozen+" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Writing `/users/u1/library/komiku__one-piece` with `request.auth = null`.
2. **Unverified Email Write**: Writing with `request.auth.token.email_verified = false`.
3. **Cross-User Read**: User `u2` reading `/users/u1/library/komiku__one-piece`.
4. **Cross-User List**: User `u2` listing `/users/u1/history`.
5. **Identity Spoofing**: User `u1` creating `/users/u1/library/komiku__naruto` with `ownerId: "u2"`.
6. **Shadow Field Injection**: Creating `LibraryEntry` with extra field `isAdmin: true`.
7. **ID Poisoning**: Writing `/users/u1/library/bad$id..traversal` (fails `isValidId`).
8. **Client Timestamp Forgery**: Creating `LibraryEntry` with a hardcoded string/past timestamp instead of `request.time`.
9. **Immutable Field Tampering**: Updating `LibraryEntry` and modifying `comicId` or `addedAt`.
10. **Unbounded Array Bomb**: Updating `ReadingHistory` with `recentChapterIds` having 201 elements.
11. **Invalid Enum Injection**: Creating `LibraryEntry` with `category: "superadmin"` or `provider: "evil"`.
12. **String Size Exhaustion**: Creating `LibraryEntry` with a 5,000-char `title`.
13. **Non-Owner Admin Escalation**: Regular user reading `/visitorLogs` or `/bansByIp`, or writing `/appConfig/sourceSettings` (including `roxyProxyUrl` or `komikuRestApiUrl`), or `/bansByEmail/victim@gmail.com`.
14. **Banned Comment & Config Read Injection**: Banned email user creating a document in `/chapterComments` or reading `/appConfig/sourceSettings`.
