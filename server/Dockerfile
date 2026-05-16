# Debian 11 (bullseye) + Node 20
FROM node:20-bullseye-slim

WORKDIR /app

# 换阿里云 Debian 镜像源 + npm 镜像，解决国内网络超时
RUN sed -i 's/deb.debian.org/mirrors.aliyun.com/g' /etc/apt/sources.list \
 && sed -i 's/security.debian.org/mirrors.aliyun.com/g' /etc/apt/sources.list \
 && npm config set registry https://registry.npmmirror.com

COPY package*.json ./
RUN npm install --production --prefer-offline

COPY src ./src

EXPOSE 3000
CMD ["node", "src/index.js"]
