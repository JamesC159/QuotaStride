@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  python -B app.py
) else (
  py -3 -B app.py
)
if errorlevel 1 (
  echo QuotaStride needs Python 3.11 or newer and a built dashboard.
  pause
)
