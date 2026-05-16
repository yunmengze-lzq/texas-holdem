#!/bin/bash
# ============================================================
# 本地开发环境快速启动脚本
# 自动配置 npm 国内镜像，解决安装卡顿问题
# 用法：chmod +x setup-local.sh && ./setup-local.sh
# ============================================================

set -e

echo "🃏 德州扑克 - 本地开发环境配置"
echo "-------------------------------------------"

# ── 检查 Node.js ───────────────────────────────────────────
if ! command -v node &>/dev/null; then
  echo "❌ 未检测到 Node.js，请先安装："
  echo "   Windows: https://nodejs.org 下载 LTS 安装包"
  echo "   Mac:     brew install node@20"
  echo "   Linux:   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash - && sudo apt-get install -y nodejs"
  exit 1
fi
echo "✅ Node: $(node -v) | npm: $(npm -v)"

# ── 切换 npm 镜像（解决国内卡顿）──────────────────────────
echo "🔧 配置 npm 镜像为 npmmirror (阿里云)..."
npm config set registry https://registry.npmmirror.com
echo "✅ 镜像: $(npm config get registry)"

# ── 安装后端依赖 ────────────────────────────────────────────
echo ""
echo "📦 安装后端依赖 (server/)..."
cd "$(dirname "$0")/server"
npm install
echo "✅ 后端依赖安装完成"

# ── 安装前端依赖 ────────────────────────────────────────────
echo ""
echo "📦 安装前端依赖 (client/)..."
cd "$(dirname "$0")/client"
npm install
echo "✅ 前端依赖安装完成"

# ── 创建后端 .env ───────────────────────────────────────────
cd "$(dirname "$0")/server"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "✅ 已从 .env.example 创建 .env 文件"
  echo "   ⚠️  请编辑 server/.env，将 JWT_SECRET 改为自定义字符串"
else
  echo "✅ .env 已存在"
fi

echo ""
echo "============================================"
echo "✅ 环境配置完成！现在可以启动开发服务器："
echo ""
echo "  方式一：分两个终端分别启动"
echo "    终端1 (后端): cd server && npm run dev"
echo "    终端2 (前端): cd client && npm run dev"
echo ""
echo "  方式二：使用 tmux 一键启动"
echo "    ./start-dev.sh"
echo ""
echo "  浏览器访问: http://localhost:5173"
echo "  手机访问:   http://$(hostname -I | awk '{print $1}'):5173"
echo "============================================"
