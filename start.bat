@echo off
chcp 65001 >nul
title MetalParts / fence-demo
cd /d "%~dp0"

where node >nul 2>nul || goto no_node
if not exist node_modules call npm run setup
if errorlevel 1 goto setup_fail

echo Starting server on http://localhost:8083/  -  Ctrl+C to stop
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8083/"
node server.mjs 8083
pause
exit /b 0

:no_node
echo [ERROR] Node.js not found in PATH. Install Node.js 18 or newer from https://nodejs.org
pause
exit /b 1

:setup_fail
echo [ERROR] Setup failed. Try running manually: npm run setup
pause
exit /b 1
