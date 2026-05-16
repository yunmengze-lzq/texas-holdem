# 🃏 德州扑克 Texas Hold'em

全功能在线德州扑克游戏，支持网页端和手机端，实时多人对战，内置 AI 机器人。

## 目录结构

```
texas-holdem/
├── server/src/
│   ├── index.js              ← Express + Socket.IO 主服务
│   └── game/
│       ├── PokerGame.js      ← 游戏引擎（牌型/状态机/边池）
│       ├── RoomManager.js    ← 房间管理 + 机器人调度
│       └── BotAI.js          ← 机器人 AI（蒙特卡洛胜率估算）
├── client/src/
│   ├── views/                ← 登录页 / 大厅 / 游戏桌
│   ├── components/           ← 扑克牌 / 玩家位 / 操作面板
│   └── stores/               ← WebSocket 状态 / 认证
├── nginx/
│   ├── texas-holdem.conf     ← 脚本部署 Nginx 模板
│   └── docker-nginx.conf     ← Docker 部署 Nginx 配置
├── setup-local.sh            ← 本地开发一键配置 ⭐
├── start-dev.sh              ← 本地开发启动脚本
├── deploy.sh                 ← 服务器一键部署（Debian/Ubuntu）⭐
├── docker-compose.yml        ← Docker 部署
└── ecosystem.config.js       ← PM2 配置
```

---

## 本地开发（推荐先看这里）

### 第一步：解决 npm 安装慢的问题

**直接运行配置脚本**（自动切换国内镜像 + 安装所有依赖）：

```bash
# macOS / Linux
chmod +x setup-local.sh && ./setup-local.sh

# Windows (Git Bash 或 PowerShell)
# 先手动切换镜像：
npm config set registry https://registry.npmmirror.com
# 再分别安装：
cd server && npm install
cd ../client && npm install
```

### 第二步：启动开发服务器

```bash
# 一键启动（推荐，自动分屏）
./start-dev.sh

# 或者手动分两个终端：
# 终端1
cd server && npm run dev

# 终端2
cd client && npm run dev
```

### 第三步：访问游戏

- **本机**：http://localhost:5173
- **手机**（同 WiFi）：http://你的电脑IP:5173

---

## 服务器部署

### 方案一：脚本部署（Debian 11 / Ubuntu 20+，推荐）

**支持任意级别域名，纯 HTTP，无需 SSL 证书。**

```bash
# 1. 上传项目到服务器
scp -r texas-holdem/ root@服务器IP:/root/

# 2. SSH 登录并执行部署
ssh root@服务器IP
cd /root/texas-holdem
chmod +x deploy.sh

# 二级域名
./deploy.sh example.com

# 三级域名（完全支持）
./deploy.sh game.example.com

# 直接用 IP 访问
./deploy.sh 123.456.789.0
```

脚本自动完成：
- 安装 Node.js 20（官方 Debian 源）
- **切换 npm 为阿里云镜像**（解决服务器安装慢问题）
- 构建前端、部署静态文件
- PM2 守护进程 + 开机自启
- Nginx 反向代理配置

### 方案二：Docker Compose 部署

所有镜像均基于 **Debian 11 (bullseye)**，内置 npmmirror 加速，解决构建超时。

```bash
cd texas-holdem

# 设置域名（也可直接用 IP）
export DOMAIN=game.example.com
# 或
export DOMAIN=123.456.789.0

# 生成随机密钥
export JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# 构建并启动（首次构建约 3~5 分钟）
docker-compose up -d --build

# 查看状态
docker-compose ps

# 查看日志
docker-compose logs -f server
```

访问：http://$DOMAIN

#### Docker 常用命令

```bash
# 停止
docker-compose down

# 重新构建（代码更新后）
docker-compose up -d --build

# 只重启后端
docker-compose restart server

# 查看后端日志
docker-compose logs -f server
```

---

## 游戏功能

### 机器人 AI
- 房主可在等待阶段**添加/移除机器人**（最多填满座位）
- 机器人使用**蒙特卡洛模拟**估算当前胜率（300次模拟）
- 根据胜率、底池赔率、仓位自动决策：Check / Call / Raise / All-in / Fold
- 模拟思考延迟 1~2.5 秒，体验更自然

### 游戏规则
- 标准德州扑克，2~10 人
- 牌型：皇家同花顺 > 同花顺 > 四条 > 葫芦 > 同花 > 顺子 > 三条 > 两对 > 一对 > 高牌
- 操作：Check · Call · Raise · All-in · Fold
- 30 秒操作超时自动弃牌
- 自动处理边池（多人 All-in）

---

## 技术栈

| 层次 | 技术 |
|------|------|
| 前端 | Vue 3 + Vite + Pinia + Tailwind CSS |
| 实时通信 | Socket.IO (WebSocket) |
| 后端 | Node.js + Express |
| 机器人 AI | 蒙特卡洛模拟 + 策略决策树 |
| 认证 | JWT |
| 进程管理 | PM2 |
| Web 服务器 | Nginx |
| 容器 | Docker + Docker Compose（Debian 11 基础镜像）|

---

## 常见问题

**Q: npm install 很慢怎么办？**
A: 运行 `./setup-local.sh`，或手动执行 `npm config set registry https://registry.npmmirror.com`

**Q: Docker 构建超时？**
A: Dockerfile 已内置阿里云镜像源，首次构建需要下载基础镜像，建议服务器有稳定网络。也可先在本地 `docker-compose build` 再传到服务器。

**Q: 三级域名如何配置？**
A: 直接 `./deploy.sh game.sub.example.com` 即可，Nginx 配置支持任意级别域名，不再限制 `www` 子域。

**Q: 服务器维护命令？**
```bash
pm2 status                  # 查看进程
pm2 logs texas-holdem       # 实时日志
pm2 restart texas-holdem    # 重启后端
systemctl reload nginx      # 重载 Nginx
```
