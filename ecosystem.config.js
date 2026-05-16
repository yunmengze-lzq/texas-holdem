module.exports = {
  apps: [
    {
      name: 'texas-holdem',
      script: './server/src/index.js',
      cwd: '/opt/texas-holdem',   // 与 deploy.sh 的 PROJECT_DIR 一致
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000
        // JWT_SECRET 和 CLIENT_URL 从 server/.env 读取
      }
    }
  ]
}
