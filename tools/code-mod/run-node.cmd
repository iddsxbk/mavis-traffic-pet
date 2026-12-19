@echo off
chcp 65001 >nul
rem ---------------------------------------------------------------
rem  run-node.cmd -- run a .mjs script with a Node.js runtime
rem
rem  1) "node" from PATH
rem  2) %MINIMAX_CODE_EXE% (full path to MiniMax Code.exe)
rem  3) the MiniMax Code process that is currently running
rem  4) default install locations
rem
rem  Electron runs as Node with ELECTRON_RUN_AS_NODE=1 + ELECTRON_NO_ASAR=1
rem  (ELECTRON_NO_ASAR is required, otherwise Electron's asar-aware
rem   fs layer swallows the app.asar file itself)
rem
rem  usage: run-node.cmd <script.mjs> [args...]
rem ---------------------------------------------------------------
setlocal
set "TARGET=%*"

where node >nul 2>nul
if not errorlevel 1 goto :use_node

set "CODE_EXE="
if defined MINIMAX_CODE_EXE call :try "%MINIMAX_CODE_EXE%"
if not defined CODE_EXE call :find_running
if not defined CODE_EXE call :try "%LOCALAPPDATA%\Programs\MiniMax Code\MiniMax Code.exe"
if not defined CODE_EXE call :try "%LOCALAPPDATA%\Programs\minimax-code\minimax-code.exe"
if not defined CODE_EXE call :try "%ProgramFiles%\MiniMax Code\MiniMax Code.exe"
if not defined CODE_EXE goto :no_runtime
goto :use_code

:try
if defined CODE_EXE goto :eof
if exist "%~1" set "CODE_EXE=%~1"
goto :eof

:find_running
if defined CODE_EXE goto :eof
if not exist "%~dp0find-code-exe.ps1" goto :eof
set "_MCEXE=%TEMP%\mavis-code-exe.txt"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0find-code-exe.ps1" >nul 2>nul
if exist "%_MCEXE%" for /f "usebackq delims=" %%P in ("%_MCEXE%") do call :try "%%P"
del /q "%_MCEXE%" >nul 2>nul
goto :eof

:use_node
node %TARGET%
exit /b %ERRORLEVEL%

:use_code
echo [i] node.exe not found in PATH - using MiniMax Code as the Node runtime.
set "ELECTRON_RUN_AS_NODE=1"
set "ELECTRON_NO_ASAR=1"
set "NODE_OPTIONS=--no-deprecation"
"%CODE_EXE%" %TARGET%
exit /b %ERRORLEVEL%

:no_runtime
echo [x] No Node.js runtime found.
echo     "node" is not in PATH, and MiniMax Code.exe could not be located.
echo     Set MINIMAX_CODE_EXE to the full path of MiniMax Code.exe and retry,
echo     or install Node.js ^(https://nodejs.org^).
pause
exit /b 1
