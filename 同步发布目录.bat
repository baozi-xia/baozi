@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   同步静态文件到发布目录
echo ============================================
echo.
python "%~dp0sync_publish.py"
echo.
pause
