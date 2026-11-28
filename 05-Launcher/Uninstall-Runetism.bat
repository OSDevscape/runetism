@echo off
setlocal
set "D=%LOCALAPPDATA%\Runetism"
echo This removes the Runetism game and shortcuts.
choice /M "Also delete your SAVES and settings (data folder)"
if errorlevel 2 (set "KEEP=1") else (set "KEEP=0")
del "%USERPROFILE%\Desktop\Runetism.lnk" 2>nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Runetism.lnk" 2>nul
rmdir /s /q "%D%\app" "%D%\app.old" "%D%\launcher" 2>nul
del "%D%\launcher.config.json" 2>nul
if "%KEEP%"=="0" rmdir /s /q "%D%" 2>nul
if "%KEEP%"=="1" echo Your saves are still in %D%\data
echo Done.
pause
