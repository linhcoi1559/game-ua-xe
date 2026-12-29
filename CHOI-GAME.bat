@echo off
title Vong Pho - Ha Noi (Native PC)
cd /d "%~dp0play"
if not exist "VongPhoHaNoi.exe" (
  echo Khong tim thay play\VongPhoHaNoi.exe!
  pause
  exit /b 1
)
start "" "VongPhoHaNoi.exe"
