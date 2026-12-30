# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.13.1] - 2026-12-30

### Fixed

Found during a manual audit of every buffer/struct-parsing site in the library (prompted by noticing a similar fix in a community fork), fixed via [#100](https://github.com/ArtyProf/steamworks-ffi-node/pull/100) — none of these are regressions from 0.13.0, all predate it.

- **`getQueryUGCResult()` could return garbage or truncated strings for `title`/`description`/`tags`/`fileName`/`url`, and `getItemInstallInfo()` for `folder`** — the NUL-terminator search (`indexOf(0, offset)`) wasn't bounded to each field's own byte range, so a field that happened to fill its entire fixed-width slot with no embedded NUL would "bleed" into the next field's bytes while searching for a terminator; separately, an *empty* field (first byte `0x00`) was misclassified as "no terminator found" by an inverted `end > offset` comparison, returning the entire field width — including uninitialized/adjacent memory — instead of `""`. Empty Workshop item descriptions are common in practice, so this wasn't a rare edge case. Fixed with a `readString()` helper scoped to a `Buffer.subarray()` of just that field; verified with synthetic regression cases (empty field, full-width field with no terminator, multi-byte UTF-8 title) and a live round-trip against a real Workshop item.
- **`getGlobalStatHistoryInt()`/`getGlobalStatHistoryDouble()` silently truncated results to ~1/8 of the requested days** — `GetGlobalStatHistoryInt64`/`Double`'s `cubData` parameter is documented as the buffer size *in bytes* (`isteamuserstats.h`), but the day-count was passed directly instead of `days * 8`; Steam would believe the buffer held only `days` bytes and cap output at `floor(days / 8)` elements.
- **`downloadLeaderboardEntries()`/`downloadLeaderboardEntriesForUsers()` returned corrupted `details` arrays for any entry with `m_cDetails > 0`** — the same root cause independently broke the two stat-history functions above. `koffi.decode(ptr, type, N)` is the *array-of-length-N* overload, not an indexing operation; looping `koffi.decode(detailsArray, 'int32', j)` to read "element `j`" actually re-decoded a growing `[0..j)`-length array each iteration instead of a single value. Verified against the real koffi runtime: encoding `[111,222,333,444]` and reading it back with the old pattern produced `[], [111], [111,222], [111,222,333]` instead of the real values. Fixed with the byte-offset overload (`koffi.decode(ptr, j * elementSize, type)`) in both files; verified live with a real leaderboard round-trip (uploaded details `[3,12,0]`, downloaded them back correctly).
- **`steam.networkingSockets.getIdentity()` always returned a garbled SteamID** — read the `SteamNetworkingIdentity` union's `uint64` from byte offset 4 instead of 8 (`m_eType` + `m_cbSize` are each 4 bytes; the union starts at offset 8 per `steamnetworkingtypes.h` — already handled correctly elsewhere in the same file). Not an edge case — wrong on every call. Verified live: now matches the real SteamID64 reported by `getStatus()`.

## [0.13.0] - 2026-12-21

### ⚠️ BREAKING CHANGE

- **`steam.utils.isSteamRunningOnSteamDeck()` removed** — SDK 1.65 drops the underlying export entirely (confirmed directly against the real redistributable binaries, both macOS and Linux: the C symbol is genuinely gone, not just deprecated in the header). Use `steam.utils.isRunningOnSteamHardware() === ESteamHardwareType.SteamDeck` instead, which also distinguishes Steam Machine and Steam Frame and works against both pre- and post-1.65 SDKs (returns `ESteamHardwareType.None` on older ones). `getDeviceEnvironment()`'s `isSteamDeck` field is unaffected — it's been repointed at the new check internally.

### Added
- **SDK 1.65 support for interfaces already covered** (`ISteamUtils`, `ISteamApps`) — verified by diffing the actual exported symbol tables of the 1.64 and 1.65 redistributables (macOS + Linux), not headers, since only `redistributable_bin/` was available for 1.65; function signatures cross-checked against a public Steamworks SDK header mirror.
  - `steam.utils.isRunningOnSteamHardware()` → `ESteamHardwareType` (None/SteamDeck/SteamMachine/SteamFrame)
  - `steam.utils.isRunningUnderProton()` → `boolean`
  - `steam.utils.getSteamHardwareDefaultConfig()` → `ESteamHardwareDefaultConfig` (None/Low/Medium/High/Max/SteamDeck/SteamMachine/SteamFrame)
  - `steam.apps.setGameRenderResolution(width, height)` and `steam.apps.setGamePerformanceSetting(setting: EGamePerformanceSetting)` — report render resolution/performance preset to Steam for anonymous framerate stats
  - All four log an error and return a safe default (never throw) against pre-1.65 SDKs, which don't export these symbols — verified live against a running 1.64 Steam client.
- **`getDeviceEnvironment()` expanded** with the new SDK 1.65 fields — `hardwareType` (`ESteamHardwareType`), `hardwareDefaultConfig` (`ESteamHardwareDefaultConfig`), and `isRunningUnderProton` (`boolean`), alongside the existing `isSteamDeck` (now derived from `hardwareType` internally, computed once rather than re-probing). All three fall back safely (`None`/`None`/`false`) on pre-1.65 SDKs.
- **37 previously-missing `ISteamUGC` (Workshop) functions** — found by diffing `steam_api_flat.h` against what `SteamWorkshopManager`/`SteamLibraryLoader` actually bound (was 40 of 99 flat functions; now 77 of 99). Three groups:
  - **Query filters** (19): `addRequiredTag`, `addExcludedTag`, `addRequiredTagGroup`, `addRequiredKeyValueTag`, `setMatchAnyTag`, `setCloudFileNameFilter`, `setTimeCreatedDateRange`, `setTimeUpdatedDateRange`, `setRankedByTrendDays`, `setReturnOnlyIDs`, `setReturnKeyValueTags`, `setReturnLongDescription`, `setReturnMetadata`, `setReturnChildren`, `setReturnAdditionalPreviews`, `setReturnTotalOnly`, `setLanguage`, `setAllowCachedResponse`, `setAdminQuery`
  - **Item update/content** (12): `setItemMetadata`, `addItemPreviewFile`, `addItemPreviewVideo`, `updateItemPreviewFile`, `updateItemPreviewVideo`, `removeItemPreview`, `addItemKeyValueTag`, `removeItemKeyValueTags`, `removeAllItemKeyValueTags`, `setAllowLegacyUpload`, `setItemUpdateLanguage`, `setRequiredGameVersions`
  - **Subscription & download management** (6): `suspendDownloads`, `getNumDownloadedItems`, `getDownloadedItems`, `markDownloadedItemAsUnused`, `setItemsDisabledLocally`, `setSubscriptionsLoadOrder`

### Fixed
- **`getItemDownloadInfo()`/`downloadItem()` had an inaccurate completion signal in their docs and examples** — Valve's header documents this as reporting progress for `EItemState.NeedsUpdate`, and it can legitimately return a *non-null* `0/0` result when nothing is pending (observed live: a 10-iteration/500ms poll loop against a ~224-byte test payload mostly saw `0/0`, confirming the download — correctly — finishes faster than the poll interval can catch). Treating a null return as "download complete" (as the old test loop and two doc examples did) never actually detects completion for small/fast downloads. Fixed the JSDoc, `docs/WORKSHOP_MANAGER.md`, and both `test-workshop.js`/`.ts` to poll `getItemState()` for `Downloading`/`DownloadPending` clearing instead; also removed doc advice to "listen for `DownloadItemResult_t`", since this library doesn't expose that as a push callback.
- **`setCloudFileNameFilter()`/`setRankedByTrendDays()` tested against the wrong query type** — per `isteamugc.h`, the former only applies to a *user* UGC query (`createQueryUserUGCRequest`) and the latter only to an `EUGCQuery.RankedByTrend` query; the shared test query used neither, so both correctly returned `false` (not a binding bug — confirmed by re-running each against its proper precondition). Split them into dedicated sub-tests in `test-workshop.js`/`.ts` against correctly-scoped queries; all 19 query filters now verify `true` live.

### Documentation
- **Stale Workshop/UGC function counts** — `README.md` and `docs/README.md` still said "38 functions" (pre-this-release) and "34 Workshop/UGC functions" tested; updated to the current 75 (77 of 99 `ISteamUGC` SDK functions), and the misleading "100% coverage of ... workshop" claim in README's highlights was corrected to state the actual ratio.

## [0.12.0] - 2026-12-02

### Added
- **Custom logger support** — `steam.setLogger(logger)` routes all library output to any console-like logger (pino, winston, electron-log, etc.) instead of `console`. `setLogger(null)` restores console output; `setDebug()` still gates debug messages; a throwing logger falls back to console rather than breaking a Steam call. New types: `SteamLogSink`, `SteamLogLevel`. (`npm run test:logger:js`/`:ts`)
- **`steam.overlay.onGameOverlayActivated(handler)`** — fires `{ active, userInitiated, appId }` when Steam's overlay opens or closes, so a game can pause/mute. Only fires in a process Steam has injected its overlay into (e.g. Electron after `addElectronSteamOverlay()`). Can subscribe before `init()`; a throwing or rejecting handler is logged, not fatal. (`npm run test:overlay-activated:js`/`:ts`, `:offline:js`/`:ts`)

### Fixed
- **50 log calls bypassed `SteamLogger`** across `SteamStatsManager`, `SteamLeaderboardManager`, `SteamAchievementManager`, `SteamWorkshopManager`, `SteamFriendsManager` and `SteamCallbackPoller` — leftover `console.*` calls from before the logger refactor. Now routed through `SteamLogger` (progress messages at debug level), so they respect `setDebug()`/`setLogger()` like everything else.

### Changed
- **`onGameLobbyJoinRequested()`, `onMicroTxnAuthorizationResponse()`, and the internal `GetTicketForWebApiResponse_t` callback migrated onto `SteamPushCallback`** (the helper `onGameOverlayActivated()` introduced) — fixes a latent use-after-free if any of the three re-registers after a `shutdown()` → `init()` cycle (they held koffi types at module scope, which `koffi.reset()` invalidates), and now handles a rejecting `async` handler instead of crashing the process. No API changes. ~215 fewer lines overall.
- **`typescript` 6.0.3 → 7.0.2; `ts-node` replaced by `tsx`** — TS7 is the new native (Go-ported) compiler. `ts-node` (unmaintained since 2023) crashes outright under it, so every `test:*:ts` script now runs via `tsx` instead, which doesn't depend on TypeScript's compiler internals.
- **Dependency bumps** (Dependabot): `node-gyp` → 13.0.2, `node-addon-api` → 8.9.2, `koffi` → 3.1.6, `@types/node` → 26.4.0, `electron` → 43.8.1 (`tests/electron-overlay-test`, fixes 4 advisories). `tar`/`undici` advisories have no fix available (transitive via `node-gyp`, build-tooling only) and are left open; CI's audit gate now runs with `--omit=optional` so it scopes to what actually ships to consumers instead of failing on these.

### Documentation
- Overlay function count updated to 8 (README, `docs/README.md`, `docs/OVERLAY_MANAGER.md`).
- `tests/electron-overlay-test` now demonstrates `setLogger()` and `onGameOverlayActivated()` (the demo actually pauses when the overlay opens).

## [0.11.3] - 2026-09-24

### Fixed
- **Hardcoded Steam interface accessor versions breaking when the Steamworks SDK bumps an interface** (relates to #83) — `SteamLibraryLoader` called each of its 12 core interface accessors by an exact versioned export name (e.g. `SteamAPI_SteamUtils_v010`), baked in at whatever SDK release this project happened to be built against. Any interface differing from what's exported by the SDK a consumer actually has installed — forward *or* backward, since a redistributable can both add a newer symbol and eventually drop an ancient one — would throw at first use instead of resolving to whatever is actually available. Replaced the hardcoded names with reflection: `INTERFACE_ACCESSOR_PREFIXES` records only each interface's version-independent naming prefix (`SteamAPI_SteamUtils_v`, never a number), and `findNewestVersionedSymbol()` probes the *loaded library itself* for `<prefix>001` through `<prefix>100` (`MAX_PROBED_INTERFACE_VERSION`) and binds to the highest one it actually exports. 
- Verified the reflection resolves correctly against real Steamworks SDK 1.64 and 1.65 redistributables side by side: exactly 3 of the 12 interfaces actually differ between those releases (`SteamUtils` v010→v011, `SteamNetworkingSockets` v012→v013, `SteamInput` v006→v007, matching #83's report) — the other 9 stayed identical, and the resolver picked the correct version on both releases for all 12, with no version number hardcoded anywhere in the fix.

### Added
- **Microtransaction authorization support** — `MicroTxnAuthorizationResponse_t` (`k_iSteamUserCallbacks + 52`), exposed as `steam.user.onMicroTxnAuthorizationResponse(handler)` (via #84, thanks [@Celant](https://github.com/Celant)). Steam raises this callback when the player answers the in-overlay purchase dialog for a microtransaction started server-side with `ISteamMicroTxn/InitTxn`; it's the only in-process signal that the dialog was actually answered, so without it a game has no choice but to poll `QueryTxn` blind while the player is still deciding.
- **`test-sdks/` fixture folder + `npm run test:sdk-version-compat:js` / `:ts`** — a standalone check (no live Steam client required) that loads any Steamworks SDK redistributable dropped into `test-sdks/<version>/redistributable_bin/...` and reports which versioned symbol each of the 12 interfaces actually resolves to, using the exact same probing logic (`findNewestVersionedSymbol`) the library uses at runtime. Lets a new (or older) SDK release be verified before upgrading, and pinpoints exactly which interfaces changed version instead of guessing. `test-sdks/` is gitignored (same Valve redistribution restriction as `steamworks_sdk/`) aside from its `README.md`.
- **`tests/ts/test-microtxn.ts`** — TypeScript port of `tests/js/test-microtxn.js`

## [0.11.2] - 2026-08-26

### Added
- **`SteamMatchmakingManager.onGameLobbyJoinRequested(handler)` and `getConnectLobbyIdFromCommandLine()`** — handling for accepted lobby invites, which `inviteUserToLobby()` never covered (it only sends the invite). Accepting an invite splits into two cases per Valve's docs: if the invitee's game is already running, Steam fires `GameLobbyJoinRequested_t` (`k_iSteamFriendsCallbacks + 33`) — now exposed via `onGameLobbyJoinRequested()`, registered with the same `CCallbackBase` + `koffi.register` + `SteamAPI_RegisterCallback` push-callback pattern already used for `GetTicketForWebApiResponse_t` in `SteamUserManager`, since it's an unprompted callback, not a call result pollable via `SteamCallbackPoller`. If the invitee's game is **not** running, Steam instead launches it with `+connect_lobby <lobby id>` on the command line and the callback never fires for that launch — `getConnectLobbyIdFromCommandLine()` parses that out of `ISteamApps::GetLaunchCommandLine()` (already bound as `SteamAppsManager.getLaunchCommandLine()`) so both cases can route through the same `joinLobby()` call. The new push callback is unregistered during `SteamworksSDK.shutdown()`, before `SteamAPI_Shutdown()` and before the final `koffi.reset()`, matching the existing callback-cleanup ordering.

### Fixed
- **`uploadScore()` and other leaderboard callbacks returning corrupted data on macOS/Linux** (Fixes #74, via #75, thanks [@Stanko](https://github.com/Stanko)) — Steam's callback structs are compiled under `#pragma pack(push, 4)` on Linux/macOS/FreeBSD but `pack(push, 8)` on Windows (`steamclientpublic.h`, `VALVE_CALLBACK_PACK_SMALL`/`_LARGE` — done so 32-bit and 64-bit Steam clients agree on callback layout), while koffi's default struct definitions used native platform alignment (8-byte `uint64` on macOS/Linux) — silently decoding several fields from the wrong byte offset. Confirmed by hand-computing real field offsets and reproducing against a live Steam client: with the bug, `LeaderboardScoreUploaded_t` read `m_hSteamLeaderboard` from offset 8 instead of the real offset 4, cascading into every field after it (`m_nScore`, `m_bScoreChanged`, both rank fields) reading garbage — matching the original report's symptom of scores coming back as unrelated large numbers (e.g. `57746945` instead of `25000`) and `scoreChanged`/rank fields always wrong. Also affected `LeaderboardUGCSet_t.m_hSteamLeaderboard` and `LeaderboardEntry_t.m_hUGC`. Fixed by explicitly overriding the affected `uint64` members' alignment per platform (`koffi.struct()`'s `[alignment, type]` member syntax) to match Valve's real packing exactly, rather than relying on koffi's native-ABI default — this is the same class of bug as the `LobbyEnter_t` fix in v0.10.3, since koffi has no visibility into upstream `#pragma pack` directives and can only lay out whatever field list it's handed.
- **`downloadLeaderboardEntriesForUsers()` only encoding the Steam ID array's first element correctly** (via #75) — `koffi.encode(steamIdArray, 'uint64', value, i)` matched the `encode(ref, type, value, len)` overload, where the 4th argument is a length, not a byte offset, so every loop iteration wrote to byte offset 0 regardless of `i` — the requested-users array was never populated correctly for more than one Steam ID. Fixed by using the `encode(ref, offset, type, value)` overload with an explicit `i * koffi.sizeof('uint64')` byte offset.

## [0.11.1] - 2026-08-15

### Fixed
- **koffi 3.x breaks macOS universal (x64 + arm64) Electron builds** — koffi 3.x ships its native binary as a separate per-platform `optionalDependency` package (`@koromix/koffi-<os>-<arch>`); `npm install` only fetches the variant matching the build machine, so a universal bundle built on a single machine silently ships a broken slice for the *other* architecture, crashing at startup under Rosetta or on native Intel hardware with `Error: Cannot find the native Koffi module; did you bundle it correctly?`. This can't be worked around via a normal dependency declaration — `npm install <foreign-arch-package> --force` succeeds once, but any later plain `npm install`/`npm ci` re-blocks it with `EBADPLATFORM`, since npm's platform gate applies on every install, not just the first. Added `scripts/fetch-universal-koffi.js`, exposed as `npx steamworks-fetch-universal-koffi`: run it once before packaging a universal build to fetch the missing darwin counterpart directly from the npm registry (bypassing npm's install-time platform filter, the same technique `esbuild`/`sharp` use for their own consumers). Opt-in and explicit by design — nothing runs automatically on install

### Documentation
- **README.md, `docs/STEAM_OVERLAY_INTEGRATION.md`** — added a "macOS universal builds" note under the Electron Packaging sections pointing at the new `npx steamworks-fetch-universal-koffi` command

## [0.11.0] - 2026-08-15

### ⚠️ BREAKING CHANGE

- **Minimum supported Node.js version raised from 18 to 22** — Node 18 reached end-of-life in April 2025 and Node 20's Maintenance LTS window is winding down; if you're on Node 18–21, upgrade before updating to this version

### Changed
- **Dependencies upgraded**: `typescript` 5.9.3 → 6.0.3, `node-gyp` 12.2.0 → 13.0.0, `koffi` 2.16.2 → 3.1.5, `@types/node` 25.3.0 → 26.0.0
  - `tsconfig.json` migrated to `module`/`moduleResolution: "node16"` — required by TypeScript 6, which turns the deprecated `moduleResolution: "node"` into a hard error; verified emitted `dist/` output is byte-identical to before
  - koffi 3.x ships no CommonJS-specific type declarations (`"type": "module"` plus a single non-conditional `types` entry), which conflicts with `node16` resolution for this project's CommonJS sources — added a local ambient type shim (`src/types/koffi/index.d.ts`, regenerate via `node scripts/generate-koffi-types-shim.js` after future koffi bumps) that re-declares koffi's real type surface without falling back to `any`
  - `node-gyp` 13 raises its own Node engine floor to `^22.22.2 || ^24.15.0 || >=26.0.0`; it's an `optionalDependency` used only by the `build:native` maintainer script (never triggered by consumer installs — `postinstall.js` is purely informational), so this doesn't affect published-package installs. On Node below its floor it's simply skipped and the build falls back to npm's bundled node-gyp
- **CI Node.js matrix updated** to `22.x` / `24.x` (previously `18.x` / `20.x`)

### Fixed
- **`koffi` 3.x shutdown segfault (SIGSEGV)** — `SteamUserManager.cleanup()` called `koffi.reset()` unconditionally as part of `SteamworksSDK.shutdown()`, *before* `apiCore.shutdown()` made its own (often first-ever, lazily-bound) koffi call; koffi's own docs state that using any function or type defined before `reset()` afterwards is undefined behavior and "will likely lead to a crash." Confirmed via an lldb backtrace (crash inside koffi's native call dispatcher) and an isolated repro reproducing the exact segfault with nothing but `reset()` followed by a first-time bind+call. Fix: `koffi.reset()` now runs as the final step of `SteamworksSDK.shutdown()`, strictly after every other koffi call including `apiCore.shutdown()`'s `unload()`
- **Security Vulnerabilities**
  - Committed `package-lock.json` (previously gitignored) and switched all CI installs from `npm i` to `npm ci`, so builds install from exact pinned versions + integrity hashes instead of re-resolving the dependency graph fresh on every run
  - Added an `npm audit --audit-level=high` gate to the CI lint job
  - Fixed a critical `tar` vulnerability (file smuggling / DoS bugs, pulled in transitively via `node-gyp`) that had no CI signal before this gate existed

### Documentation
- **Electron packaging guides corrected (`README.md`, `docs/STEAM_OVERLAY_INTEGRATION.md`)** — the documented `asarUnpack` (electron-builder) / `asar.unpack` (electron-forge) glob patterns only covered `steamworks-ffi-node/**`; since koffi 3.x ships its native binary as a separate sibling package (`@koromix/koffi-<platform>-<arch>`, an `optionalDependency` of `koffi`, not nested inside it), consumers following the old docs would hit `Error: Cannot find the native Koffi module; did you bundle it correctly?` at runtime. Patterns now explicitly include `node_modules/koffi/**` and `node_modules/@koromix/**`

## [0.10.4] - 2026-06-04

### Fixed
- **`SteamOverlay` frame capture lag and stuttering** — the capture loop used a recursive `setTimeout` which added each frame's async capture time on top of the target interval, causing effective FPS to drop and jitter to accumulate; the fix switches to `setInterval` with a `captureInProgress` guard so the interval fires at a steady cadence regardless of capture duration, and overlapping captures are skipped instead of queued

### Performance
- **`SteamLibraryLoader.load()` no longer binds all ~200 FFI functions eagerly** — previously every `koffi.func()` symbol lookup ran at library load time, blocking the main thread for hundreds of milliseconds before the app window could appear; functions are now lazily bound on first call via a thin closure wrapper, so `load()` is near-instant and only the ~12 functions called during `init()` pay the binding cost at startup

## [0.10.3] - 2026-05-05

### Fixed
- **`joinLobby()` reporting failure on macOS arm64 when the join succeeded** (Fixes #58) — `LobbyEnter_t.m_EChatRoomEnterResponse` was being read at byte offset 13 instead of 16, producing `0x01000000` (16777216) instead of `1` (`EChatRoomEnterResponse.Success`); with Steam SDK's `#pragma pack(4)`, `uint32` still requires 4-byte alignment, so 3 padding bytes follow the `bool` field on all platforms — the fix removes the incorrect manual parser and delegates to `koffi.decode` using the already-correct `LobbyEnter_t` struct definition
- **`steam.shutdown()` crashing on second call** — calling `shutdown()` more than once (e.g. both manually and via a window `closed` event) could invoke `SteamAPI_ISteamInput_Shutdown` and `SteamAPI_UnregisterCallback` against an already-unloaded native library; the fix marks the API as shut down atomically at the very start of the sequence via `apiCore.markShutdown()`, so any re-entrant or duplicate call returns immediately before touching any native handles

## [0.10.2] - 2026-03-27

### Fixed
- **`getDLCDataByIndex()` always returning `appId: 0` and `available: false`** (Fixes #54) — root cause: koffi does not write back into plain JS arrays (`[0]`, `[false]`) used as output pointer arguments; the fix replaces all such out-params across `SteamAppsManager` with `koffi.alloc()` / `koffi.decode()`, matching the pattern already used in `SteamAchievementManager` for `getDLCDataByIndex`, `getDlcDownloadProgress`, `getTimedTrialStatus`, `getNumBetas`, `getBetaInfo`

## [0.10.1] - 2026-03-27

### Fixed
- **Linux overlay: focus steal breaking inputs and Shift+Tab** — resolved a regression where the Steam overlay became unresponsive to keyboard input after clicking a Chromium input element, and where `Shift+Tab` stopped opening the overlay after such a click

### Documentation
- **`INPUT_MANAGER.md` — `game_actions_<AppID>.vdf` filename clarified and`controller_config` folder note added** (relates to #52 and #53) 
- **`STEAM_OVERLAY_INTEGRATION.md` — Electron packaging section expanded** — the *electron-builder Configuration* section has been rewritten into a full *Electron Packaging* guide:
- **`README.md` — ASAR packaging guide added**

## [0.10.0] - 2026-03-21

### ⚠️ BREAKING CHANGE

- **`ISteamApps` interface updated to `v009` (Steamworks SDK 1.64)** — This release requires **Steamworks SDK 1.64 or newer**. Applications using an older SDK will crash at startup with a null pointer when accessing the Apps interface.
  - If you are pinned to SDK ≤ 1.63, do **not** upgrade to this version

### Added
- **`getBetaInfo()` now returns `lastUpdated`** — new `lastUpdated: number` field (Unix timestamp) on `BetaInfo` reflecting when the beta branch build was last updated, exposed via the new `lastUpdated` parameter added in SDK 1.64's `ISteamApps::GetBetaInfo()`

> **SDK requirement:** Update your `steamworks_sdk` folder to SDK 1.64 before using this version.

## [0.9.5] - 2026-03-14

### Added
- **ContentDescriptors API in `SteamWorkshopManager`** — 4 new functions for mature content labeling on Workshop items
  - **`addContentDescriptor(updateHandle, descriptor)`** — labels a Workshop item with a mature content descriptor via `SteamAPI_ISteamUGC_AddContentDescriptor`
  - **`removeContentDescriptor(updateHandle, descriptor)`** — removes a previously set content descriptor via `SteamAPI_ISteamUGC_RemoveContentDescriptor`
  - **`getQueryUGCContentDescriptors(queryHandle, index)`** — returns `EUGCContentDescriptorID[]` for a specific query result via `SteamAPI_ISteamUGC_GetQueryUGCContentDescriptors`
  - **`getUserContentDescriptorPreferences()`** — returns the current user's mature content preferences via `SteamAPI_ISteamUGC_GetUserContentDescriptorPreferences`
- **`EUGCContentDescriptorID` enum** added to `src/types/workshop.ts` and exported from the package root

## [0.9.4] - 2026-03-13

### Added
- **`setItemTags()` in `SteamWorkshopManager`** (Fixes #49)
  - Sets the tags for a Workshop item being updated via `SteamAPI_ISteamUGC_SetItemTags`
  - Full documentation added to `docs/WORKSHOP_MANAGER.md`
  - Integration tests updated in both `tests/js/test-workshop.js` and `tests/ts/test-workshop.ts` with a round-trip scenario: set → replace → clear → restore

## [0.9.3] - 2026-03-06

### Added
- **`getDigitalActionOrigins()` and `getAnalogActionOrigins()` in `SteamInputManager`** (Fixes #46)
  - Returns the `EInputActionOrigin[]` values currently mapped to a digital or analog action for a specific controller
  - Uses the existing `SteamAPI_ISteamInput_GetDigitalActionOrigins` / `SteamAPI_ISteamInput_GetAnalogActionOrigins` FFI bindings that were already present in `SteamLibraryLoader`
  - Results feed directly into `getGlyphPNGForActionOrigin()`, `getGlyphSVGForActionOrigin()`, and `getStringForActionOrigin()` for controller-specific button prompts

### Fixed
- **`getDigitalActionData()`, `getAnalogActionData()`, and `getMotionData()` always returning zero values on Linux / Steam Deck** (Fixes #47)
  - Root cause: The FFI bindings used a `void` return + output buffer (`void*`) pattern, which accidentally worked on Windows MSVC x64 ABI (hidden pointer lands in RCX) but silently discarded the return value on Linux SysV x86_64 ABI (small structs returned in RAX/RDX registers, no hidden pointer)
  - For `GetMotionData` (`InputMotionData_t` = 40 bytes, > 16 bytes), the broken pattern caused the C function to write 40 bytes of motion data into the `ISteamInput*` vtable pointer → memory corruption and segfault on Linux
  - Fix: Defined `InputDigitalActionData_t`, `InputAnalogActionData_t`, and `InputMotionData_t` as koffi structs; changed all three FFI bindings to use struct return types with the correct parameter count (3 params for digital/analog, 2 for motion); koffi now handles both register return (small structs) and hidden pointer (large structs) automatically and correctly on all platforms
  - Updated input tests

## [0.9.2] - 2026-03-01

### Fixed
- **Process hang after `shutdown()` on Electron 39+** (Fixes #45) - Calling `getAuthTicketForWebApi()` followed by `steam.shutdown()` no longer causes the process to hang indefinitely on Electron 39+
  - Root cause: Koffi's internal async broker (`napi_threadsafe_function`) was being released by the NAPI `InstanceData` finalizer during Node.js env teardown, at which point `CleanupHandles()` already holds the libuv mutex — causing a deadlock
  - Fix: `SteamUserManager.cleanup()` now calls `koffi.reset()` explicitly before env teardown, releasing the broker while the mutex is not yet held so the finalizer has nothing left to do

## [0.9.1] - 2026-03-01

### Fixed
- **Shutdown Process** - Improved shutdown and library unloading in Steam API for cleaner exits
- **npm Package** - Updated `.npmignore` to correctly include native overlay source files in published package

## [0.9.0] - 2026-02-26

### Added
- **Linux Steam Overlay Support** - Complete Steam overlay (Shift+Tab) implementation for Linux
  - OpenGL 3.3 with GLX integration
  - Input forwarding for proper overlay interaction
  - Tested on Steam Deck Desktop Mode (SteamOS)
  - Added `libxfixes-dev` and `libxcomposite-dev` to CI/CD Linux dependencies

### Changed
- **Steam Overlay Integration Status** - Updated from "Experimental/Broken" to "Working"
  - macOS (Metal) - Working ✅
  - Windows (OpenGL) - Working ✅
  - Linux (OpenGL 3.3) - Working ✅ (tested on Steam Deck Desktop Mode)
- **Documentation Improvements**
  - Updated README highlights section for better clarity and removed redundant "NEW" labels
  - Fixed all code examples to use proper enum names instead of hardcoded numbers (Fixes #41)
  - Added Steam Overlay Integration documentation to docs README
  - Updated CI/CD workflow to specify OpenGL 3.3 for Linux
  - Enhanced Steam Overlay Integration guide with real testing validation

### Fixed
- **Leaderboard API Enum Consistency** (Fixes #41)
  - Removed `None = 0` from `LeaderboardSortMethod`, `LeaderboardDisplayType`, and `LeaderboardUploadScoreMethod`
  - Updated all documentation examples to use enum names instead of numbers
  - Fixed leaderboard download range from 0-based to 1-based indexing (1-10 instead of 0-9)
  - All enum values now match official Steamworks SDK documentation
- **Security Vulnerabilities**
  - Updated `node-gyp` from 12.1.0 to 12.2.0
  - Fixed 3 high severity npm audit vulnerabilities (@isaacs/brace-expansion, minimatch, tar)
- **CI/CD Linux Build**
  - Added missing X11 extension development packages
  - Fixed compilation errors for linux-overlay.cpp

### Technical Details
- Renamed overlay source files for clarity:
  - `metal-overlay.mm` → macOS Metal overlay
  - `opengl-overlay.cpp` → Windows OpenGL overlay  
  - `linux-overlay.cpp` → Linux OpenGL 3.3 with GLX overlay
- Updated binding.gyp to reference correct platform-specific overlay implementations
- Fixed module loading order in SteamOverlay (prebuild first, then local build)

## [0.8.8] - 2026-01-15

### Added
- **🧪 EXPERIMENTAL: Steam Overlay for Electron** - Native Steam overlay (Shift+Tab) integration
  - **macOS**: Metal rendering backend (x64 and Apple Silicon arm64)
  - **Windows**: OpenGL rendering backend (x64)
  - **Linux**: OpenGL rendering backend (x64) - Initial implementation
  - Complete setup guide and documentation
  - Pre-built native binaries for all platforms
  - New `isOverlayEnabled()` function to check Steam overlay availability
- **User Authentication Documentation**
  - Enhanced User Manager documentation with license verification examples
  - Added authentication remarks and complete code samples

### Changed
- Switched Windows overlay implementation from DirectX 11 to OpenGL for consistency
- Removed deprecated `isMetalOverlayAvailable()` method (use `isOverlayEnabled()` instead)
- Updated CI/CD workflow:
  - Removed pull_request trigger
  - Changed TypeScript build to use `npx tsc` for consistency

### Technical Details
- Native module compilation with node-gyp for Metal (macOS) and OpenGL (Windows/Linux)
- Platform-specific overlay window creation and Steam integration
- Multi-platform pre-build artifacts in CI/CD pipeline

## [0.8.7] - 2026-01-09

### Added
- **Debug Mode with Centralized Logger** - Flexible debug logging system (Fixes #30)
  - New `SteamLogger` utility class for centralized logging control
  - New `setDebug(enabled: boolean)` method to control debug output visibility
  - Debug logs show SDK loading, initialization details, and internal operations
  - Errors and warnings always display regardless of debug mode setting
  - **Applied globally across ALL 16 managers** (531 logging calls migrated)
  - Covers: Achievements, Stats, Leaderboards, Friends, Cloud, Workshop, Input, Networking, Matchmaking, Utils, and more
  - **Flexible integration**: Any manager or custom code can use `SteamLogger`
  - Should be called BEFORE `restartAppIfNecessary()` or `init()` to see early logs
  - Exported from main package for advanced usage and custom integrations

### Changed
- **BREAKING: Custom SDK Path API Redesign** - Fixed critical initialization order issue (Fixes #31)
  - **Old API (v0.8.6):** `steam.init({ appId: 480, sdkPath: 'vendor/steamworks_sdk' })`
  - **New API (v0.8.7):** `steam.setSdkPath('vendor/steamworks_sdk')` must be called BEFORE `restartAppIfNecessary()` or `init()`
  - Removed `sdkPath` parameter from `SteamInitOptions` interface
  - Added new `setSdkPath(customSdkPath: string)` method to set SDK location before library loading
  - This ensures `restartAppIfNecessary()` can load the library from the correct location
  - Maintains backward compatibility for default SDK location (`steamworks_sdk` in project root)

### Example
```typescript
import SteamworksSDK, { SteamLogger } from 'steamworks-ffi-node';

const steam = SteamworksSDK.getInstance();

// Enable debug mode to see detailed logs
steam.setDebug(true);

// Set custom SDK path BEFORE any Steam operations
steam.setSdkPath('vendor/steamworks_sdk');

// Check restart requirement (with debug logs)
if (steam.restartAppIfNecessary(480)) {
  process.exit(0);
}

// Initialize (with debug logs)
steam.init({ appId: 480 });

// Disable debug logs if desired
steam.setDebug(false);

// Use SteamLogger in your own code for consistent logging
SteamLogger.debug('[MyApp] Custom debug message');
SteamLogger.warn('[MyApp] Warning message');
SteamLogger.error('[MyApp] Error message');
```

### Benefits
- **Development**: See detailed initialization and SDK loading information
- **Production**: Disable debug logs to reduce noise in production environments
- **Troubleshooting**: Easily diagnose SDK path issues and initialization problems
- **Flexibility**: Toggle debug mode at any point during runtime
- **Integration**: Use `SteamLogger` in your own code for consistent logging
- **Scalability**: All managers and custom code can use the same logging system

### Why This Change?
According to Steamworks standards, `restartAppIfNecessary()` must be called BEFORE `init()` to ensure proper Steam authentication and overlay functionality. The previous v0.8.6 implementation passed `sdkPath` to `init()`, which meant `restartAppIfNecessary()` couldn't access custom SDK paths and would fail. The new `setSdkPath()` method allows setting the path once before any Steam operations.

### Migration Guide
```typescript
// OLD (v0.8.6) - BROKEN: restartAppIfNecessary() can't find custom SDK
if (steam.restartAppIfNecessary(480)) {
  process.exit(0);
}
steam.init({ appId: 480, sdkPath: 'vendor/steamworks_sdk' });

// NEW (v0.8.7) - CORRECT: setSdkPath() before any Steam operations
steam.setSdkPath('vendor/steamworks_sdk');

if (steam.restartAppIfNecessary(480)) {
  process.exit(0);
}
steam.init({ appId: 480 });
```

### Documentation
- Updated README.md with correct `setSdkPath()` usage pattern
- Updated STEAM_API_CORE.md with new API documentation
- Added comprehensive test files demonstrating proper usage
- Added migration guide for v0.8.6 users

## [0.8.6] - 2026-01-07

### Added
- **Custom SDK Path Support** - Flexible Steamworks SDK location configuration (Fixes #31)
  - New `sdkPath` option in `SteamInitOptions` to specify custom SDK location
  - Supports relative paths from project root (e.g., `vendor/steamworks_sdk`, `libs/sdk/steamworks`)
  - Ideal for monorepo setups, vendor directories, nested structures, and CI/CD pipelines
  - Maintains backward compatibility - defaults to `steamworks_sdk` in project root
  - Enhanced `SteamLibraryLoader` with custom path resolution

### Changed
- Enhanced `SteamAPICore.init()` to accept and log custom SDK paths
- Improved `SteamLibraryLoader.getSteamLibraryPath()` to prioritize custom paths
- Updated documentation with real-world examples for various project structures

### Documentation
- Added "Custom SDK paths" to Features section in README
- Added comprehensive Setup section with examples for:
  - Vendor folder organization (`vendor/steamworks_sdk`)
  - Nested SDK structures (`libs/sdk/steamworks`)
  - Monorepo configurations (`packages/game/steamworks_sdk`)
- Enhanced TypeScript interfaces with detailed JSDoc for `sdkPath` option

### Deprecated
- ⚠️ **v0.8.6 custom SDK path API** - The `sdkPath` parameter in `init()` was deprecated immediately and replaced in v0.8.7 due to initialization order issues

## [0.8.5] - 2026-01-07

### Added
- **restartAppIfNecessary() Function** - Ensure applications are launched through Steam
  - New `SteamAPI_RestartAppIfNecessary()` binding for production deployment
  - Returns `true` if app needs to restart through Steam client
  - Returns `false` if app is already launched correctly (or in dev mode)
  - Call before `init()` to ensure proper Steam authentication and overlay
  - Comprehensive documentation with Node.js, TypeScript, and Electron examples
  - Test files: `test-restart-app.ts` and `test-restart-app.js`
  - npm scripts: `npm run test:restart:js` and `npm run test:restart:ts`
- **No steam_appid.txt File Required** - Environment variable approach now default
  - Removed automatic `steam_appid.txt` file creation
  - Library now only sets `process.env.SteamAppId` environment variable
  - Cleaner for production apps (Electron, Docker, portable apps)
  - No filesystem writes required
  - Backward compatible - existing code continues to work

### Changed
- Simplified initialization - no file system modifications
- Updated documentation to reflect environment variable approach
- Enhanced Core API documentation with `restartAppIfNecessary()` details

### Removed
- Automatic `steam_appid.txt` file creation (environment variable sufficient)

### Documentation
- Added comprehensive `restartAppIfNecessary()` documentation to SteamAPICore

## [0.8.4] - 2026-01-04

### Changed
- Fix issue with `GetAuthTicketForWebApi()` callback on Windows

## [0.8.3] - 2026-01-03

### Changed
- **Native GetAuthTicketForWebApi Implementation** - Replaced workaround with proper callback-based implementation
  - Now uses native `GetAuthTicketForWebApi()` with registered callbacks via Koffi
  - Returns proper Web API ticket format (234 bytes) that validates correctly with Steam Web API
  - Automatic callback registration on first use and cleanup during shutdown
  - Tickets validate successfully with `ISteamUserAuth/AuthenticateUserTicket/v1` endpoint
- Enhanced test coverage for Web API ticket validation
  - Added API key prompt in test files for easy validation testing
  - Tests now validate tickets with Steam Web API when key is provided

### Fixed
- Web API ticket validation now returns "result": "OK" (previously returned Error 101)
- Proper callback cleanup during Steam API shutdown
- Memory management for callback registration and vtable allocation

### Removed
- Previous limitation warnings from documentation (no longer applicable)
- Workaround implementation using `GetAuthSessionTicket()` internally

### Technical Details
- Implemented `CCallbackBase` struct with virtual function table (vtable) for Steam callback dispatch
- Used `koffi.register()` to create callback function pointers compatible with Steam's C API
- Callback ID 168 (`k_iSteamUserCallbacks + 68`) for `GetTicketForWebApiResponse_t`
- Lazy callback registration pattern to avoid initialization order issues
- Added `cleanup()` method to `SteamUserManager` for proper resource cleanup

## [0.8.2] - 2026-01-03

### Added
- **User Manager API** - 28 functions for Steam user authentication and management
  - Session ticket generation with optional identity restrictions
  - Web API ticket generation with hex encoding
  - Auth session validation for server-side ticket verification
  - License verification for app/DLC ownership
  - Encrypted app tickets for secure backend authentication
  - User security info (2FA, phone verification, NAT status)
  - Player info (Steam level, badges, data folder)
  - Market eligibility checking
  - Store authentication URLs for in-game browser
  - Duration control for anti-indulgence compliance
  - Voice recording and decompression
  - Game server advertising to friends
- **Identity Restrictions** - Optional ticket security via SteamNetworkingIdentity
  - Restrict by Steam ID, IP address, or generic string identifier
  - Supported in both session tickets and web API tickets
- Enhanced TypeScript type exports for user authentication enums and result types

### Changed
- Updated documentation with comprehensive User Manager API reference
- Enhanced README with user authentication features

### Technical Notes
- `getAuthTicketForWebApi()` uses `GetAuthSessionTicket()` internally (FFI callback limitation workaround)
- Tickets validate correctly with Steam Web API despite format differences
- Service identity binding not supported (documented limitation)

## [0.8.1] - 2025-12-31

### Added
- **Steamworks SDK 1.63 Support**
  - Linux ARM64 platform support (`linuxarm64/libsteam_api.so`)
  - Android ARM64 platform support (`androidarm64/libsteam_api.so`)
  - Linux x86 (32-bit) platform support (`linux32/libsteam_api.so`)
  - Lenovo Legion Go controller support (69 new action origins)
- **EInputActionOrigin TypeScript Enum** - 495 typed values for all controller action origins
  - Steam Controller, PS4, PS5, Xbox 360, Xbox One/Series, Switch, Steam Deck, Horipad, Legion Go
  - Helper function `isOriginFromController()` for controller type detection
- Updated Input Manager functions to accept `EInputActionOrigin | number` for type safety

### Changed
- Updated all documentation to reference SDK v1.63
- Updated platform support documentation with new architectures

## [0.8.0] - 2025-12-28

### Added
- **Networking Sockets API** - 34 functions for P2P connections and reliable messaging
  - Create/accept P2P connections
  - Send/receive reliable and unreliable messages
  - Connection state management and callbacks
  - Platform-specific struct handling
- **Networking Utils API** - 15 functions for network diagnostics
  - Ping location and relay network status
  - Data center information
  - Network configuration
- **Utils API** - 29 functions for system utilities
  - Steam Deck detection
  - Country/language detection
  - Image loading from Steam
  - Text filtering
  - Gamepad text input
- **Matchmaking API** - 30+ functions for multiplayer lobbies
  - Create, join, leave lobbies
  - Lobby search with filters
  - Chat messaging
  - Member state tracking

### Changed
- Enhanced callback system for connection status updates
- Improved cross-platform struct alignment handling

## [0.7.1] - 2025-12-20

### Added
- **Screenshots API** - 9 functions for Steam Screenshots
  - Capture screenshots programmatically
  - Add screenshots to Steam library
  - Tag screenshots with locations/users
  - VR screenshot support
- Workshop item deletion functionality
- Cloud Storage batch write operations for atomic file management

## [0.7.0] - 2025-12-15

### Added
- **Input API** - 35+ functions for Steam Input (controller support)
  - Support for 300+ controller types
  - Action sets and layers
  - Digital/analog action reading
  - Motion data (gyro/accelerometer)
  - Haptic feedback and LED control
  - Glyph/icon retrieval
- **Apps/DLC API** - 28 functions
  - DLC ownership checking
  - App metadata and build info
  - Beta branch management
  - Family sharing detection
  - Install directory information

### Changed
- Deprecated `getCurrentGameLanguage()` in favor of `getCurrentLanguage()`

## [0.6.0] - 2025-12-01

### Added
- **Workshop/UGC API** - 33 functions for Steam Workshop
  - Subscribe/unsubscribe to items
  - Query workshop items with filters
  - Create and update workshop items
  - Upload content and previews
  - Download and installation management
- **Cloud Storage API** - 17 functions
  - File read/write operations
  - Quota management
  - Sync status checking
  - File sharing

### Changed
- Improved CI/CD pipeline for multi-platform testing

## [0.5.0] - 2025-11-15

### Added
- **Friends API** - 22 functions for social features
  - Friends list with relationship status
  - Avatar loading (small, medium, large)
  - Persona state tracking
  - Game activity detection
  - Friend groups/tags
- **Rich Presence API** - 6 functions
  - Set custom status
  - Clear presence
  - Friend presence reading
  - Join game functionality
- **Overlay API** - 7 functions
  - Activate overlay dialogs
  - Open store pages
  - Web browser overlay
  - Notification positioning

## [0.4.0] - 2025-11-01

### Added
- **Leaderboard API** - 7 functions (100% coverage)
  - Find or create leaderboards
  - Upload scores with optional details
  - Download entries (global, friends, around user)
  - UGC attachment support

## [0.3.0] - 2025-10-20

### Added
- **Stats API** - 14 functions (100% coverage)
  - Get/set integer and float stats
  - Average rate stat tracking
  - Friend stat comparisons
  - Global statistics with history

## [0.2.0] - 2025-10-10

### Added
- **Achievement API** - 20 functions (100% coverage)
  - Unlock and clear achievements
  - Progress tracking with notifications
  - Achievement icons (locked/unlocked)
  - Friend achievement comparisons
  - Global unlock percentages

### Changed
- Refactored achievement manager for better organization

## [0.1.1] - 2025-10-01

### Added
- Initial release
- **Core API**
  - Steam initialization and shutdown
  - Callback processing
  - User ID and persona name
  - Language detection
- Cross-platform support (Windows, macOS, Linux)
- TypeScript definitions
- Basic documentation

### Fixed
- Windows CI build configuration

---

## Version History Summary

| Version | Date | Major Features |
|---------|------|----------------|
| 0.13.1 | 2026-12-30 | Fix 5 pre-existing buffer/struct-parsing bugs found in a manual audit: NUL-boundary bugs in `getQueryUGCResult()`/`getItemInstallInfo()` (Workshop), stat-history truncation and `koffi.decode` array/index misuse corrupting leaderboard details and stat history arrays, and a wrong byte offset in `getIdentity()` always returning a garbled SteamID |
| 0.13.0 | 2026-12-21 | Steamworks SDK 1.65 support for already-covered interfaces (`ISteamUtils`, `ISteamApps`); **BREAKING**: `isSteamRunningOnSteamDeck()` removed in favor of `isRunningOnSteamHardware()`; 37 new `ISteamUGC`/Workshop functions (query filters, item content/previews, subscription & download management) — 77 of 99 SDK functions now covered |
| 0.12.0 | 2026-12-02 | `steam.setLogger()` for custom log sinks; `steam.overlay.onGameOverlayActivated()` for pause-on-overlay; migrated remaining push-callbacks onto the shared `SteamPushCallback` helper; `typescript` 7 + `tsx` (replacing unmaintained `ts-node`); dependency bumps (`node-gyp`, `node-addon-api`, `koffi`, `@types/node`, `electron`) |
| 0.11.3 | 2026-09-24 | `steam.user.onMicroTxnAuthorizationResponse()` for in-overlay purchase dialogs (#84); fix hardcoded Steam interface accessor versions breaking on SDK bumps — reflection-based resolution against the loaded library instead (relates to #83); new `test-sdks/` + `npm run test:sdk-version-compat:js`/`:ts` verification tooling |
| 0.11.2 | 2026-08-26 | `onGameLobbyJoinRequested()` + `getConnectLobbyIdFromCommandLine()` for lobby invites; fix leaderboard callback struct packing on macOS/Linux corrupting `uploadScore()` results (#74/#75); fix `downloadLeaderboardEntriesForUsers()` Steam ID array encoding |
| 0.11.1 | 2026-08-15 | Fix koffi 3.x breaking macOS universal (x64+arm64) Electron builds; new `npx steamworks-fetch-universal-koffi` command |
| 0.11.0 | 2026-08-15 | **BREAKING**: minimum Node.js raised to 22; upgrade `typescript`→6.0.3, `node-gyp`→13.0.0, `koffi`→3.1.5 (fixes a koffi shutdown segfault), `@types/node`→26.0.0; committed lockfile + `npm ci` + audit gate in CI; fix Electron `asarUnpack`/`asar.unpack` docs missing koffi's native binary package |
| 0.10.4 | 2026-06-04 | Fix `SteamOverlay` frame capture lag (steady `setInterval` + skip-if-busy guard); perf: lazy FFI binding in `SteamLibraryLoader` reduces startup blocking from ~200 symbol lookups to near-zero |
| 0.10.3 | 2026-05-05 | Fix `joinLobby()` false failure on macOS arm64 (wrong byte offset in `LobbyEnter_t`, fixes #58); fix `shutdown()` crash on second call (atomic idempotency guard) |
| 0.10.2 | 2026-03-27 | Fix `getAllDLC()` / `getDLCDataByIndex()` returning `appId: 0` and `available: false` (fixes #54); same koffi out-param bug in `getDlcDownloadProgress`, `getTimedTrialStatus`, `getNumBetas`, `getBetaInfo` |
| 0.10.1 | 2026-03-27 | Fix Linux overlay focus steal (inputs + Shift+Tab broken after clicking input element); doc fixes: `game_actions_<AppID>.vdf` naming, `controller_config` folder note (#52, #53), Electron ASAR packaging guide |
| 0.10.0 | 2026-03-21 | **BREAKING**: `ISteamApps v008→v009` (SDK 1.64+), `getBetaInfo` return `lastUpdated` |
| 0.9.5 | 2026-03-14 | ContentDescriptors API for Workshop (4 functions), `EUGCContentDescriptorID` enum, resolves #50 |
| 0.9.4 | 2026-03-13 | `setItemTags()` for Workshop Manager, fix #49 |
| 0.9.3 | 2026-03-06 | `getDigitalActionOrigins()` / `getAnalogActionOrigins()`, fix #46 & #47 (struct return ABI) |
| 0.9.2 | 2026-03-01 | Fix process hang after `shutdown()` on Electron 39+ (Fixes #45) |
| 0.9.1 | 2026-03-01 | Linux overlay prebuilds, Shutdown fix, npm package fix |
| 0.9.0 | 2026-02-26 | Linux overlay working, Enum consistency fixes, Security updates |
| 0.8.8 | 2026-01-15 | Steam Overlay for Electron (Metal/OpenGL), Pre-built binaries |
| 0.8.7 | 2026-01-09 | Debug mode with SteamLogger, Custom SDK path API fix (BREAKING) |
| 0.8.6 | 2026-01-07 | Custom SDK path support (deprecated immediately) |
| 0.8.5 | 2026-01-07 | restartAppIfNecessary(), No steam_appid.txt file required |
| 0.8.4 | 2026-01-04 | Fix issue with `GetAuthTicketForWebApi()` callback on Windows |
| 0.8.3 | 2026-01-03 | Native GetAuthTicketForWebApi with callbacks |
| 0.8.2 | 2026-01-03 | User Manager API (28 functions) |
| 0.8.1 | 2025-12-31 | SDK 1.63, Linux/Android ARM64, Legion Go |
| 0.8.0 | 2025-12-28 | Networking Sockets, Networking Utils, Utils, Matchmaking |
| 0.7.1 | 2025-12-20 | Screenshots, Workshop deletion, Cloud batch writes |
| 0.7.0 | 2025-12-15 | Input (controllers), Apps/DLC |
| 0.6.0 | 2025-12-01 | Workshop/UGC, Cloud Storage |
| 0.5.0 | 2025-11-15 | Friends, Rich Presence, Overlay |
| 0.4.0 | 2025-11-01 | Leaderboards |
| 0.3.0 | 2025-10-20 | Stats |
| 0.2.0 | 2025-10-10 | Achievements |
| 0.1.1 | 2025-10-01 | Initial release, Core API |

[0.13.1]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.13.1
[0.13.0]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.13.0
[0.12.0]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.12.0
[0.11.3]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.11.3
[0.11.2]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.11.2
[0.11.1]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.11.1
[0.11.0]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.11.0
[0.10.4]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.10.4
[0.10.3]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.10.3
[0.10.2]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.10.2
[0.10.1]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.10.1
[0.10.0]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.10.0
[0.9.5]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.9.5
[0.9.4]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.9.4
[0.9.3]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.9.3
[0.9.2]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.9.2
[0.9.1]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.9.1
[0.9.0]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.9.0
[0.8.8]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.8.8
[0.8.7]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.8.7
[0.8.6]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.8.6
[0.8.5]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.8.5
[0.8.4]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.8.4
[0.8.3]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.8.3
[0.8.2]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.8.2
[0.8.1]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/ArtyProf/steamworks-ffi-node/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/ArtyProf/steamworks-ffi-node/releases/tag/v0.1.1
