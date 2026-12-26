#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
PORT="${PORT:-3456}"
echo "正在启动 OneHub (One创世) 社区服务器 (端口 $PORT)..."
if ! command -v node >/dev/null 2>&1; then
  echo "错误：未检测到 Node.js，请先安装 Node.js 18+ (https://nodejs.org)"
  exit 1
fi
exec node server/server.js
