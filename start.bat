@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. Install it from https://nodejs.org and start this file again.
  pause
  exit /b 1
)
if not exist node_modules call npm install
if errorlevel 1 (
  echo The install failed. See the message above.
  pause
  exit /b 1
)
if not exist src call npm run setup
call npm start
pause
