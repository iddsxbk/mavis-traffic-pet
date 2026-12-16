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
echo   补丁器体检 —— 不需要退出 MiniMax Code
echo ============================================================
echo.
node patch-code.mjs precheck
echo.
pause
