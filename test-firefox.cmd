@echo off
setlocal
title JSON Pastel - Firefox
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
set "NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=node.exe"
if /i "%~1"=="--check" (
  "%NODE_EXE%" firefox/tests/firefox.mjs "%~2"
  exit /b
)
"%NODE_EXE%" firefox/launcher.mjs "%~1"
if errorlevel 1 (
  echo Echec du lancement. Verifiez Firefox et Node.js 20+.
  pause
  exit /b 1
)
