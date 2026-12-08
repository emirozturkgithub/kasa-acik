@echo off
setlocal EnableExtensions
chcp 65001 >nul 2>&1
title KASA ACIK! V3 - Cevrimdisi Baslatici

set "ROOT_DIR=%~dp0"
set "HTML_FILE=%ROOT_DIR%Kasa-Acik.html"

if /i "%~1"=="--dev" goto :dev_mode

if not exist "%HTML_FILE%" goto :missing_html

echo KASA AÇIK! V3 açılıyor (çevrimdışı tek dosya)...
start "" "%HTML_FILE%"
exit /b 0

:missing_html
echo.
echo [HATA] KASA AÇIK! V3 çevrimdışı oyun dosyası bulunamadı:
echo        "%HTML_FILE%"
echo.
echo Kasa-Acik.html dosyasının Oyunu-Baslat.bat ile aynı klasörde olduğundan emin olun.
echo Geliştirici ortamındaysanız "npm run build:single" çalıştırın veya "Oyunu-Baslat.bat --dev" kullanın.
echo.
pause
exit /b 1

:dev_mode
title KASA ACIK! V3 - Gelistirme Sunucusu
cd /d "%ROOT_DIR%"

where npm.cmd >nul 2>&1
if errorlevel 1 goto :missing_node
if not exist "%ROOT_DIR%node_modules" goto :missing_modules

echo KASA AÇIK! V3 geliştirme sunucusu başlatılıyor (http://127.0.0.1:5177/)...
start "KASA ACIK! V3 - Vite Sunucusu" /d "%ROOT_DIR%" cmd /k "npm.cmd run dev"

set "READY=0"
for /l %%I in (1,1,20) do (
  powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5177/' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
  if not errorlevel 1 (
    set "READY=1"
    goto :dev_ready
  )
  timeout /t 1 /nobreak >nul
)

:dev_ready
if "%READY%"=="1" (
  echo Sunucu hazır. Tarayıcı açılıyor...
  start "" "http://127.0.0.1:5177/"
  exit /b 0
)

echo.
echo [HATA] Geliştirme sunucusu 20 saniye içinde yanıt vermedi (http://127.0.0.1:5177/).
echo Açılan "KASA ACIK! V3 - Vite Sunucusu" penceresindeki hata çıktısını kontrol edin.
echo.
pause
exit /b 1

:missing_node
echo.
echo [HATA] Geliştirme modu için Node.js / npm.cmd bulunamadı.
echo Çevrimdışı oynamak için Oyunu-Baslat.bat dosyasını argümansız çalıştırın.
echo.
pause
exit /b 1

:missing_modules
echo.
echo [HATA] node_modules klasörü bulunamadı.
echo Önce "npm install" çalıştırın veya çevrimdışı sürüm için Oyunu-Baslat.bat dosyasını doğrudan açın.
echo.
pause
exit /b 1
