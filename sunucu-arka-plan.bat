@echo off
REM Gorev Zamanlayici tarafindan arka planda calistirilir (pencere acilmaz). Elle calistirmayin; elle baslatmak icin Sunucuyu-Baslat.bat
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles%\nodejs"
if not exist sunucu-veri mkdir sunucu-veri
node sunucu.js >> sunucu-veri\sunucu.log 2>&1
