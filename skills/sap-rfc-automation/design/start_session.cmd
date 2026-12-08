@echo off
rem Starts the RFC design session in its own window (taskbar entry). Closing this window ends the session and the SAP connection.
title RFC design session - close this window to end the session
set "CS=%SystemRoot%\System32\cscript.exe"
if exist "%SystemRoot%\Sysnative\cscript.exe" set "CS=%SystemRoot%\Sysnative\cscript.exe"
"%CS%" //nologo "%~dp0session.js"
echo.
echo Session ended. Press any key to close this window.
pause >nul
