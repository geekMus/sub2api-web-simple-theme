@echo off
setlocal
cd /d "%~dp0"

set "VITE_DEV_PROXY_TARGET=https://beichenapi.com"
set "VITE_DEV_PORT=3200"
set "VITE_CHECKER_OVERLAY=off"

set "OPEN_URL=http://localhost:3200/"
if /i "%~1"=="auth" set "OPEN_URL=http://localhost:3200/__dev/import-auth"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required.
  pause
  exit /b 1
)

if not exist "node_modules\vite\bin\vite.js" (
  echo Dependencies are not installed.
  echo Run: pnpm install --frozen-lockfile
  pause
  exit /b 1
)

powershell -NoProfile -Command "try { $null = Invoke-WebRequest -Uri 'http://127.0.0.1:3200/__dev/import-auth' -UseBasicParsing -TimeoutSec 2; exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  echo Local preview is already running: %OPEN_URL%
  start "" "%OPEN_URL%"
  exit /b 0
)

echo Starting local UI with live API: https://beichenapi.com
node "node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 3200 --strictPort --open "%OPEN_URL%"
if errorlevel 1 pause
