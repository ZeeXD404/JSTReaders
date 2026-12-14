# Security Summary

This audit reviewed **JST Readers** across Android APK functionality, UI behavior, application logic, client and server security, Owner panel isolation, and reverse-engineering/decompile protections.

## Key Risks Resolved

1. **Owner Panel Network Failure Inside APK & Exposure in Public Bundle**
   - **Risk**: Inside the Android APK (`capacitor://localhost` / `http://localhost`), `OwnerPanel` made relative `/api/admin/*` requests that hit local assets instead of the Vercel backend. In addition, the Owner dashboard module and its administrative endpoint strings were bundled into the main public JavaScript entry chunk and rendered the Owner's email address in the UI header.
   - **Remediation**:
     - Added explicit production API routing (`https://jst-readers.vercel.app`) when running inside Capacitor native apps.
     - Converted `OwnerPanel` to a lazy-loaded async chunk gated behind `activeTab === 'owner' && isOwner`, isolating admin UI and `/api/admin/*` routes out of the primary public bundle.
     - Wrapped `OwnerPanel` in an authorization guard before mounting hooks and removed the verbatim Owner email from visible subtitle copy.

2. **Image Proxy Content Validation & Referer Safety**
   - **Risk**: The server comic image proxy accepted `application/octet-stream` payloads without verifying binary raster file signatures and forwarded custom `referer` headers without checking public URL safety.
   - **Remediation**:
     - Added binary magic-byte inspection (`detectRasterMimeFromMagicBytes`) in `server/http-stealth.ts` for JPEG, PNG, GIF, WebP, BMP, AVIF, and ICO headers, rejecting HTML/JSON disguised as binary or image streams.
     - Enforced public HTTP(S) validation (`isSafePublicHttpUrl`) on custom `referer` query values and wrapped redirect URL parsing cleanly in `server/comic-routes.ts`.

3. **APK & Browser Login Error Visibility, OAuth Token Cleanup, and Crash Info Filtering**
   - **Risk**: Authentication initialization failures during `onAuthStateChanged` were silently dropped, temporary OAuth callback URLs containing tokens could linger in browser bridge state, and unexpected React error boundaries could display raw internal Firestore diagnostic JSON (`authInfo`, document paths) to users.
   - **Remediation**:
     - Propagated session validation errors directly to the login gate UI (`AuthGate`) and sanitized native auth error messages.
     - Added automatic clearing of `deepLinkUrl` in `NativeAuthBridge.tsx` once the app returns to foreground or after timeout expiry.
     - Sanitized `ErrorBoundary.tsx` to replace raw permission/auth diagnostic payloads with plain user-safe messages.

4. **Development CORS Origins Restricted Out of Vercel Production**
   - **Risk**: Local development origins (`http://localhost`, `http://localhost:3000`) remained listed in production API CORS allowances.
   - **Remediation**: Scoped `http://localhost:3000` and `http://localhost` development origins in `server/api-app.ts` to non-Vercel runtime environments while retaining Capacitor WebView origin support when needed.

5. **Outdated Unused Dependency With Known Parser Advisories**
   - **Risk**: Unused dependency `cheerio` introduced transitive selector-parser advisories.
   - **Remediation**: Confirmed `cheerio` was unused across the codebase, removed it from `package.json`, and synced dependencies.

6. **APK Hardening & Reverse-Engineering Resistance**
   - **Risk**: The Android build workflow generated a debuggable APK (`assembleDebug`) with `android:allowBackup="true"`, un-obfuscated Java/Kotlin bytecode, and un-tuned Vite bundle output.
   - **Remediation**:
     - Hardened `vite.config.ts` with `sourcemap: false`, `minify: 'oxc'`, `cssMinify: 'lightningcss'`, and manual chunk separation (`vendor-firebase`, `vendor-ui`, `vendor`, plus lazy `OwnerPanel`).
     - Hardened `capacitor.config.json` (`allowMixedContent: false`, `webContentsDebuggingEnabled: false`).
     - Upgraded `.github/workflows/build-apk.yml` to enforce `android:allowBackup="false"` and `android:usesCleartextTraffic="false"`, write Capacitor-safe ProGuard/R8 obfuscation rules (`proguard-rules.pro`, stripping `android.util.Log`), configure `minifyEnabled true`, `shrinkResources true`, and `debuggable false`, and build a signed release APK (`assembleRelease`) with optional repository keystore secrets (falling back safely to the existing debug signing config so Firebase SHA-1/SHA-256 auth continues to work).

7. **APK Hardware Back Navigation, UI Alignment & Logic Polish**
   - **Remediation**:
     - Integrated `@capacitor/app` hardware back-button handling through `App.tsx`, `ComicReaderPanel.tsx`, and `ComicChapterReader.tsx` so Android Back steps through settings sheet -> comments drawer -> chapter reader -> series modal -> search/browse -> app minimize cleanly.
     - Aligned the mobile bottom navigation `Profil` avatar scaling cleanly with the other 4 tabs and stabilized overlapping banner timers and comment relative timestamps.

> **Architectural Note on Serverless IP Ban Storage**: On Vercel serverless functions, `/tmp/jst-readers-data/runtime-state.json` is ephemeral per warm instance and resets across cold starts, whereas Firestore `bansByEmail` and `banned_users` rules remain permanently persisted.

---

## PoC Verification

All checks below were executed after all code and configuration remediations were saved:

1. **Dependency Vulnerability Audit (`bun audit`)**
   - Command: `bun audit`
   - Result: Exit code `0` — `No vulnerabilities found (checked 507 packages)`.

2. **Type Check & Production Bundle Build (`tsc --noEmit` + Vite 8 Build)**
   - Command: `npm run lint` and `npm run build`
   - Result: Zero TypeScript errors; production bundle compiled cleanly into `dist/`.

3. **Build Output Isolation & Source-Map Verification**
   - Verified `0` `.map` source-map files exist under `dist/`.
   - Verified `OwnerPanel-*.js` is isolated into its own separate 45 KB async chunk and `/api/admin/` strings appear only in `OwnerPanel-*.js`, not in the main `index-*.js` entry bundle.
   - Verified `src/components/OwnerPanel.tsx` contains `0` literal occurrences of the Owner email string.

4. **Live Server & Endpoint Verification (`http://127.0.0.1:3000`)**
   - `GET /` -> `200 OK`
   - `GET /api/health` -> `200 OK` (`{"status":"ok","service":"JST Readers"}`)
   - `GET /api/comic/image-proxy?url=http://127.0.0.1/` -> `400 Bad Request` (internal address blocked)
   - `GET /api/comic/image-proxy?url=http://169.254.169.254/latest/meta-data/` -> `400 Bad Request` (metadata host blocked)
   - `GET /api/admin/overview` (unauthenticated) -> `401 Unauthorized`
