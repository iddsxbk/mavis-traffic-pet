@echo off
chcp 65001 >nul
setlocal
set "HERE=%~dp0"
set "PKG="
if exist "%HERE%mavis-traffic-pet-full-1.21.29.zip" set "PKG=%HERE%mavis-traffic-pet-full-1.21.29.zip"
if not defined PKG if exist "%HERE%mavis-traffic-pet-full-1.21.28.zip" set "PKG=%HERE%mavis-traffic-pet-full-1.21.28.zip"
if not defined PKG if exist "%HERE%mavis-traffic-pet-full-1.21.27.zip" set "PKG=%HERE%mavis-traffic-pet-full-1.21.27.zip"
set "LAUNCHER="
if exist "%HERE%code-mod-launcher-v2-nodefree.zip" set "LAUNCHER=%HERE%code-mod-launcher-v2-nodefree.zip"
if not defined LAUNCHER if exist "%HERE%mavis-traffic-pet-code-mod-launcher.zip" set "LAUNCHER=%HERE%mavis-traffic-pet-code-mod-launcher.zip"
set "PLUGDIR=%USERPROFILE%\.minimax\plugins\mavis-traffic-pet"
set "WORK=%TEMP%\mavis-dock-launcher"
set "REPORT=%HERE%install-report.txt"
set "MODE=%~1"

echo ============================================================
echo   Mavis Traffic Pet - one-click installer
echo ============================================================
echo.

> "%REPORT%" echo === Mavis Traffic Pet install report ===
>>"%REPORT%" echo time    : %DATE% %TIME%
>>"%REPORT%" echo machine : %COMPUTERNAME%   user: %USERNAME%
>>"%REPORT%" echo os      :
>>"%REPORT%" ver
>>"%REPORT%" echo node    :
where node >>"%REPORT%" 2>&1
if errorlevel 1 >>"%REPORT%" echo   not in PATH - will use MiniMax Code as the Node runtime
>>"%REPORT%" echo.

if not defined PKG (
  echo [x] Missing file: mavis-traffic-pet-full-1.21.29.zip / 1.21.28 / 1.21.27
  >>"%REPORT%" echo [x] Missing file: mavis-traffic-pet-full-1.21.29.zip / 1.21.28 / 1.21.27
  goto :fail
)
if not exist "%LAUNCHER%" (
  echo [x] Missing file: code-mod-launcher-v2-nodefree.zip or mavis-traffic-pet-code-mod-launcher.zip
  >>"%REPORT%" echo [x] Missing file: code-mod-launcher-v2-nodefree.zip or mavis-traffic-pet-code-mod-launcher.zip
  goto :fail
)

if not exist "%PLUGDIR%" mkdir "%PLUGDIR%" >nul 2>nul
if not exist "%WORK%" mkdir "%WORK%" >nul 2>nul

echo [1/4] Installing plugin files into
echo       %PLUGDIR%
>>"%REPORT%" echo [1/4] plugin dir: %PLUGDIR%
tar -xf "%PKG%" -C "%PLUGDIR%" >>"%REPORT%" 2>&1
if errorlevel 1 (
  >>"%REPORT%" echo tar failed, retrying with PowerShell Expand-Archive
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '%PKG%' -DestinationPath '%PLUGDIR%' -Force" >>"%REPORT%" 2>&1
  if errorlevel 1 ( echo [x] Failed to extract plugin & goto :fail )
)
if not exist "%PLUGDIR%\.minimax-plugin\plugin.json" ( echo [x] plugin.json missing after extract & goto :fail )
if not exist "%PLUGDIR%\dock\dock.json" ( echo [x] dock.json missing after extract & goto :fail )
echo       done.
echo.

echo [2/4] Unpacking the patch tool
>>"%REPORT%" echo [2/4] patch tool: %WORK%
tar -xf "%LAUNCHER%" -C "%WORK%" >>"%REPORT%" 2>&1
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '%LAUNCHER%' -DestinationPath '%WORK%' -Force" >>"%REPORT%" 2>&1
  if errorlevel 1 ( echo [x] Failed to extract patch tool & goto :fail )
)
if not exist "%WORK%\run-node.cmd" ( echo [x] run-node.cmd missing after extract & goto :fail )
echo       done.
echo.

echo [3/4] Self check
echo.
>>"%REPORT%" echo [3/4] precheck output:
call "%WORK%\run-node.cmd" "%WORK%\patch-code.mjs" precheck >>"%REPORT%" 2>&1
echo.

if /i "%MODE%"=="extract-only" (
  echo [4/4] Skipped - extract-only mode.
  >>"%REPORT%" echo [4/4] skipped - extract-only
  goto :done
)

echo [4/4] Installing the patch - quit Code from the tray when asked
echo.
>>"%REPORT%" echo [4/4] apply output:
call "%WORK%\run-node.cmd" "%WORK%\patch-code.mjs" apply >>"%REPORT%" 2>&1
set "RC=%ERRORLEVEL%"
>>"%REPORT%" echo apply exit code: %RC%

:done
echo.
echo ============================================================
echo   Report written to:
echo     %REPORT%
echo   Send this file back to Mavis so we can debug remotely.
echo ============================================================
echo.
type "%REPORT%"
pause
exit /b 0

:fail
echo.
echo [x] Installation did not finish. The report above has the details.
type "%REPORT%"
pause
exit /b 1
