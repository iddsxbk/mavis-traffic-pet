@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [x] 没找到 node，请先安装 Node.js。
  pause
  exit /b 1
)

echo ============================================================
echo   校验当前已安装的 app.asar（全量 SHA256）
echo ============================================================
echo.
node patch-code.mjs verify
echo.
pause
