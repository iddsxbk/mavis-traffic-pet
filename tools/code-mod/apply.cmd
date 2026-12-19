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
set "RUNNER=%~dp0run-node.cmd"
if not exist "%RUNNER%" set "RUNNER=%~dp0..\..\tools\code-mod\run-node.cmd"
if not exist "%RUNNER%" set "RUNNER=%USERPROFILE%\.minimax\plugins\mavis-traffic-pet\tools\code-mod\run-node.cmd"
if not exist "%RUNNER%" (
  echo [x] run-node.cmd not found.
  echo     Keep the whole tools\code-mod folder together.
  pause
  exit /b 1
)
rem Node.js is optional: run-node.cmd falls back to the runtime inside MiniMax Code.
echo ============================================================
echo   Mavis Traffic Pet - install the plugin floating panel hook
echo   launcher v2 - no Node.js required (falls back to the MiniMax Code runtime)
echo ============================================================
echo.
echo   1) repackage and verify all SHA256 digests (abort on mismatch)
echo   2) wait for MiniMax Code to quit (tray icon, right click, Quit)
echo   3) backup app.asar, replace, verify again, auto rollback on failure
echo   4) auto restart MiniMax Code
echo.
echo   Rollback anytime with restore.cmd
echo.
call "%RUNNER%" "%SCRIPT%" apply
if errorlevel 1 (
  echo.
  echo [x] Failed. Please send me the error output above.
  pause
  exit /b 1
)
echo.
echo [OK] Done. The Mavis avatar shows up in the bottom-right of Code.
pause
