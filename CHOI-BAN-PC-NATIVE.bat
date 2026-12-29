@echo off
title Vong Pho - Ha Noi (PC Native - Godot 4.4)
cd /d "%~dp0pc-native\play"
if not exist "VongPhoHaNoi.exe" (
  echo Khong tim thay pc-native\play\VongPhoHaNoi.exe!
  pause
  exit /b 1
)
start "" "VongPhoHaNoi.exe"
