@echo off
cd /d "%~dp0"
if not exist "static\vendor" mkdir "static\vendor"
curl.exe --fail --location --proto "=https" --proto-redir "=https" --output "static\vendor\hls.min.js.tmp" "https://cdn.jsdelivr.net/npm/hls.js@1.6.13/dist/hls.min.js"
if errorlevel 1 (
 del "static\vendor\hls.min.js.tmp" 2>nul
 echo HLS download failed.
 pause
 exit /b 1
)
move /Y "static\vendor\hls.min.js.tmp" "static\vendor\hls.min.js"
curl.exe --fail --location --proto "=https" --output "static\vendor\HLS-LICENSE" "https://cdn.jsdelivr.net/npm/hls.js@1.6.13/LICENSE"
echo Done. Upload the project files to GitHub.
pause
