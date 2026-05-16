# 表情/操作音效目录

放在这里的 mp3 会被前端表情包系统自动加载。文件不存在时会回退到内置合成音效。

## 表情包音效（可选，全部放则全部生效）

- `egg.mp3`   砸鸡蛋
- `rose.mp3`  送玫瑰
- `beer.mp3`  干杯
- `clap.mp3`  鼓掌
- `poop.mp3`  便便

## 玩家操作音效（可选，待你提供）

如果你想给每个玩家操作（弃牌/过牌/跟注/加注/全押）配置专门音效，把文件命名为：
- `act-fold.mp3`
- `act-check.mp3`
- `act-call.mp3`
- `act-raise.mp3`
- `act-allin.mp3`

然后修改 `client/src/utils/sound.js` 中的 sounds 对象，把对应函数也接入 `playSfx`。
