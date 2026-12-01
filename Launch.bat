@echo off
setlocal
title IdleOn Mod Launcher
cd /d "%~dp0"

rem Prefer a normal Node.js install (faster, newer runtime).
set "NODE="
where node >nul 2>nul
if not errorlevel 1 set "NODE=node"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"

if defined NODE goto use_node

rem Portable fallback: run the launcher on the Node runtime bundled with the game.
set "GAME="
for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "try { (Get-Content -Raw -LiteralPath 'config.json' | ConvertFrom-Json).gameExePath } catch { exit 1 }"`) do set "GAME=%%P"
if not defined GAME for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "try { (Get-Content -Raw -LiteralPath (Join-Path $env:LOCALAPPDATA 'IdleOnMod\config.json') | ConvertFrom-Json).gameExePath } catch { exit 1 }"`) do set "GAME=%%P"
if not defined GAME if exist "%ProgramFiles(x86)%\Steam\steamapps\common\Legends of Idleon\LegendsOfIdleon.exe" set "GAME=%ProgramFiles(x86)%\Steam\steamapps\common\Legends of Idleon\LegendsOfIdleon.exe"
if not defined GAME if exist "%ProgramFiles%\Steam\steamapps\common\Legends of Idleon\LegendsOfIdleon.exe" set "GAME=%ProgramFiles%\Steam\steamapps\common\Legends of Idleon\LegendsOfIdleon.exe"

if not defined GAME goto no_game

echo Node.js was not found. Using the runtime bundled with Legends of Idleon...
echo Starting Legends of Idleon with mods...
echo Close this window or press Ctrl+C to stop the mod launcher.
echo.
set "ELECTRON_RUN_AS_NODE=1"
"%GAME%" launcher.mjs %*
set "RESULT=%ERRORLEVEL%"
set "ELECTRON_RUN_AS_NODE="
goto finished

:use_node
echo Starting Legends of Idleon with mods...
echo Close this window or press Ctrl+C to stop the mod launcher.
echo.
"%NODE%" launcher.mjs %*
set "RESULT=%ERRORLEVEL%"
goto finished

:no_game
echo LegendsOfIdleon.exe could not be found.
echo Install Node.js 22+ (https://nodejs.org/) so the launcher can ask you to locate the game.
echo.
pause
exit /b 1

:finished
if not "%RESULT%"=="0" (
    echo.
    echo The mod launcher stopped with exit code %RESULT%.
    echo If IdleOn was already open, close it completely and run this file again.
    echo.
    pause
)
exit /b %RESULT%
