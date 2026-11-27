@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
if errorlevel 1 (
  echo Falha na configuracao. Confira a mensagem acima.
  pause
  exit /b 1
)
pause
