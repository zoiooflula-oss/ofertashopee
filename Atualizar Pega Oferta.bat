@echo off
rem Atalho do Pega Oferta: chama scripts\windows\atualizar.ps1
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\atualizar.ps1" %*
