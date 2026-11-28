@echo off
rem Same as the Desktop shortcut, but shows a console (handy if something goes wrong).
cd /d "%~dp0.."
node "%~dp0launcher.mjs" %*
if errorlevel 1 pause
