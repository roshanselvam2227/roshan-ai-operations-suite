@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || goto failed
where npm.cmd >nul 2>nul || goto failed
if not exist ".venv\Scripts\python.exe" (
  py -3.13 -m venv .venv
  if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
pushd frontend
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto nodefailed
call npm.cmd run build
if errorlevel 1 goto nodefailed
popd
echo Setup complete. Open Start Roshan 3.0.cmd.
exit /b 0
:nodefailed
popd
:failed
echo Setup failed. Check Python 3.13, Node.js 22.23 or later, and network access.
if not defined ROSHAN_UNATTENDED pause
exit /b 1
