@echo off
chcp 65001 >nul
title HakYapi Tedarik Sunucusu
cd /d "%~dp0"
node sunucu.js
echo.
echo Sunucu durdu. Kapatmak icin bir tusa basin.
pause >nul
