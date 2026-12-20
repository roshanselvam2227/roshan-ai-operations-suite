@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto failed
set "PYTHONPATH="
set "PYTHONHOME="
".venv\Scripts\python.exe" -s -B -u backend\launcher.py %*
if errorlevel 1 goto failed
exit /b 0
:failed
echo Check the message above. Run Setup Roshan 3.0.cmd before first use.
if not defined ROSHAN_UNATTENDED pause
exit /b 1
