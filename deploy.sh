#!/bin/bash
# ============================================================
# 德州扑克一键部署脚本
# 适用系统：Debian 11 (bullseye) / Debian 12 / Ubuntu 20+
# 用法：chmod +x deploy.sh && sudo ./deploy.sh game.example.com
# 支持任意级别域名（二级/三级），纯 HTTP 访问，无需 SSL
# ============================================================

set -e

DOMAIN="${1:-localhost}"
PROJECT_DIR="/opt/texas-holdem"
STATIC_DIR="/var/www/texas-holdem"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "🃏 德州扑克部署脚本 (HTTP 模式)"
echo "域名/IP: $DOMAIN"
echo "-------------------------------------------"

# ── 1. 检测系统 ────────────────────────────────────────────
if [ -f /etc/debian_version ]; then
  echo "✅ 检测到 Debian/Ubuntu 系统"
else
  echo "⚠️  当前脚本针对 Debian/Ubuntu 优化，其他系统请手动安装依赖"
fi

# ── 2. 系统依赖 ────────────────────────────────────────────
echo "📦 更新软件包列表..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends curl git nginx ufw ca-certificates gnupg

# ── 3. Node.js 20 (nodesource 官方源) ─────────────────────
if ! command -v node &>/dev/null || [[ "$(node -v)" != v20* ]]; then
  echo "🟢 安装 Node.js 20..."
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -qq
  apt-get install -y nodejs
fi
echo "✅ Node: $(node -v) | npm: $(npm -v)"

# ── 4. 配置 npm 使用国内镜像（加速安装）──────────────────
npm config set registry https://registry.npmmirror.com
echo "✅ npm 镜像已切换为 npmmirror"

# ── 5. PM2 ─────────────────────────────────────────────────
if ! command -v pm2 &>/dev/null; then
  echo "⚙️  安装 PM2..."
  npm install -g pm2 --prefer-offline || npm install -g pm2
fi

# ── 6. 复制项目代码 ────────────────────────────────────────
echo "📁 部署项目文件..."
mkdir -p "$PROJECT_DIR"
if command -v rsync &>/dev/null; then
  rsync -a --exclude='node_modules' --exclude='.git' --exclude='dist' \
    "$SCRIPT_DIR/" "$PROJECT_DIR/"
else
  # 没有 rsync 时用 tar 管道（所有 Linux 都自带）
  echo "   (rsync 未安装，使用 tar 管道复制)"
  (cd "$SCRIPT_DIR" && tar --exclude='./node_modules' \
                          --exclude='./*/node_modules' \
                          --exclude='./.git' \
                          --exclude='./*/dist' \
                          --exclude='./dist' \
                          -cf - .) | (cd "$PROJECT_DIR" && tar -xf -)
fi
cd "$PROJECT_DIR"

# ── 7. 安装后端依赖 ────────────────────────────────────────
echo "📦 安装后端依赖..."
cd "$PROJECT_DIR/server"
npm install --production --prefer-offline

# ── 8. 安装前端依赖并构建 ─────────────────────────────────
echo "🔨 构建前端..."
cd "$PROJECT_DIR/client"
npm install --prefer-offline
# VITE_SERVER_URL 留空 = 前端与后端同域，通过 Nginx 反代
VITE_SERVER_URL="" npm run build

mkdir -p "$STATIC_DIR"
cp -r dist/* "$STATIC_DIR/"
echo "✅ 前端已部署到 $STATIC_DIR"

# ── 9. 生成环境变量 ────────────────────────────────────────
cd "$PROJECT_DIR/server"
if [ ! -f .env ]; then
  JWT_SECRET="$(openssl rand -hex 32)"
  cat > .env <<EOF
PORT=3000
NODE_ENV=production
JWT_SECRET=$JWT_SECRET
CLIENT_URL=http://$DOMAIN
EOF
  echo "✅ 已生成 .env 文件"
else
  echo "✅ .env 已存在，跳过生成"
fi

# ── 10. PM2 启动/重启 ──────────────────────────────────────
echo "🚀 启动后端服务..."
cd "$PROJECT_DIR"
pm2 stop texas-holdem 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save

# 设置开机自启
pm2 startup systemd -u root --hp /root 2>/dev/null | grep "^sudo" | bash || true
echo "✅ PM2 已配置开机自启"

# ── 11. Nginx 配置（纯 HTTP，支持任意级别域名）────────────
echo "🌐 配置 Nginx..."
cat > /etc/nginx/sites-available/texas-holdem <<NGINXEOF
server {
    listen 80;
    # 支持二级域名、三级域名，或直接 IP 访问
    server_name $DOMAIN;

    root $STATIC_DIR;
    index index.html;
    charset utf-8;

    # 前端 SPA 路由回退
    location / {
        try_files \$uri \$uri/ /index.html;
        expires -1;
    }

    # 静态资源长缓存
    location ~* \.(js|css|png|jpg|ico|woff2|svg)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # 后端 REST API
    location /api/ {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Host \$host;
        proxy_set_header   X-Real-IP \$remote_addr;
        proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_connect_timeout 10s;
        proxy_read_timeout    30s;
    }

    # WebSocket (Socket.IO)
    location /socket.io/ {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade \$http_upgrade;
        proxy_set_header   Connection "upgrade";
        proxy_set_header   Host \$host;
        proxy_set_header   X-Real-IP \$remote_addr;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    # 安全头
    add_header X-Frame-Options "SAMEORIGIN";
    add_header X-Content-Type-Options "nosniff";

    access_log /var/log/nginx/texas-holdem-access.log;
    error_log  /var/log/nginx/texas-holdem-error.log;
}
NGINXEOF

ln -sf /etc/nginx/sites-available/texas-holdem /etc/nginx/sites-enabled/texas-holdem
rm -f /etc/nginx/sites-enabled/default

nginx -t && systemctl reload nginx
echo "✅ Nginx 配置完成"

# ── 12. 防火墙 ─────────────────────────────────────────────
echo "🛡️  配置防火墙..."
ufw allow ssh    2>/dev/null || true
ufw allow 80/tcp 2>/dev/null || true
ufw --force enable 2>/dev/null || true

# ── 13. 完成 ───────────────────────────────────────────────
echo ""
echo "============================================"
echo "✅ 部署完成！"
echo "🌐 访问地址: http://$DOMAIN"
echo ""
echo "📋 常用命令:"
echo "   pm2 logs texas-holdem     # 查看实时日志"
echo "   pm2 restart texas-holdem  # 重启后端"
echo "   pm2 status                # 查看进程状态"
echo "   nginx -t                  # 检查 Nginx 配置"
echo "   systemctl reload nginx    # 重载 Nginx"
echo "============================================"
