# Project 4Edstudio Launcher — Implementation Plan

**Goal:** Build, test, visually QA, and package the complete **Project 4Edstudio** Minecraft Roleplay Companion Launcher (Option B) at `D:\4Edstudio-Launcher` for Windows & macOS, plus Developer Pack Publisher CLI, GitHub Actions CI/CD, and bilingual setup docs.

**Spec:** `docs/superpowers/specs/2026-12-29-4edstudio-launcher-design.md`

**Tasks:**
1. Initialize repo, generate real brand icons from official `4ED Studio` logo, scaffold Electron + Vite + React + TS + Tailwind v4 project.
2. Shared contracts, validation, path traversal guard, and Auto-RAM helper (`src/shared/`).
3. Pure TypeScript Minecraft NBT `servers.dat` reader/writer (`src/main/nbt-servers.ts`).
4. Cross-platform paths, atomic `launcher_profiles.json` patcher, running-process guard, and Official Launcher opener.
5. Smart Mod & Config Sync Engine (`sync` vs `seed-once` + SHA-256 + retry + preserved paths).
6. Auto Java Provisioning (Adoptium JRE) & Multi-Loader Installer (`@xmcl/installer` Vanilla/Fabric/Forge/NeoForge).
7. Live Server Ping, Crash Reporter (Discord Webhook multipart), Remote Config cache fallback, Settings store, Discord RPC, and Windows/macOS Updater.
8. Sync Orchestrator, IPC handlers, Electron main process, and typed Preload bridge.
9. Cool Black & Pink Studio UI (anti-AI-slop, real logo, bilingual Thai-friendly UX).
10. Developer Pack Publisher CLI (`tools/pack-publisher`), `pack-example/`, `.github/workflows/release.yml`, and `docs/SETUP.md`.
11. End-to-end verification: Vitest, TypeScript, `electron-vite build`, `pack:build`, `electron-builder --win --dir`, and browser visual UI audit.
12. Independent code review pass, fixes, and final verification.
