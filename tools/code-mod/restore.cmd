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
echo   Rollback the MiniMax Code app.asar to its original state
echo ============================================================
echo.
echo   1) verify the backup package
echo   2) wait for MiniMax Code to quit
echo   3) restore the original app.asar
echo.
node "%SCRIPT%" restore
if errorlevel 1 (
  echo.
  echo [x] Failed. The backup package may be broken, send me the log.
  pause
  exit /b 1
)
echo.
echo [OK] Rolled back. Just open MiniMax Code again.
pause
