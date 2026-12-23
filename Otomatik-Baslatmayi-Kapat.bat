@echo off
chcp 65001 >nul
net session >nul 2>&1 || (echo. & echo Bu dosyaya SAG TIKLAYIP "Yonetici olarak calistir" secin. & echo. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0otomatik-baslat.ps1" -Kaldir
echo.
pause
