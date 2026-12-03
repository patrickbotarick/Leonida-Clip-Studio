@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Execute Configurar Leonida Clip Studio.bat primeiro.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m scripts.launch %*
if errorlevel 1 pause
