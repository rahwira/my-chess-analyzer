@echo off
REM One-command start for Windows: installs (first time), builds, and serves the app.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing packages ^(first time only^)...
  call npm install
)
echo Building...
call npm run build
echo.
echo Open http://localhost:4173 in Chrome. Press Ctrl+C to stop.
call npx vite preview --port 4173 --host
