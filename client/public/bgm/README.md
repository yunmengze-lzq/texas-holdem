# 背景音乐文件夹

把你的 BGM 文件放到这个目录，前端会自动加载。

## 必需文件

- `normal.mp3`  — 普通对局背景音乐（建议轻松、节奏适中、可循环）
- `intense.mp3` — ALL-IN / 慢摊牌时的紧张背景音乐（建议鼓点强、动感）

## 文件要求

- 格式：mp3 / ogg / wav 都可以，但代码默认指向 `.mp3`，如果用其他格式请同步修改 `client/src/utils/sound.js` 顶部的 `BGM_FILES`
- 长度：建议 30s ~ 2min，会循环播放
- 大小：建议 < 2MB / 文件，避免首次加载过慢
- 音量：母带响度建议 -16 LUFS 左右，代码会自动按目标音量做渐入

## 行为

- 进入游戏页 → 自动播放 `normal.mp3`，从音量 0 渐入到 0.35（约 1.5s）
- 检测到 ALL-IN → 切换到 `intense.mp3`，音量渐入到 0.55
- 下一局开始（waiting → preflop） → 切回 `normal.mp3`
- 用户点 🔇 → 渐出后停止
- 文件不存在或加载失败 → 自动回退到内置的程序化合成 BGM（不会中断游戏）

## 推荐免版税音乐源

- pixabay.com/music
- freemusicarchive.org
- incompetech.com (Kevin MacLeod)
