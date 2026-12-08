@echo off
title Kasa Acik! v2.0 - Sunucu
cd /d "%~dp0"
echo Kasa Acik! v2.0 baslatiliyor...
start "" "http://127.0.0.1:5177/"
call npm.cmd run dev
pause
