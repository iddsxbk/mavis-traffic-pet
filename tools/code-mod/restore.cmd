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
echo   Rollback the MiniMax Code app.asar to its original state
echo   launcher v2 - no Node.js required (falls back to the MiniMax Code runtime)
echo ============================================================
echo.
echo   1) verify the backup package
echo   2) wait for MiniMax Code to quit
echo   3) restore the original app.asar
echo.
call "%RUNNER%" "%SCRIPT%" restore
if errorlevel 1 (
  echo.
  echo [x] Failed. The backup package may be broken, send me the log.
  pause
  exit /b 1
)
echo.
echo [OK] Rolled back. Just open MiniMax Code again.
pause
