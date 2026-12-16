@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [x] node not found. Please install Node.js first.
  pause
  exit /b 1
)
echo ============================================================
echo   Switch MiniMax Code to your own MiniMax platform API key
echo   (stops consuming the M Plan / Token Plan quota)
echo ============================================================
echo.
node use-own-key.mjs
echo.
pause
