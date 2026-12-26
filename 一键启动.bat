@echo off
chcp 65001 >nul
cd /d "%~dp0"
title OneHub (One创世) 社区服务器
echo ==========================================
echo   OneHub (One创世) TurboWarp 创作者社区
echo ==========================================
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18+ : https://nodejs.org
  pause
  exit /b 1
)
echo 正在启动本地全栈服务器，浏览器将自动打开 http://localhost:3456 ...
start "" http://localhost:3456
node server\server.js
pause
