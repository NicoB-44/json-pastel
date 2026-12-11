@echo off
setlocal
title JSON Pastel - Test local
cd /d "%~dp0" || exit /b 1
set "NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=node.exe"
"%NODE_EXE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 ou plus recent est necessaire.
  pause
  exit /b 1
)
set "OPEN=--open"
if /i "%~1"=="--no-open" set "OPEN="
"%NODE_EXE%" server.mjs %OPEN%
if errorlevel 1 (
  pause
  exit /b 1
)
