@echo off
setlocal EnableExtensions
cd /d "%~dp0"
call npm ci --include=dev --no-audit --no-fund || exit /b 1
call npm run build || exit /b 1
call npm run desktop:prepare || exit /b 1
call npm run desktop:dev
exit /b %errorlevel%
