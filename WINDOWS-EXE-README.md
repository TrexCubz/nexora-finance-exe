# NEXORA for Windows

NEXORA is an Electron desktop app for monitoring Bitcoin market data. It bundles both its Next.js server and exchange worker. Both run only on loopback and stop when the NEXORA desktop app closes. An installed copy does not need Node.js, npm, PowerShell or a separate server.

## Install

Use the Windows x64 `NEXORA-Setup-1.0.0.exe`, then open **NEXORA** from the Start menu or desktop shortcut. To remove it, use Windows **Installed apps**. This project does not include a publisher code signing certificate. A managed device may require an authorised build or administrator approval even though it no longer compiles SWC. Do not disable or bypass Windows security controls.

The dashboard opens without exchange connectivity. Live quotes require internet access to the upstream WebSocket feeds. Coinbase's USD and Binance's USDT are separate instruments. The chart uses real prices observed during the current session; it does not synthesise historical prices. This source includes no order execution, account login, positions, or AI panel. No real funds are handled. The Supabase and Dash0 integrations are optional and no credentials ship with the app. The Web SDK is only enabled by explicit build-time configuration.

If startup fails, inspect `%APPDATA%\NEXORA\startup.log` for the last launch. The app does not copy a user's private `.env` files into the installer.

## Build on Windows CI

The **NEXORA Windows installer** workflow in `.github/workflows/windows-installer.yml` targets Windows Server 2025 x64. It first runs the project tests, then installs clean dependencies on Windows, builds the Next.js production output, stages the worker and web server, creates an NSIS installer, installs it into a temporary directory, and opens the resulting `NEXORA.exe`. The smoke test verifies that Electron rendered the dashboard, loaded its assets, reached both local services, and displayed a deterministic quote from a local WebSocket test feed. The workflow uploads the installer, SHA-256 sum, tracked-source ZIP, and a smoke report. The workflow definition is not itself evidence of a run.

For a development or CI machine that permits native builds, run `npm ci --include=dev`, then `npm run desktop:dist` (Node.js 22.15+). If just running the source tests, also install Bun, then run `npm run build`, `npm run typecheck`, `npm test`, and `npm run test:e2e`. The `.bat` launchers are optional conveniences for build machines, not installation prerequisites.
