@echo off
setlocal
title IdleOn Mod Launcher
cd /d "%~dp0"

rem Find Node.js: PATH first, then the usual installer locations.
set "NODE="
where node >nul 2>nul
if not errorlevel 1 set "NODE=node"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"

if not defined NODE (
    echo Node.js 22 or newer is required, but it was not found.
    echo Install it from https://nodejs.org/ and run this file again.
    echo.
    pause
    exit /b 1
)

echo Starting Legends of Idleon with mods...
echo Close this window or press Ctrl+C to stop the mod launcher.
echo.
"%NODE%" launcher.mjs
set "RESULT=%ERRORLEVEL%"

if not "%RESULT%"=="0" (
    echo.
    echo The mod launcher stopped with exit code %RESULT%.
    echo If IdleOn was already open, close it completely and run this file again.
    echo.
    pause
)
exit /b %RESULT%
