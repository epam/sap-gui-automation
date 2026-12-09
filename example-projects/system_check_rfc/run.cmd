@echo off
rem Runs the RFC automation in its own console window, so the progress is visible. Arguments are passed on to the engine
rem (for example /validate, /yes, /noopen, task names, NAME=value). With /noopen the window closes at the end (unattended use).
title RFC automation - progress (close this window to stop)
set "CS=%SystemRoot%\System32\cscript.exe"
if exist "%SystemRoot%\Sysnative\cscript.exe" set "CS=%SystemRoot%\Sysnative\cscript.exe"
"%CS%" //nologo "%~dp0engine\runner.js" %*
set "RC=%ERRORLEVEL%"
echo.
echo Finished with exit code %RC% (0 = nothing found, 1 = findings or errors, 2 = bad arguments or no logon).
echo %* | find /i "/noopen" >nul
if errorlevel 1 pause
exit /b %RC%
