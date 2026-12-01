@echo off
title Kanakku Billing - do not close this window
cd /d "%~dp0"
if not exist "apps\server\dist\server.js" (
  echo First run: installing and building. This takes a minute...
  call npm install || goto :fail
  call npm run build || goto :fail
)
set OPEN_BROWSER=1
node apps\server\dist\server.js
pause
exit /b

:fail
echo.
echo Setup failed. Check that Node.js 22.13 or newer is installed: https://nodejs.org
pause
