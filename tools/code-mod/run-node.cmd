@echo off
rem ---------------------------------------------------------------
rem  run-node.cmd -- run a .mjs script with a Node.js runtime
rem
rem  1) use "node" from PATH
rem  2) otherwise borrow the Electron runtime that ships with MiniMax
rem     Code: ELECTRON_RUN_AS_NODE=1 + ELECTRON_NO_ASAR=1
rem     (ELECTRON_NO_ASAR is required, otherwise Electron's asar-aware
rem      fs layer swallows the app.asar file itself)
rem
rem  usage: run-node.cmd <script.mjs> [args...]
rem ---------------------------------------------------------------
setlocal
set "TARGET=%*"

where node >nul 2>nul
if not errorlevel 1 goto :use_node

set "CODE_EXE="
call :try "%LOCALAPPDATA%\Programs\MiniMax Code\MiniMax Code.exe"
call :try "%LOCALAPPDATA%\Programs\minimax-code\minimax-code.exe"
call :try "%ProgramFiles%\MiniMax Code\MiniMax Code.exe"
if not defined CODE_EXE goto :no_runtime
goto :use_code

:try
if defined CODE_EXE goto :eof
if exist "%~1" set "CODE_EXE=%~1"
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
echo     "node" is not in PATH, and MiniMax Code.exe was not found in:
echo       %LOCALAPPDATA%\Programs\MiniMax Code\
echo       %ProgramFiles%\MiniMax Code\
echo     Fix: install Node.js ^(https://nodejs.org^), or run this tool on a
echo     PC where MiniMax Code is installed.
pause
exit /b 1
