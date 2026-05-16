# 🎨 前端 UI 与效果自定义指南

本文档列出所有可自行调整的视觉、动画、音效、时序参数及其位置。

---

## 🎵 一、音效系统

### 1.1 添加自定义音效文件

**位置**：`client/public/sfx/`

把 mp3 文件按下表命名放进去，会自动生效（不需要改任何代码）：

| 文件名 | 触发场景 |
|---|---|
| `act-fold.mp3` | 玩家弃牌 |
| `act-check.mp3` | 玩家过牌 |
| `act-call.mp3` | 玩家跟注 |
| `act-raise.mp3` | 玩家加注/下注 |
| `act-allin.mp3` | 玩家全押 |
| `card-deal.mp3` | 发底牌（preflop 阶段开始） |
| `card-flip.mp3` | 翻公共牌（flop/turn/river） |
| `your-turn.mp3` | 轮到自己行动提示 |
| `win.mp3` | 我赢了 |
| `lose.mp3` | 我输了 |
| `showdown.mp3` | 进入摊牌阶段 |
| `egg.mp3` | 扔鸡蛋表情 |
| `rose.mp3` | 送玫瑰表情 |
| `beer.mp3` | 干杯表情 |
| `clap.mp3` | 鼓掌表情 |
| `poop.mp3` | 便便表情 |

**文件不存在时自动回退到内置合成音效，不会报错。**

### 1.2 添加背景音乐

**位置**：`client/public/bgm/`

| 文件名 | 触发场景 |
|---|---|
| `normal.mp3` | 普通对局 BGM（轻松、可循环） |
| `intense.mp3` | ALL-IN/慢摊牌 BGM（动感、激昂） |

### 1.3 调整音效音量/合成参数

**位置**：`client/src/utils/sound.js`

- BGM 目标音量：搜 `BGM_TARGET_VOL`，默认 `{ normal: 0.35, intense: 0.55 }`
- 主音量（所有音效叠加）：搜 `masterGain.gain.value = 0.35`
- 表情音效文件音量：搜 `a.volume = 0.6` in `playSfx`
- 单个合成音效参数：在 `sounds` 对象里改 `tone({ freq, dur, type, gain })`

---

## ⏱ 二、时序参数

### 2.1 自动开下一局倒计时

- **服务端**：`server/src/index.js` 搜 `5500` —— 5.5 秒后自动开下一局，3 处都需同步改
- **前端**：`client/src/views/GameView.vue` 搜 `5300` —— 横幅自动消失时间（比服务端早 200ms）
- **倒计时显示**：搜 `countdown.value = 5` 改起始值

### 2.2 操作超时（玩家不操作自动 fold）

- **位置**：`server/src/index.js` 搜 `ACTION_TIMEOUT=30` —— 默认 30 秒

### 2.3 多人 ALL-IN 慢翻牌时序

**位置**：`server/src/index.js` 搜 `runOutShowdown`

- `STEP=1400` 每翻一组牌的间隔（毫秒）
- `FINAL=1600` 翻完到结算的间隔
- `setTimeout(step,1800)` ALL-IN 闪光后到第一张牌的延迟

### 2.4 ALL-IN 闪光持续时间

**位置**：`client/src/views/GameView.vue` 搜 `allinFlash.value = false`，默认 1500ms

### 2.5 表情飞行轨迹时长

**位置**：`client/src/views/GameView.vue` CSS 搜 `@keyframes emoteTraj`，整体动画时长在 `.emote-traj { animation:emoteTraj 1.3s ... }` 中调整

### 2.6 卡牌发牌动画

**位置**：`client/src/views/GameView.vue` CSS 搜 `card-deal-enter-active`
- 普通模式：`transition:all .45s`
- ALL-IN 慢翻牌模式：`.runout-mode .card-deal-enter-active { transition:all 1.1s !important; }`

---

## 🎨 三、视觉/布局

### 3.1 牌桌大小

**位置**：`client/src/views/GameView.vue` 搜 `.felt-table`

四套响应式：
```css
.felt-table { width: min(92vw, 70vh * 16/10, 720px); height: ...; }      /* 默认 */
@media(min-width:1100px) and (min-height:700px) { ... }                    /* 大屏 */
@media(max-width:600px) and (orientation:portrait) { ... }                 /* 手机竖屏 */
@media(max-height:500px) { ... }                                            /* 矮屏/手机横屏 */
```
改 `min(...)` 里的数字即可调整尺寸上限。

### 3.2 座位位置

**位置**：`client/src/views/GameView.vue` 搜 `function seatPos`

```js
const rx = isPortrait ? 40 : 48   // 椭圆水平半径（百分比）
const ry = isPortrait ? 46 : 41   // 椭圆垂直半径
```
数字越大座位离中心越远。

### 3.3 摊牌结果浮卡

**位置**：`client/src/views/GameView.vue` 搜 `📍 摊牌结果浮卡`

```css
.showdown-banner {
  position:fixed; right:14px; top:60px;        /* 改这里调位置 */
  min-width:280px; max-width:360px;            /* 改这里调宽度 */
  border:2px solid #fbbf24;                    /* 改这里调边框颜色 */
  background:linear-gradient(...);             /* 改这里调背景 */
}
```

### 3.4 主题色 / 牌桌颜色

**位置**：`client/src/views/GameView.vue` 搜 `.theme-green`

```css
.theme-green { --felt:#1a5c38; --rim:#0f3d25; --edge:#5c3d11; }
.theme-blue  { --felt:#1e3a5f; --rim:#0f2040; --edge:#2563eb; }
.theme-dark  { --felt:#1a1a2e; --rim:#0d0d1f; --edge:#4f46e5; }
.theme-red   { --felt:#5c1a1a; --rim:#3d0f0f; --edge:#991b1b; }
```
- `--felt` 桌面绒布颜色
- `--rim` 桌面边缘渐变颜色
- `--edge` 桌面外边框颜色

要新增主题：在 CSS 加新 class，然后在 `THEMES` 数组（搜 `THEMES = [`）加配置项。

### 3.5 牌背颜色

**位置**：`client/src/views/GameView.vue` 搜 `CARD_BACKS`，加项即可

### 3.6 玩家操作徽章颜色

**位置**：`client/src/components/PlayerSeat.vue` 搜 `.act-fold`

```css
.act-fold  { background:linear-gradient(135deg, #475569, #1e293b); color:#cbd5e1; }
.act-check { background:linear-gradient(135deg, #0891b2, #0e7490); color:#fff; }
.act-call  { background:linear-gradient(135deg, #16a34a, #166534); color:#fff; }
.act-raise { background:linear-gradient(135deg, #f59e0b, #b45309); color:#fff; }
.act-allin { background:linear-gradient(135deg, #ef4444, #991b1b); color:#fde047; }
```

### 3.7 ALL-IN 全屏闪光

**位置**：`client/src/views/GameView.vue` 搜 `.allin-flash`

- 颜色：改 `background:radial-gradient(...)`
- 文字大小：改 `.allin-flash-text { font-size:80px; }`
- 文字阴影：改 `text-shadow:...`

### 3.8 操作日志（左下浮动）

**位置**：`client/src/views/GameView.vue` 搜 `.action-log`

```css
.action-log { position:fixed; left:6px; bottom:60px; width:120px; max-height:30vh; }
```

---

## 🎭 四、表情包

### 4.1 添加新表情

1. 在 `client/src/views/GameView.vue` 搜 `EMOTE_ICONS`：
   ```js
   const EMOTE_ICONS  = { egg:'🥚', rose:'🌹', beer:'🍺', clap:'👏', poop:'💩' }
   const EMOTE_LABELS = { egg:'扔鸡蛋', rose:'送玫瑰', ... }
   ```
2. 同步在 `server/src/index.js` 搜 `['egg','rose','beer','clap','poop']` 加入新 type
3. 在 `client/src/utils/sound.js` 的 `sounds` 对象加新音效函数
4. 把对应 mp3 放进 `client/public/sfx/`

### 4.2 表情菜单按钮位置

**位置**：`client/src/views/GameView.vue` 搜 `function openEmoteMenu`，改 `menuW/menuH/margin`

### 4.3 表情飞行轨迹

**位置**：`client/src/views/GameView.vue` CSS 搜 `@keyframes emoteTraj`

抛物线高度：`--mid-y` 在 `function emoteFlyStyle` 里，默认 `Math.min(from.y, to.y) - 80`，改 80 调整顶点高度。

---

## 🎮 五、游戏规则

### 5.1 起始筹码 / 盲注上限

**位置**：`client/src/views/LobbyView.vue` 搜 `[5,10,25,50,100,200]` 和 `[200,500,1000,2000,5000,10000]`

### 5.2 最低买入

**位置**：`server/src/game/PokerGame.js` 搜 `this.bigBlind*10` —— 最低买入 = 大盲 × 10

### 5.3 机器人 AI 强度

**位置**：`server/src/game/BotAI.js` 搜 `wr>=0.72` —— 改胜率阈值控制激进程度

---

## 📐 六、UI 层级（z-index）参考

| z-index | 元素 |
|---|---|
| 80 | ALL-IN 全屏闪光 |
| 75 | runout-banner（慢翻牌横幅） |
| 70 | 表情菜单浮窗 |
| 69 | 表情菜单空白遮罩 |
| 66 | 表情命中提示 |
| 65 | 表情飞行轨迹 |
| 60 | 通用 modal-mask |
| 55 | 摊牌结果浮卡 |
| 40 | 侧边栏（设置/历史） |
| 20 | 顶栏 |
| 15 | 操作日志 |
| 10 | 玩家头像倒计时圆弧 |
| 8 | 牌桌中央（公共牌） |

要新增浮层，参考此表选择合适层级。
