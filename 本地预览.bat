@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动包子电竞本地预览...
echo 启动后浏览器会自动打开，若没自动打开请手动访问 http://localhost:8080
echo 关闭预览：直接关掉这个黑窗口即可
start "" http://localhost:8080
node preview-server.js
pause
