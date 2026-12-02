@echo off
rem ---------------------------------------------------------------------------
rem  simplepos - start the POS on this Windows PC
rem  Needs Node.js 18+ (https://nodejs.org). First run installs dependencies.
rem  Uses DATABASE_URL from .env if present (e.g. Neon), otherwise a local
rem  embedded database in the .data folder.
rem  Close this window to stop the POS.
rem ---------------------------------------------------------------------------
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if not errorlevel 1 goto :node_ok
echo Node.js was not found. Install it from https://nodejs.org (LTS) and try again.
pause
exit /b 1
:node_ok

if exist "node_modules\pg" goto :deps_ok
echo Installing dependencies (first run only)...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo npm install failed.
  pause
  exit /b 1
)
:deps_ok

if exist ".data\pglite" goto :run
if exist ".env" goto :run
echo Creating a local database with demo data...
call node scripts\seed-demo.js

:run
start "" "http://127.0.0.1:8080/login.html"
node dev-server.js
pause
