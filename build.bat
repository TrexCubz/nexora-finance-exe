@echo off
setlocal EnableExtensions
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js 22.15 or later is required on the build machine. & exit /b 1)
call npm ci --include=dev --no-audit --no-fund || exit /b 1
call npm run desktop:dist || exit /b 1
echo Installer output: %CD%\release\
