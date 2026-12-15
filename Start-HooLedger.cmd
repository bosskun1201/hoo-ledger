@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node.exe scripts\local.mjs start %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
