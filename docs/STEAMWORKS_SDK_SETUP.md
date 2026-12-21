# Steamworks SDK Setup Guide

This guide explains how to properly set up the Steamworks SDK redistributables for use with steamworks-ffi-node, in compliance with Valve's licensing requirements.

## ⚠️ Important Legal Notice

**The Steamworks SDK redistributables cannot be bundled with this package due to Valve's licensing terms.** Users must download and install the Steamworks SDK separately from Valve's official source.

## Quick Setup

### 1. Download Steamworks SDK

1. Visit the [Steamworks Partner site](https://partner.steamgames.com/)
2. Log in with your Steam account (you need to be a registered Steamworks developer)
3. Download the latest Steamworks SDK
4. Extract the downloaded archive

> **Note**: This package was built and tested with Steamworks SDK v1.64 and v1.65. Interface accessors are resolved dynamically at runtime, so older SDKs remain compatible — SDK 1.65-only functions (e.g. `isRunningOnSteamHardware()`, `isRunningUnderProton()`) simply log an error and return a safe default on older SDKs. v1.65 or later is recommended for the latest feature set.

### 2. Install SDK Redistributables

Copy the `redistributable_bin` folder from the Steamworks SDK to your project:

```
your-project/
├── steamworks_sdk/
│   └── redistributable_bin/
│       ├── win64/
│       │   └── steam_api64.dll
│       ├── steam_api.dll
│       ├── osx/
│       │   └── libsteam_api.dylib
│       ├── linux64/
│       │   └── libsteam_api.so
│       ├── linux32/
│       │   └── libsteam_api.so
│       ├── linuxarm64/
│       │   └── libsteam_api.so
│       └── androidarm64/
│           └── libsteam_api.so
├── package.json
└── your-app-files...
```

### 3. Verify Installation

Run this command to verify the SDK is properly installed:

```bash
npm run verify-sdk
```

This will check your steamworks_sdk installation and provide detailed feedback about any missing files or configuration issues.

> **Run this from inside `node_modules/steamworks-ffi-node`, not your own project root.**
> `npm run <script>` only looks at the *current* folder's `package.json` — since `verify-sdk` is defined in steamworks-ffi-node's own `package.json`, your project's `npm run verify-sdk` won't find it at all. From your project root:
> ```bash
> cd node_modules/steamworks-ffi-node
> npm run verify-sdk
> cd ../..
> ```
> This also isn't a cosmetic detail: the script searches `steamworks_sdk/` in its own folder, the parent, and the grandparent folder up — which only lands on *your* project's `steamworks_sdk/` folder when run from exactly `node_modules/steamworks-ffi-node` (one level up is `node_modules/`, two levels up is your project root). Running it from anywhere else checks the wrong directories entirely.

## Detailed Setup Instructions

### For Game Developers

1. **Get Steamworks Access**
   - Register as a Steamworks developer at [partner.steamgames.com](https://partner.steamgames.com/)
   - Complete the registration process and pay the one-time fee if required

2. **Download SDK**
   - Go to the "Downloads" section in Steamworks Partner
   - Download the latest Steamworks SDK (typically a .zip file)
   - Extract the archive to a temporary location

3. **Copy Redistributables**
   - Navigate to the extracted SDK folder
   - Find the `redistributable_bin` directory
   - Copy the entire `redistributable_bin` folder to your project's `steamworks_sdk/` directory

### For Open Source Projects / Contributors

If you're contributing to an open source project that uses steamworks-ffi-node:

1. **SDK Access Required**
   - You'll need your own Steamworks developer account to download the SDK
   - The redistributables cannot be shared or bundled due to licensing restrictions

2. **Development Setup**
   - Download the SDK using your own Steamworks account
   - Set up the folder structure as described above
   - Never commit the `steamworks_sdk/` folder to version control

3. **Testing**
   - Use Spacewar (App ID 480) for testing - it's free and available to all developers
   - Either create a `steam_appid.txt` file with content `480` OR pass `480` to `steam.init(480)`

## Supported Platforms and Files

### Windows
- **64-bit**: `steamworks_sdk/redistributable_bin/win64/steam_api64.dll`
- **32-bit**: `steamworks_sdk/redistributable_bin/steam_api.dll`

### macOS
- **Universal**: `steamworks_sdk/redistributable_bin/osx/libsteam_api.dylib`

### Linux
- **x64**: `steamworks_sdk/redistributable_bin/linux64/libsteam_api.so`
- **x86**: `steamworks_sdk/redistributable_bin/linux32/libsteam_api.so`
- **ARM64**: `steamworks_sdk/redistributable_bin/linuxarm64/libsteam_api.so`

### Android
- **ARM64**: `steamworks_sdk/redistributable_bin/androidarm64/libsteam_api.so`

## Project Structure Examples

### Basic Node.js Project
```
my-steam-game/
├── steamworks_sdk/
│   └── redistributable_bin/
│       ├── win64/steam_api64.dll
│       ├── steam_api.dll
│       ├── osx/libsteam_api.dylib
│       ├── linux64/libsteam_api.so
│       ├── linux32/libsteam_api.so
│       ├── linuxarm64/libsteam_api.so
│       └── androidarm64/libsteam_api.so
├── package.json
├── steam_appid.txt
└── src/
    └── main.js
```

### Electron Application
```
my-electron-app/
├── steamworks_sdk/
│   └── redistributable_bin/
│       └── [platform files...]
├── package.json
├── steam_appid.txt
├── src/
│   ├── main.js
│   └── renderer.js
└── dist/
    └── [built app...]
```

### Monorepo Setup
```
my-monorepo/
├── steamworks_sdk/
│   └── redistributable_bin/
│       └── [platform files...]
├── packages/
│   ├── game-client/
│   │   ├── package.json
│   │   └── src/
│   └── game-server/
│       ├── package.json
│       └── src/
└── steam_appid.txt
```

## Confirming the SDK Is Actually Working

`verify-sdk` only checks that the right *files* are in place — it can't tell you whether Steam itself accepted the connection. For that, you need to read the console output of your own game/script, especially in production or any environment where you're not sitting at a dev machine watching a terminal live.

### What a successful connection looks like

These lines come from the Steamworks SDK itself (`libsteam_api`), not from this library — they print **the moment `steam.init()` calls into the SDK**, regardless of debug mode, because the SDK writes them directly to stdout:

```
[S_API] SteamAPI_Init(): Loaded '/path/to/steamclient.dylib' OK.
Setting breakpad minidump AppID = 480
SteamInternal_SetMinidumpSteamID:  Caching Steam ID:  76561198237947418 [API loaded no]
```

Seeing `SteamAPI_Init(): Loaded '...' OK.` followed by a real Steam ID (not all zeros) is the clearest sign the connection is live — not just "no error was thrown".

### What a failed connection looks like

If the Steamworks SDK library itself couldn't even be found or loaded, you won't see any `[S_API]` lines at all — nothing is there yet to produce them. If the library loaded but Steam wasn't reachable (client not running, not logged in, wrong App ID), you'll see the SDK's own line followed by this library's own error block:

```
[S_API] SteamAPI_Init(): Could not determine Steam client install directory.
[Steamworks] ERROR: Failed to initialize Steam API: SteamAPI_Init() failed. Make sure Steam client is running and you're logged in.
[Steamworks] Make sure:
[Steamworks]    1. Steam client is running and you're logged in
[Steamworks]    2. Steamworks redistributable binaries are available
[Steamworks]    3. App ID is valid and game is in your library
```

This `[Steamworks] ERROR: ...` block always prints, regardless of debug mode — errors and warnings are never gated by `setDebug()`.

### Why you might not see any of this

These are plain `console.log`/`console.error` writes (or routed through `steam.setLogger()` if you've set one — see below) — if nothing is attached to your process's stdout/stderr, they go nowhere. This is the easy part to miss:

- **Launching your game by double-clicking it (or via the Steam client's Play button) usually has no visible console at all.** To actually see this output, run the executable directly from a terminal instead for this check — on Windows that's the `.exe` from a Command Prompt/PowerShell window, on macOS/Linux the actual binary from a shell.
- In Electron, this is the **main process's** terminal, not DevTools — `steam.init()` must run in the main process in the first place (see the [Electron Integration troubleshooting](../README.md#troubleshooting) in the main README).
- If you're writing these to a log file in production, make sure whatever you use to launch the app doesn't redirect/discard stdout before your own logging takes over.

### Getting more detail: `setDebug(true)`

By default, this library only ever prints warnings and errors (always visible) — successful, routine steps stay silent. Turn on debug mode to see those too:

```typescript
steam.setDebug(true);
```

With it on, a successful `init()` additionally logs lines like:

```
[Steamworks] Initializing Steam API...
[Steamworks] Steam API initialized successfully!
[Steamworks] Connected to Steam for App ID: 480
```

Call `setDebug(true)` **before** `steam.init()` to catch every message from the very first call, including any early failures.

### Sending all of this somewhere other than the console

`steam.setLogger(logger)` redirects every message this library itself produces — debug, info, warnings, and errors — to any logger with `debug`/`info`/`warn`/`error` methods (pino, winston, electron-log, your own file writer, etc.), instead of the console. Call it before `init()` to capture everything from the start. See the "Custom logger support" section of the main [README](../README.md) for the full API.

Note the one thing it does **not** capture: the raw `[S_API] ...` / `Setting breakpad ...` lines above come directly from the Steamworks SDK's own native code, not from this library, so they always go straight to stdout — `setLogger()` has no way to intercept those.

## Troubleshooting

### "Steamworks SDK library not found" Error

This error means the redistributables are not properly installed. Check:

1. ✅ The `steamworks_sdk/redistributable_bin` folder exists in your project root
2. ✅ Platform-specific libraries are in the correct subfolders
3. ✅ File permissions allow reading the library files
4. ✅ You're running from the correct working directory

### "Cannot find function 'SteamAPI_Init'" Error

This usually indicates:
- Wrong library architecture (32-bit vs 64-bit)
- Corrupted or incomplete SDK download
- Incompatible SDK version

**Solution**: Re-download the latest Steamworks SDK and replace the redistributables.

### Permission Issues (macOS/Linux)

If you get permission errors:
```bash
# Make library executable
chmod +x steamworks_sdk/redistributable_bin/osx/libsteam_api.dylib
chmod +x steamworks_sdk/redistributable_bin/linux64/libsteam_api.so
```

## Version Compatibility

- **steamworks-ffi-node v0.5.x**: Compatible with Steamworks SDK v1.58+
- **Always use the latest** Steamworks SDK from Valve for best compatibility
- **Check release notes** for any breaking changes in new SDK versions

## Legal Compliance

### ✅ Allowed
- Downloading SDK with your own Steamworks developer account
- Using redistributables in your own games
- Distributing your game with embedded redistributables

### ❌ Not Allowed
- Redistributing SDK files in npm packages
- Sharing SDK files with non-developers
- Using SDK without proper Steamworks registration

### 📋 Requirements for Distribution
- Register as Steamworks developer
- Agree to Steamworks SDK license
- Include redistributables only with your shipped game

## Support

If you encounter issues:

1. **Check this guide** for common solutions
2. **Verify SDK installation** using the verification script above
3. **Check what your console is actually telling you** — see [Confirming the SDK Is Actually Working](#confirming-the-sdk-is-actually-working)
4. **Update to latest SDK** from Valve
5. **Open an issue** at [steamworks-ffi-node GitHub](https://github.com/ArtyProf/steamworks-ffi-node/issues)

For Steamworks SDK licensing questions, contact Valve directly through the Steamworks Partner portal.

---

**Note**: This package is not affiliated with Valve Corporation. Steamworks is a trademark of Valve Corporation.