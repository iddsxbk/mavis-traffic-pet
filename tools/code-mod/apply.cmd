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
echo   Mavis 流量桌宠 —— 给 MiniMax Code 装「插件浮动面板」扩展点
echo ============================================================
echo.
echo 流程：
echo   1) 重新打包，并做全量 SHA256 校验（不通过就中止，不会安装）
echo   2) 等待 MiniMax Code 退出（托盘图标右键 -> 退出）
echo   3) 备份原包 -> 替换 -> 再全量校验，不通过自动回滚
echo   4) 自动重启 MiniMax Code
echo.
echo 原包随时可以用 restore.cmd 回滚。
echo.
node patch-code.mjs apply
if errorlevel 1 (
  echo.
  echo [x] 失败。请把上面红色报错内容发我。
  pause
  exit /b 1
)
echo.
echo [√] 搞定。Code 窗口右下角会出现 Mavis 大头，点小齿轮打开挂件设置。
pause
