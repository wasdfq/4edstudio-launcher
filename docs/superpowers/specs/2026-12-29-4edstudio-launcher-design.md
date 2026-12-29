# Project 4Edstudio — Minecraft Roleplay Launcher Design

**Date:** 2026-12-29  
**Project Directory:** `D:\4Edstudio-Launcher`  
**Target Platforms:** Windows (`.exe` NSIS installer) & macOS (`.dmg`, built via GitHub Actions)

---

## 1. Intent & Why

**Project 4Edstudio** needs a dedicated Minecraft Roleplay launcher built around one core principle: **effortless for both developers and players**, ready to ship immediately without waiting for Mojang Azure Client ID approval.

- **For players:** Open **4Edstudio Launcher**, click **Sync & Play**, and the app automatically installs the exact required Java runtime, Minecraft version, mod loader, and synced modpack into an isolated 4Edstudio game folder, registers a ready-to-play **Project 4Edstudio** profile (with RAM, Java path, and the 4Edstudio icon pre-configured) in the **Official Minecraft Launcher**, pins the Roleplay server IP at the top of `servers.dat`, and opens the Official Minecraft Launcher for secure Microsoft-authenticated play.
- **For developers:** Zero-rebuild server operations. Changing the Minecraft version, switching mod loaders (`fabric` / `forge` / `neoforge` / `vanilla`), updating mods/configs, changing the server IP, posting news, or toggling maintenance mode all happen by editing GitHub-hosted files—never by rebuilding or redistributing the launcher binary.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. **Official Minecraft Launcher Integration (Option B — User-Selected):**
   - Requires zero Mojang Azure App approval and zero password/token handling inside the 4Edstudio app (players authenticate solely inside Mojang's official launcher).
   - Installs/verifies the requested Minecraft version + mod loader (`fabric`, `forge`, `neoforge`, or `vanilla`) into the standard Official Minecraft data directory (`%APPDATA%\.minecraft` on Windows, `~/Library/Application Support/minecraft` on macOS) so the Official Minecraft Launcher recognizes the version natively.
   - Keeps all 4Edstudio modpack files (`mods/`, `config/`, `servers.dat`, `options.txt`, `logs/`, etc.) cleanly isolated in `<userData>/game/` so they never collide with the player's normal `.minecraft` installation.
   - Safely patches `launcher_profiles.json` to upsert the `Project 4Edstudio` profile (setting `lastVersionId`, isolated `gameDir`, `javaArgs` with selected RAM, `javaDir` pointing to the matching Adoptium JRE, base64 4Edstudio logo `icon`, and current `lastUsed` timestamp so it is auto-selected in the Official Minecraft Launcher).
   - Detects if the Official Minecraft Launcher is currently running before patching `launcher_profiles.json` (prompting the player to close it—or closing it on confirmation—so the Official Launcher does not overwrite our profile update).
   - Automatically writes/updates `<userData>/game/servers.dat` (Minecraft NBT format) to pin the Roleplay server IP/port at index 0 while preserving any other entries in that isolated list.
   - Automatically launches the Official Minecraft Launcher on Windows (supporting Microsoft Store / WindowsApps UWP Launcher, Legacy Win32 `MinecraftLauncher.exe`, and user-configured custom path) and macOS (`/Applications/Minecraft.app` or user-configured path).
2. **Config-Driven Multi-Loader Runtime:** A remote `config.json` on GitHub defines `minecraftVersion`, `modLoader`, `loaderVersion`, and `javaVersion`. Switching versions or loaders requires no launcher code changes.
3. **Auto Java Provisioning:** Automatically downloads the matching Eclipse Temurin (Adoptium) JRE for the user's OS/architecture into `<userData>/runtimes/java-<version>/` and binds it to the profile's `javaDir`.
4. **Smart Mod & Config Sync (`sync` vs `seed-once`):**
   - Verifies `"sync"` files (mods, enforced server configs) by SHA-256 and downloads only missing or changed files. Removes stale/unlisted files inside `managedDirs`.
   - Supports `"seed-once"` files (e.g., default voice-chat, minimap, HUD, or keybind configs) that are downloaded only if missing locally, so player tweaks are never overwritten on updates.
   - Always preserves player-owned paths (`options.txt`, `resourcepacks/`, `shaderpacks/`, `screenshots/`, `saves/`).
5. **Player Self-Service Utilities:**
   - Automatic RAM allocation based on system memory + simple RAM slider in Settings.
   - **1-Click Repair** to re-verify hashes and re-download corrupted/missing `"sync"` files (plus optional checkbox to reset `"seed-once"` default configs).
   - **1-Click Crash Report** (scans `<userData>/game/logs/latest.log` and newest `<userData>/game/crash-reports/*.txt`, bundles system/RAM/pack version summary, sends to a configured Discord Webhook via `multipart/form-data` or copies a clean summary to clipboard).
   - Live Server Status (direct TCP Minecraft Server List Ping showing Online/Offline + player count + MOTD) and News/Announcements feed.
   - Discord Rich Presence (optional, driven by `config.json`).
   - Quick Links (Discord, Rules/Wiki, Website).
6. **Developer Tooling & GitHub Distribution:**
   - CLI helper (`tools/pack-publisher`) that scans `pack-source/sync/` and `pack-source/seed/`, computes SHA-256 hashes, optionally merges external CDN URLs (e.g., Modrinth), generates `manifest.json`, and publishes GitHub Releases (`--latest=false` for single-repo safety).
   - Launcher updates: Windows uses `electron-updater` silent auto-update via GitHub Releases; unsigned macOS checks GitHub Releases API and displays an in-app **"Update Available → Download `.dmg`"** action (and supports Squirrel.Mac automatically if Apple signing certs are provided later).
   - GitHub Actions CI/CD workflow building Windows `.exe` (`windows-latest`) and macOS `.dmg` (`macos-latest`) on `v*` tags.

### Non-Goals
- No built-in Microsoft OAuth login flow or token storage in v1 (delegated to Official Minecraft Launcher; architecture remains modular if direct login with an approved Azure Client ID is ever added in v2).
- No offline/cracked launch support.
- No general-purpose multi-instance or CurseForge/Modrinth modpack browser.
- No Linux distribution in v1.

### Anti-Goals (Failure Conditions)
- **No AI-looking imagery or artwork:** Never ship AI-generated character illustrations, generic AI fantasy/cyberpunk art, or stock AI slop anywhere in the UI. Visual design must rely on the user's real **4Edstudio logo**, crisp typography, intentional geometric/architectural Black & Pink styling, and an optional remote slot for **real in-game Minecraft screenshots/renders** supplied by 4Edstudio.
- **No hardcoded Minecraft/loader versions:** Upgrading seasons or switching between Fabric, Forge, NeoForge, and Vanilla must never require editing launcher code.
- **No destructive edits to player's `.minecraft`:** Never delete or alter the player's existing vanilla saves, personal mods, or other launcher profiles inside `.minecraft`.

---

## 3. Visual Direction & User Experience

- **Brand:** `Project 4Edstudio`
- **Official Logo Asset (User-Provided):** Custom black geometric monogram (`4ED Studio`) on soft rose-orchid pink (`C:/Users/phitt/.gemini/antigravity/brain/e00e9bc1-de92-42e5-98d6-7028972e675d/.user_uploaded/media_1798548153261_c1f75725.png`, bundled into `build/` for `.ico`/`.icns` app icons, `src/renderer/assets/logo.png` for UI branding, and resized base64 PNG for the Official Minecraft Launcher profile icon).
- **Theme (User-Specified):** **Cool Black & Pink** — sleek, high-contrast studio identity with zero AI artwork.
  - *(Builder's Call)* Deep obsidian black base (`#0A0A0D` / `#111116`), crisp elevated panels (`#18181F`) with subtle borders (`rgba(255,255,255,0.08)`), signature rose-orchid pink accents harmonized with the official logo (`#F29BD9` highlight / `#E85DB8` primary action & controlled glow), crisp white primary text (`#F5F5F7`), muted zinc secondary text (`#9898A6`).
  - *(Builder's Call)* Subtle geometric SVG grid/line-art backdrop echoing the logo's architectural strokes; optional `heroImageUrl` (for real in-game screenshots) and `accentColor` override in `config.json`.
- **Window & Navigation (Builder's Call):**
  - Compact frameless desktop window (`~1100×680`, min `960×600`) with custom minimal titlebar and bilingual Thai-friendly UX (crisp short English button labels like `SYNC & PLAY`, `SETTINGS`, `REPAIR` paired with clear everyday Thai status, step guidance, and error messages).
  - **Home View:**
    - Top/Left branding with the official **4Edstudio logo**, optional read-only player badge (if an active display name is safely readable from `.minecraft/launcher_accounts.json`, otherwise clean studio status badge — never reading auth tokens), navigation (`Home`, `Settings`), and Quick Links (`Discord`, `Rules`, `Web`).
    - Hero panel: Live Server Status pill (Online/Offline + `players/max` + latency), Server IP copy chip, Maintenance notice banner (locks Sync & Launch for regular players when active), Latest News & Patch Notes cards.
    - Bottom action bar: Prominent **SYNC & PLAY** button (transforms into live progress bar across stages: `เช็กอัปเดต → โหลด Java → ติดตั้งตัวรันมอด → ซิงก์มอด → อัปเดตโปรไฟล์ → เปิด Minecraft Launcher`), plus a clear brief 1-line hint after opening ("เปิด Minecraft Launcher แล้ว — กด Play ที่โปรไฟล์ Project 4Edstudio ได้เลย!").
  - **Settings View:**
    - RAM slider (with `Auto` recommendation based on OS total RAM).
    - Official Minecraft Launcher path & `.minecraft` path (auto-detected, with Browse override if installed in a custom path).
    - **Repair Files** button (plus optional "Reset Default Configs" toggle for `"seed-once"` files).
    - **Open Game Folder** button (`<userData>/game/`).
    - **Send Crash Report** button (opens crash report preview modal with **Send to Staff Discord** + **Copy Log**).
    - Staff Maintenance Bypass toggle/key (only unlocked if user matches `maintenance.allowedNames` or enables dev test mode, so staff can test packs during maintenance).
    - Launcher version + **Check for Updates** (triggers silent update on Windows or `.dmg` download link on unsigned macOS).

---

## 4. Technical Architecture

- **Framework (User-Approved):** **Electron + React + TypeScript** (Vite + Tailwind CSS, packaged with `electron-builder`).
- **Minecraft Installation Engine (Builder's Call):** `@xmcl/installer` & `@xmcl/core` to download and install Vanilla Minecraft assets/libraries/version JSONs and Fabric / Forge / NeoForge loaders cleanly into the Official `.minecraft` directory, ensuring 100% compatibility with the Official Minecraft Launcher.
- **NBT Writer (Builder's Call):** Lightweight TypeScript NBT serializer/deserializer (`prismarine-nbt` or clean zero-dep NBT module) to safely read/upsert `Project 4Edstudio` at index 0 of `<userData>/game/servers.dat` without corrupting existing entries.
- **Profile Patcher & Running-Process Guard (Builder's Call):**
  - Before modifying `launcher_profiles.json`, checks running processes (`tasklist` on Windows / `pgrep` on macOS) for `Minecraft.exe` / `MinecraftLauncher.exe` / `Minecraft`. If running, prompts the player cleanly to close the Official Minecraft Launcher (with a 1-click "Close & Continue" button or manual retry) before writing.
  - Always writes `launcher_profiles.json` atomically (`write temp → backup .bak → rename`) so the player's existing profiles can never be corrupted.
- **Process Isolation & Security (Builder's Call):** `contextIsolation: true`, `nodeIntegration: false`, strictly typed preload bridge (`window.launcherAPI`). Rejects any manifest file path with path traversal (`..` or absolute paths).
- **Server Status Ping (Builder's Call):** Direct Minecraft Server List Ping (SLP) over TCP in Electron main process (supports SRV DNS records and custom ports).
- **Discord Rich Presence (Builder's Call):** Optional `discord-rpc` driven by `config.json`; silently disabled if Discord is not running or `clientId` is empty.
- **Auto-Update & CI/CD (Builder's Call):**
  - Windows: `electron-updater` targeting GitHub Releases (NSIS `.exe`).
  - macOS: GitHub Releases version check + in-app `.dmg` download button for unsigned builds (automatically uses `electron-updater` if Apple Developer signing secrets are configured in CI).
  - `.github/workflows/release.yml` builds Windows `.exe` (`windows-latest`) and macOS `.dmg` (`macos-latest`) on `v*` git tags.

---

## 5. GitHub-Hosted Remote Data Contract

- **Repository Setup (Builder's Call — Public Repo Recommended):**
  - Use **Public GitHub repositories** so players can download `config.json`, `manifest.json`, and modpack assets directly from GitHub for free with zero relay server required.
  - Recommended 2-repo split: `4edstudio-launcher` (launcher source + app `.exe`/`.dmg` releases) and `4edstudio-pack` (remote `config.json`, `manifest.json`, and `pack-*` releases).
  - If using a single repo instead, `tools/pack-publisher` enforces `--latest=false` on `pack-*` releases so `electron-updater` never mistakes a modpack release for a launcher binary update.

### `config.json` (Developer-Editable Remote Config)
```json
{
  "projectName": "Project 4Edstudio",
  "server": {
    "name": "Project 4Edstudio RP",
    "host": "play.4edstudio.example",
    "port": 25565,
    "pinToServerList": true
  },
  "maintenance": {
    "enabled": false,
    "message": "",
    "allowedNames": []
  },
  "runtime": {
    "minecraftVersion": "1.20.1",
    "modLoader": "fabric",
    "loaderVersion": "0.16.9",
    "javaVersion": 17
  },
  "manifestUrl": "https://raw.githubusercontent.com/<owner>/<pack-repo>/main/manifest.json",
  "theme": {
    "accentColor": "#E85DB8",
    "heroImageUrl": ""
  },
  "links": {
    "discord": "https://discord.gg/example",
    "rules": "https://example.com/rules",
    "website": ""
  },
  "discordRpc": {
    "enabled": true,
    "clientId": "",
    "details": "Project 4Edstudio",
    "state": "Roleplay Server"
  },
  "crashReport": {
    "webhookUrl": ""
  },
  "news": [
    {
      "id": "season-1",
      "title": "ยินดีต้อนรับสู่ Project 4Edstudio",
      "date": "2026-12-29",
      "tag": "ANNOUNCEMENT",
      "summary": "อัปเดตมอดพร้อมแล้ว กด Sync & Play เพื่อเริ่มผจญภัยได้เลย",
      "url": ""
    }
  ]
}
```

### `manifest.json` (Generated by Developer CLI)
```json
{
  "packVersion": "1.0.0",
  "generatedAt": "2026-12-29T12:00:00Z",
  "managedDirs": ["mods"],
  "preservedPaths": [
    "options.txt",
    "resourcepacks",
    "shaderpacks",
    "screenshots",
    "saves"
  ],
  "files": [
    {
      "path": "mods/example-mod-1.0.0.jar",
      "sha256": "<64-char-hex>",
      "size": 123456,
      "policy": "sync",
      "url": "https://github.com/<owner>/<pack-repo>/releases/download/pack-1.0.0/example-mod-1.0.0.jar"
    },
    {
      "path": "config/voicechat/voicechat-client.properties",
      "sha256": "<64-char-hex>",
      "size": 512,
      "policy": "seed-once",
      "url": "https://github.com/<owner>/<pack-repo>/releases/download/pack-1.0.0/voicechat-client.properties"
    }
  ]
}
```

### Sync & Launch Pipeline
1. Fetch `config.json` (gracefully show offline warning if unreachable).
2. Check `maintenance.enabled` (allow bypass if player matches `maintenance.allowedNames` or enables staff test mode).
3. Fetch `manifest.json` from `config.manifestUrl`.
4. Ensure required Adoptium `javaVersion` is installed in `<userData>/runtimes/java-<version>/`.
5. Install/verify Minecraft `minecraftVersion` + `modLoader` (`fabric` / `forge` / `neoforge` / `vanilla`) in the Official `.minecraft` directory.
6. Sync files under `<userData>/game/`:
   - `"sync"` files: verify SHA-256, download if missing or mismatched.
   - `"seed-once"` files: download only if missing (unless user triggers Repair with "Reset Default Configs").
   - Clean up unlisted files in `managedDirs`, strictly skipping `preservedPaths`.
7. Upsert `Project 4Edstudio` server entry at index 0 of `<userData>/game/servers.dat`.
8. Check if Official Minecraft Launcher is running; if clear, atomically upsert the `Project 4Edstudio` profile in `launcher_profiles.json` (with 4Edstudio logo icon, RAM `javaArgs`, `javaDir`, isolated `gameDir`, `lastVersionId`, `lastUsed`).
9. Launch the Official Minecraft Launcher and display clear confirmation.

### Developer Pack Publisher CLI (`tools/pack-publisher`)
- `npm run pack:build -- --version 1.0.0 --repo <owner>/<pack-repo>`
  - Scans `pack-source/sync/` (emits `"policy": "sync"`) and `pack-source/seed/` (emits `"policy": "seed-once"`), computes SHA-256 & byte size, optionally merges external URLs from `pack-source/external-mods.json` (e.g., Modrinth CDN URLs), and writes `manifest.json`.
- `npm run pack:publish -- --version 1.0.0 --repo <owner>/<pack-repo>`
  - Publishes release tag `pack-1.0.0` via GitHub CLI (`gh release create --latest=false`) and uploads all local assets cleanly (naming release assets safely to avoid collisions across subdirectories).

---

## 6. Operational Notes & Builder's Calls

- **Public GitHub Repo (Builder's Call):** Assumed Public repos (`4edstudio-launcher` + `4edstudio-pack`) so players download updates directly from GitHub for free without a custom backend server.
- **Crash Report Webhook (Builder's Call):** Sends `multipart/form-data` directly to a Discord Webhook (`payload_json` + `.txt` log file) when `crashReport.webhookUrl` is set, with 1-click Copy Crash Summary always available. `docs/SETUP.md` will also include an optional 20-line Cloudflare Worker relay snippet in case the studio wants to hide the raw Discord Webhook URL from public `config.json`.
- **macOS Code Signing (Builder's Call):** GitHub Actions builds unsigned/ad-hoc `.dmg` by default (showing an in-app update download link on macOS), with optional Apple signing env vars pre-wired in the workflow.
- **Leaving to the Builder (Implementation Details):** Exact React component breakdown, IPC channel definitions, Tailwind styling tokens, download concurrency/retry backoff tuning, and unit/integration test suite structure.
