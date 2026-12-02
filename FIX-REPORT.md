# NEXORA startup crash fix

## Original issue
Installed NEXORA.exe showed "The web service exited unexpectedly (1)" and startup.log showed
`Cannot find module '@nexora/telemetry/preload.cjs'` from resources/server/desktop-service.cjs, for both services.

## Root cause (reproduced)
`electron-builder` silently drops every `node_modules` directory when copying `extraResources`
(an explicit `filter` does not change this). `release-server/` contained `node_modules` (next, pg, pino,
@dash0/opentelemetry, @nexora/telemetry), but the installed `resources/server/` held only `apps/`,
`packages/`, `desktop-service.cjs` and `package.json`. The first `require` of a package failed.
This was reproduced locally with `electron-builder --win dir` before the fix.

## Changes
- `scripts/desktop-service.cjs`: loads `telemetry/preload.cjs` via an explicit `__dirname` path; fails loudly if missing.
- `scripts/prepare-desktop.cjs`: copies the telemetry bootstrap (`preload.cjs`, `instrumentation-config.cjs`, `package.json`, `dist/`)
  to `server/telemetry/` (and keeps `node_modules/@nexora/telemetry` because app code imports it by name);
  traces telemetry runtime dependencies; validates the staged bundle.
- `scripts/after-pack.cjs` (new): electron-builder `afterPack` hook that copies `release-server` into
  `resources/server` itself, so `node_modules` survives, then re-validates the packaged copy. `extraResources` removed.
- `scripts/validate-server.cjs` (new, `npm run desktop:validate`): checks required files, that next/pg/pino/@dash0/@nexora
  resolve inside the bundle, that `preload.cjs` actually loads, and that no `.env`/key files are bundled.
  `desktop:package` runs it before building the installer.
- `scripts/verify-windows-install.ps1`: after the installed-app smoke test, validates the installed server folder and fails on
  MODULE_NOT_FOUND / "exited unexpectedly" in startup.log.
- Telemetry privacy code, UI, features and market-data service are unchanged. No new dependencies.
- Already correct and left alone: Electron waits for web `/api/health` before showing the window; a market-data failure is
  logged and does not block the dashboard; both children are killed on quit; the web port is allocated on loopback;
  logs go to `%APPDATA%\NEXORA\startup.log`.

## Test results (Linux x64 sandbox)
- `npm ci --include=dev`, `npm run build`, `npm run typecheck`: pass
- `npm test` (bun): 9 + 7 + 5 pass; `npm run test:e2e`: 33/33 pass
- `desktop:prepare` + `electron-builder --win dir`: packaged `resources/server` now contains node_modules; validator passes on it
- Ran `desktop-service.cjs web` and `market-data` with plain Node from the packaged folder: web `/api/health` = ok, title NEXORA, worker listening
- `npm run desktop:smoke` (Linux Electron, xvfb): PASSED (dashboard, hydrated, CSS, logo, live price, chart; no missing-module errors)

## NOT tested
- The Windows NSIS installer was NOT built here (NSIS packaging requires Wine/Windows) and no installed NEXORA.exe was launched.
  Do not treat the installer as verified until the Windows run below passes.

## Build on Windows x64
```
npm ci --include=dev --no-audit --no-fund
npm run build
npm run typecheck
npm test
npm run desktop:prepare
npm run desktop:package
pwsh ./scripts/verify-windows-install.ps1
```
Or run the existing GitHub Actions workflow "NEXORA Windows installer" (windows-2025): it builds, silently installs,
launches the installed EXE through the smoke test, now also validates the installed server folder and startup.log,
and uploads `NEXORA-Setup-1.0.0.exe` and `SHA256SUMS.txt`.
