#!/bin/bash
# 同时启动前后端开发服务器（需要系统有 tmux 或使用后台进程）
set -e
cd "$(dirname "$0")"

# 检查 server/.env
if [ ! -f server/.env ]; then
  echo "⚠️  请先运行 ./setup-local.sh"
  exit 1
fi

echo "🃏 启动德州扑克开发服务器..."

# 如果有 tmux，用 tmux 分屏
if command -v tmux &>/dev/null; then
  SESSION="poker-dev"
  tmux kill-session -t $SESSION 2>/dev/null || true
  tmux new-session -d -s $SESSION -x 220 -y 50
  tmux send-keys -t $SESSION "cd server && npm run dev" Enter
  tmux split-window -h -t $SESSION
  tmux send-keys -t $SESSION "cd client && npm run dev" Enter
  tmux attach -t $SESSION
else
  # 无 tmux，后台运行后端，前台运行前端
  echo "▶ 后端启动中 (后台)..."
  cd server && npm run dev &
  BACKEND_PID=$!
  echo "✅ 后端 PID: $BACKEND_PID"
  sleep 2
  echo "▶ 前端启动中..."
  cd ../client && npm run dev
  # 前端退出时也结束后端
  kill $BACKEND_PID 2>/dev/null || true
fi
