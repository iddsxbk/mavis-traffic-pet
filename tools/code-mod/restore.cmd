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
echo   回滚 MiniMax Code 的 app.asar 到原始状态
echo ============================================================
echo.
echo 流程：校验备份包 -> 等待 Code 退出 -> 换回原始包
echo （带补丁的那份会另存一份，不会丢）
echo.
node patch-code.mjs restore
if errorlevel 1 (
  echo.
  echo [x] 失败。备份包本身可能有问题，把报错发我。
  pause
  exit /b 1
)
echo.
echo [√] 已回滚，手动打开 MiniMax Code 即可。
pause
