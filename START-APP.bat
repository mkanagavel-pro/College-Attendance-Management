@echo off
cd /d "%~dp0"
title College Attendance Management
if not exist package.json (
  echo package.json not found. Run this file from inside the College-Attendance-Management folder.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing, please wait...
  call npm install
)
echo.
echo Starting the app. Open http://localhost:3000 in Chrome.
echo Close this window to stop the app.
echo.
call npm start
pause
