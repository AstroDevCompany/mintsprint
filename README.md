# MintSprint — System Health & Light Security

MintSprint is a performance-first system health, cleanup, and light security companion built with Tauri v2 and a React + Tailwind UI. It keeps scans fast, safe, and low-overhead while offering a cohesive desktop experience for Windows and macOS.

## Core Capabilities

- **Temp & Cache Cleaner** — Whitelisted, safe-only cleanup with animated counters and category bulk selection (temp, caches, logs).
- **Big Unused File Scanner** — Parallel recursive scan with size/age filters and treemap-ready results.
- **Resource Monitor** — Lightweight sampler with spike detection, ring buffer history, and “last resource hog” callout.
- **Optimization Suggestions** — Rule-based hints tied to monitors, disk findings, and temp thresholds.
- **Startup Manager** — Manage login items / Run keys with smooth toggles and suspicious-startup highlighting.
- **Security Center** — Light posture checks (firewall/Defender/Gatekeeper), temp-exec heuristics, startup anomalies; manual “deep scan” + background monitoring toggle.
- **Dev-Aware Cleaner** — Detects build artifacts (node_modules, .next, target, venv, etc.) with grouped cleanup.
- **Health Report** — On-demand summary of spikes, big files, temp caches, security posture, and suggestions.
- **Tray & Background** — Optional background scanning with tray icon and “close to tray” behavior for continuous monitoring.
- **Update Awareness** — Optional check-on-launch updater that pings a remote VERSION file and links to MintFlow product downloads.

## Product Values

- **Performance first**: parallel filesystem work, cached summaries, minimal UI overhead, async Rust commands.
- **Safety first**: whitelisted paths, protected system directories, no elevated privileges or shell-y deletes.
- **Clarity**: high-contrast dark UI with mint accents, clear status pills, and explicit confirmation states.

## Tech Stack

- **Shell**: Tauri v2 (Rust backend, tray enabled)
- **UI**: React + TypeScript, Vite, TailwindCSS, Framer Motion, Lucide, Recharts
- **Rust crates**: sysinfo, rayon, walkdir, directories, serde, tokio (timers), tauri tray-icon feature

## Running the App

```bash
npm install
npm run dev          # Vite dev server for the UI
npm run tauri dev    # Desktop app in dev mode

npm run build        # Build UI
npm run tauri build  # Production desktop bundle

cargo check          # Backend type check
```

## Background & Tray Behavior

- Enable **Background scans** in Settings to keep resource and security checks running even when the window is closed.
- When background scans are on, closing the window hides MintSprint to the tray (not quitting). Click the tray icon to restore.
- Disable **Keep tray icon** if you want explicit shutdown on window close.

## Security & Safety Guidelines

- All cleanup operations stay within whitelisted temp/cache/dev artifact paths; protected system locations are rejected.
- No admin/root is requested; actions are user-scope only.
- Scans avoid risky shell execution; OS-specific logic is static and sanitized.
- Confirm deletes via UI; background scans are opt-in via settings.

## Project Structure (key pieces)

- `src-tauri/src/` — Rust commands (cleanup, scans, monitor, security, startup, profile).
- `src/` — React UI, pages, API bindings, theming, and charting.
- `tauri.conf.json` — Window config, build hooks, tray-enabled Tauri setup.

Enjoy a fast, responsible desktop assistant from **MintFlow Technologies**.
