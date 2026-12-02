@echo off
rem Atalho do Pega Oferta: chama scripts\windows\exportar.ps1
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\exportar.ps1" %*
