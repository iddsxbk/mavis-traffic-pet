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
echo   Verify the installed app.asar against all SHA256 digests
echo ============================================================
echo.
node "%SCRIPT%" verify
echo.
pause
