@echo off
chcp 65001 >nul
setlocal
set "SCRIPT=%~dp0patch-code.mjs"
if not exist "%SCRIPT%" set "SCRIPT=%~dp0..\..\tools\code-mod\patch-code.mjs"
if not exist "%SCRIPT%" set "SCRIPT=%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\tools\code-mod\patch-code.mjs"
if not exist "%SCRIPT%" (
  echo [x] patch-code.mjs not found.
  echo     Keep this file inside the tools\code-mod folder of the plugin.
  pause
  exit /b 1
)
for %%I in ("%SCRIPT%") do cd /d "%%~dpI"
where node >nul 2>nul
if errorlevel 1 (
  echo [x] node not found. Please install Node.js first.
  pause
  exit /b 1
)
echo ============================================================
echo   Mavis Traffic Pet - install the plugin floating panel hook
echo ============================================================
echo.
echo   1) repackage and verify all SHA256 digests (abort on mismatch)
echo   2) wait for MiniMax Code to quit (tray icon, right click, Quit)
echo   3) backup app.asar, replace, verify again, auto rollback on failure
echo   4) auto restart MiniMax Code
echo.
echo   Rollback anytime with restore.cmd
echo.
node "%SCRIPT%" apply
if errorlevel 1 (
  echo.
  echo [x] Failed. Please send me the error output above.
  pause
  exit /b 1
)
echo.
echo [OK] Done. The Mavis avatar shows up in the bottom-right of Code.
pause
