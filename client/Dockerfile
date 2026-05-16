# ── 构建阶段：Debian 11 + Node 20 ─────────────────────────────────────────────
FROM node:20-bullseye-slim AS builder

WORKDIR /app

ARG VITE_SERVER_URL=""

# 换源加速
RUN sed -i 's/deb.debian.org/mirrors.aliyun.com/g' /etc/apt/sources.list \
 && sed -i 's/security.debian.org/mirrors.aliyun.com/g' /etc/apt/sources.list \
 && npm config set registry https://registry.npmmirror.com

COPY package*.json ./
RUN npm install --prefer-offline

COPY . .
RUN VITE_SERVER_URL=$VITE_SERVER_URL npm run build

# ── 运行阶段：Nginx on Debian 11 ──────────────────────────────────────────────
FROM nginx:1.25-bullseye

RUN rm -f /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx-spa.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
