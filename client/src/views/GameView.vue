<template>
  <div class="game-root" :class="[`theme-${theme}`, { 'runout-mode': runOutMode }]">

    <!-- ── 顶栏 ──────────────────────────────────────────────── -->
    <header class="top-bar">
      <button @click="onLeave" class="leave-btn">← 离开</button>
      <div class="room-meta">
        <span class="code-badge" @click="copyCode" title="点击复制">
          🏠 {{ store.roomCode || '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;' }}
        </span>
        <span v-if="copiedCode" class="copy-ok">✓ 已复制</span>
        <span class="stage-tag" v-if="gs?.stage && gs.stage !== 'waiting'">{{ STAGE_NAMES[gs.stage] }}</span>
        <span class="hand-no"   v-if="gs?.handNumber">第{{ gs.handNumber }}局</span>
        <span class="host-crown" v-if="isHost" title="房主">👑</span>
      </div>
      <div class="top-right">
        <span class="my-chips" v-if="me">🪙 {{ (me.chips || 0).toLocaleString() }}</span>
        <button @click="toggleSound" class="icon-btn" :title="soundOn ? '关闭声音' : '开启声音'">{{ soundOn ? '🔊' : '🔇' }}</button>
        <button @click="showSettings = !showSettings" class="icon-btn">⚙️</button>
        <button @click="toggleHistory"                class="icon-btn">📋</button>
      </div>
    </header>

    <!-- ── ALL-IN 胜率 ───────────────────────────────────────── -->
    <!-- 🛟 离线卡死自救：当自己被服务端标记为离线时显示重置按钮 -->
    <div v-if="meIsOffline" class="offline-rescue">
      <span class="offline-rescue-text">⚠️ 检测到你的连接异常</span>
      <button @click="doRescue" class="offline-rescue-btn">🔧 重置我的座位</button>
    </div>
    <div class="allin-banner" v-if="allinList.length && gs?.winRates">
      <span class="allin-lbl">⚡ ALL-IN 对决</span>
      <div class="wr-list">
        <div v-for="p in allinList" :key="p.id" class="wr-row">
          <span class="wr-name">{{ p.name.replace('🤖','') }}</span>
          <div class="wr-track"><div class="wr-fill" :style="{width:(gs.winRates[p.id]||0)+'%'}"/></div>
          <span class="wr-pct">{{ gs.winRates[p.id] || 0 }}%</span>
        </div>
      </div>
    </div>

    <!-- ── 牌桌 ─────────────────────────────────────────────── -->
    <main class="table-wrap">
      <div class="felt-table">

        <!-- 固定座位（maxSeats 个位置）-->
        <div v-for="idx in maxSeats" :key="idx - 1"
          class="seat-anchor" :style="seatPos(idx - 1, maxSeats)">

          <!-- 有人坐着 -->
          <PlayerSeat
            v-if="seatOccupant(idx - 1)"
            :player="seatOccupant(idx - 1)"
            :isMe="seatOccupant(idx - 1).id === store.myId"
            :isActive="seatOccupant(idx - 1).id === gs?.currentPlayerId"
            :badge="posLabel(idx - 1)"
            :timerRemaining="seatOccupant(idx-1).id === store.timer?.playerId ? store.timer.remaining : 0"
            :timerTotal="30"
            :cardBack="store.cardBack"
            :lastAction="lastActionFor(seatOccupant(idx - 1).id)"
            @avatar-click="openEmoteMenu($event, idx - 1)"
          />

          <!-- 空座位 -->
          <div v-else class="empty-seat"
            :class="{ clickable: canSitDown }"
            @click="openSeatPicker(idx - 1)"
            :title="canSitDown ? '点击入座' : ''">
            <div class="empty-circle">
              <span v-if="canSitDown" class="plus-icon">＋</span>
              <span v-else class="lock-icon">—</span>
            </div>
            <div class="seat-label">{{ idx }}</div>
          </div>

        </div>

        <!-- 中央：公共牌 + 底池 -->
        <div class="table-center">
          <div class="community-row" :class="{ 'reveal-pulse': revealPulse }">
            <TransitionGroup name="card-deal">
              <CardComponent
                v-for="(c,i) in gs?.communityCards || []"
                :key="`c${i}`" :card="c" size="lg" :cardBack="store.cardBack"
              />
              <div
                v-for="i in Math.max(0, 5 - (gs?.communityCards?.length || 0))"
                :key="`ph${i}`" class="card-ph"
              />
            </TransitionGroup>
          </div>
          <div class="pot-box" v-if="gs?.pot > 0">
            🪙 <span class="pot-num">{{ gs.pot.toLocaleString() }}</span>
          </div>
          <div class="stage-lbl" v-if="gs?.stage && gs.stage !== 'waiting'">
            {{ STAGE_HINTS[gs.stage] || '' }}
          </div>
        </div>

      </div><!-- /felt-table -->
    </main>

    <!-- ── 观战席 ─────────────────────────────────────────────── -->
    <div class="spec-bar" v-if="spectatorList.length">
      <span class="spec-label">👁 观战</span>
      <span v-for="s in spectatorList" :key="s.id" class="spec-chip">{{ s.name }}</span>
    </div>

    <!-- ── 底部 ──────────────────────────────────────────────── -->
    <footer class="footer-area">

      <!-- 我的操作面板 -->
      <ActionPanel v-if="isMyTurn && !store.imBroke" />

      <!-- 游戏进行中但不是我的回合 -->
      <div v-else-if="gs?.stage && gs.stage !== 'waiting'" class="watch-row">
        <span v-if="store.imBroke" class="broke-msg">💸 筹码已用完，观战本局</span>
        <template v-else-if="!store.imSeated">
          <span class="watch-msg">👁 观战中</span>
          <span class="watch-tip">（游戏结束后可入座参与下一局）</span>
        </template>
        <template v-else>
          <span class="pulse-dot"></span>
          等待 <b class="text-yellow-300 mx-1">{{ actorName }}</b> 行动
          <span v-if="store.timer.playerId === gs?.currentPlayerId" class="timer-cnt">
            {{ store.timer.remaining }}s
          </span>
        </template>
      </div>

      <!-- 等待开局 -->
      <div v-else class="waiting-panel">

        <!-- 当前状态提示 -->
        <div class="wait-status">
          <span>{{ seatedCount }} / {{ maxSeats }} 人就坐</span>
          <span class="room-code-hint">
            房间码：<b class="font-mono text-yellow-300">{{ store.roomCode || '…' }}</b>
          </span>
        </div>

        <!-- 我已入座 → 显示离座按钮 -->
        <div v-if="store.imSeated" class="my-seat-row">
          <span class="seated-badge">✔ 已就坐（座位 {{ (me?.seatIdx ?? 0) + 1 }}）</span>
          <button @click="doStandUp" class="btn-standup">离开座位</button>
        </div>
        <!-- 我未入座 → 提示点击空位 -->
        <div v-else class="no-seat-hint">
          ☝️ 点击上方空座位入座，或等待当局结束后加入
        </div>

        <!-- 房主控制 -->
        <div v-if="isHost" class="host-zone">
          <div class="bot-row">
            <button @click="doAddBot" class="btn-bot" :disabled="!hasFreeSeat">🤖 添加机器人</button>
            <div class="bot-list">
              <span v-for="b in botList" :key="b.id" class="bot-chip">
                {{ b.name }}
                <button @click="doRemoveBot(b.id)" class="bot-rm-btn">✕</button>
              </span>
            </div>
          </div>
          <button v-if="seatedCount >= 2" @click="doStart" class="btn-start">🃏 开始游戏</button>
          <span v-else class="need-more">还需 {{ Math.max(0, 2 - seatedCount) }} 人入座</span>
        </div>
        <div v-else class="wait-host-msg">等待房主开始游戏…</div>

      </div>

    </footer>

    <!-- ── 入座弹窗 ───────────────────────────────────────────── -->
    <Transition name="modal">
      <div v-if="seatPicker.show" class="modal-mask" @click.self="seatPicker.show = false">
        <div class="seat-modal">
          <h3 class="modal-title">🪑 入座 · 座位 {{ seatPicker.idx + 1 }}</h3>

          <div class="form-row">
            <label>买入筹码</label>
            <select v-model="seatPicker.buyIn" class="form-sel">
              <option v-for="v in buyInPresets" :key="v" :value="v">{{ v.toLocaleString() }}</option>
            </select>
          </div>
          <div class="form-row">
            <label>自定义金额</label>
            <input v-model.number="seatPicker.buyIn" type="number"
              :min="minBuyIn" step="100" class="form-input w-28"
              @focus="$event.target.select()"/>
          </div>
          <div class="form-hint">最低买入：{{ minBuyIn.toLocaleString() }}</div>

          <div class="modal-btns">
            <button @click="doSitDown" class="btn-start">确认入座</button>
            <button @click="seatPicker.show = false" class="btn-cancel">取消</button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- ── 表情包浮动菜单（点击头像就地展开，不再弹窗）──────── -->
    <Transition name="emote-pop">
      <div v-if="emoteMenu.show" class="emote-popover"
           :style="{ left: emoteMenu.x + 'px', top: emoteMenu.y + 'px' }"
           @click.stop>
        <button v-for="(icon,t) in EMOTE_ICONS" :key="t" @click="sendEmote(t)"
                class="emote-mini-btn" :title="EMOTE_LABELS[t]">
          {{ icon }}
        </button>
      </div>
    </Transition>

    <!-- 点击空白关闭浮动菜单 -->
    <div v-if="emoteMenu.show" class="emote-mask" @click="emoteMenu.show=false"></div>

    <!-- ── 飞行表情包：从发起者飞到接收者 ─────────────────────── -->
    <!-- ── 筹码飞向胜利者 ─────────────────────────────────── -->
    <div class="chip-fly-layer">
      <div v-for="c in flyingChips" :key="c.key" class="fly-chip"
           :style="{
             '--sx': c.startX + 'px', '--sy': c.startY + 'px',
             '--ex': c.endX + 'px',   '--ey': c.endY + 'px',
             'animation-delay': c.delay + 'ms'
           }">🪙</div>
    </div>

    <div class="emote-fly-layer">
      <div v-for="e in store.emotes" :key="e._key" class="emote-traj"
           :style="emoteFlyStyle(e)">
        <div class="emote-traj-icon">{{ EMOTE_ICONS[e.type] }}</div>
      </div>
    </div>

    <!-- 命中提示（短暂在目标头像上方显示发起者名字）-->
    <div class="emote-hit-layer">
      <div v-for="e in store.emotes" :key="'hit'+e._key" class="emote-hit-tip"
           :style="emoteHitStyle(e)">
        <span class="hit-from">{{ (e.fromName || '').replace('🤖','') }}</span>
        <span class="hit-arrow">→</span>
        <span class="hit-icon">{{ EMOTE_ICONS[e.type] }}</span>
      </div>
    </div>

    <!-- ── ALL-IN 全屏闪光 ─────────────────────────────────────── -->
    <Transition name="flash">
      <div v-if="allinFlash" class="allin-flash">
        <div class="allin-flash-text">⚡ ALL IN ⚡</div>
      </div>
    </Transition>

    <!-- ── 慢翻牌横幅（多人 all-in 时显示） ─────────────────── -->
    <Transition name="flash">
      <div v-if="runOutMode" class="runout-banner" :class="{ 'reveal-pulse': revealPulse }">
        <span class="xb-cnt">ALIVE</span>
        🎴 RUN IT OUT · 慢慢翻牌
        <span class="xb-dots"><i>.</i><i>.</i><i>.</i></span>
      </div>
    </Transition>

    <!-- ── 摊牌横幅（取代弹窗，直接在桌面下方）─────────────────── -->
    <Transition name="showdown-slide">
      <div v-if="showdownBanner && showdownInfo" class="showdown-banner">
        <div class="sb-title">🏆 本局结果</div>
        <div class="sb-rows">
          <div v-for="r in showdownInfo.results" :key="r.playerId" class="sb-row" :class="{ 'sb-winner': r.won > 0 }">
            <span class="sb-name">{{ r.name }}{{ r.won > 0 ? ' 🏆' : '' }}</span>
            <span class="sb-cards">
              <CardComponent v-for="(c,i) in r.cards" :key="i" :card="c" size="sm" :cardBack="store.cardBack"/>
            </span>
            <span class="sb-hand">{{ r.hand }}</span>
            <span class="sb-won" :class="r.won > 0 ? 'pos' : 'zero'">
              {{ r.won > 0 ? '+' + r.won : '—' }}
            </span>
          </div>
        </div>
        <div class="sb-actions">
          <!-- 任何人都能点"立即开始下一局"，避免房主出局/断线时游戏卡住 -->
          <button @click="quickNext" class="sb-next-btn">▶ 立即开始 ({{ countdown }}s)</button>
          <button @click="closeBanner" class="sb-close-btn" title="隐藏此卡片">✕</button>
        </div>
      </div>
    </Transition>

    <!-- ── 历史面板 ────────────────────────────────────────────── -->
    <Transition name="panel-slide">
      <div v-if="showHistory" class="side-panel">
        <div class="panel-hdr"><span>📋 牌局历史</span><button @click="showHistory=false">✕</button></div>
        <div class="panel-body">
          <div v-if="!historyList.length" class="empty-panel">暂无记录</div>
          <div v-for="h in [...historyList].reverse()" :key="h.handNumber" class="hist-item">
            <div class="hist-title">第 {{ h.handNumber }} 局</div>
            <div class="hist-board">
              <CardComponent v-for="(c,i) in h.communityCards" :key="i" :card="c" size="sm" :cardBack="store.cardBack"/>
            </div>
            <div v-for="r in h.results" :key="r.playerId" class="hist-row">
              <span class="hist-name">{{ r.name }}</span>
              <span class="hist-hand">{{ r.hand }}</span>
              <span :class="r.won>0?'text-green-400':'text-red-400'" class="font-mono text-xs">
                {{ r.won>0?'+':'' }}{{ r.won }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Transition>

    <!-- ── 设置面板 ────────────────────────────────────────────── -->
    <Transition name="panel-slide">
      <div v-if="showSettings" class="side-panel">
        <div class="panel-hdr"><span>⚙️ 外观设置</span><button @click="showSettings=false">✕</button></div>
        <div class="panel-body gap-4">
          <div class="setting-group">
            <div class="setting-label">桌面主题</div>
            <div class="setting-opts">
              <button v-for="t in THEMES" :key="t.id" class="opt-btn"
                :class="{selected: theme === t.id}" :style="{background: t.color}"
                @click="store.setTheme(t.id)">{{ t.name }}</button>
            </div>
          </div>
          <div class="setting-group">
            <div class="setting-label">牌背颜色</div>
            <div class="setting-opts">
              <button v-for="b in CARD_BACKS" :key="b.id" class="opt-btn"
                :class="{selected: cardBack === b.id}" :style="{background: b.color}"
                @click="store.setCardBack(b.id)">{{ b.name }}</button>
            </div>
          </div>
        </div>
      </div>
    </Transition>

    <!-- ── 行动日志 ────────────────────────────────────────────── -->
    <div class="action-log" v-if="!showHistory && !showSettings">
      <TransitionGroup name="log-fade">
        <div v-for="(log,i) in recentLogs" :key="`l${i}${log.time}`" class="log-entry">
          <span class="log-who">{{ log.player }}</span>
          <span class="log-what">{{ log.action }}</span>
          <span v-if="log.amount > 0" class="log-amt">{{ log.amount }}</span>
        </div>
      </TransitionGroup>
    </div>

  </div>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount, onMounted } from 'vue'
import { useRouter, onBeforeRouteLeave } from 'vue-router'
import { sounds, startBgm, stopBgm, isEnabled, setEnabled } from '@/utils/sound'
import { storeToRefs } from 'pinia'
import { useSocketStore } from '@/stores/socket'
import { useAuthStore }   from '@/stores/auth'
import PlayerSeat    from '@/components/PlayerSeat.vue'
import CardComponent from '@/components/CardComponent.vue'
import ActionPanel   from '@/components/ActionPanel.vue'

const router    = useRouter()
const store     = useSocketStore()
const authStore = useAuthStore()
const { gameState: gs, roomConfig, theme, cardBack, timer, isMyTurn, isHost, runOutMode, runOutDealCount } = storeToRefs(store)

// ── 基础 computed ────────────────────────────────────────────
const maxSeats    = computed(() => roomConfig.value?.maxPlayers || 6)
const allPlayers  = computed(() => gs.value?.players || [])
const me          = computed(() => store.me)

// 按座位 idx 找到该座位的玩家（seated=true 且 seatIdx 匹配）
function seatOccupant(idx) {
  return allPlayers.value.find(p => p.seated && p.seatIdx === idx) ?? null
}

// 观战者列表
const spectatorList = computed(() => allPlayers.value.filter(p => !p.seated && p.connected))
const botList       = computed(() => allPlayers.value.filter(p => p.isBot))
const seatedCount   = computed(() => allPlayers.value.filter(p => p.seated && p.connected).length)
const allinList     = computed(() => allPlayers.value.filter(p => (gs.value?.revealedPlayers || []).includes(p.id)))
const actorName     = computed(() => allPlayers.value.find(p => p.id === gs.value?.currentPlayerId)?.name || '')
const recentLogs    = computed(() => (gs.value?.actionLog || []).slice(-6).reverse())

// 是否有空座（任意一个 seats 槽为 null）
const hasFreeSeat = computed(() => {
  const seats = gs.value?.seats ?? []
  return seats.some(s => s === null)
})

// 我能否点击空位入座（未入座，且游戏未进行或允许旁观者候场）
const canSitDown = computed(() => !store.imSeated)

// 🛟 检测自己是否被服务端标记为离线（典型的"重新进入牌桌变离线"bug 表现）
// 条件：我在房间里、且就坐、但 connected=false —— 明显异常，提供一键重置
const meIsOffline = computed(() => {
  const m = me.value
  return !!(m && m.seated && m.connected === false)
})

// 一键救场：调用 forceLeave 彻底清掉服务端的僵尸座位，然后回大厅
async function doRescue() {
  if (!confirm('将强制退出当前房间以重置你的状态，然后返回大厅。继续？')) return
  await store.forceLeave()
  router.push('/lobby')
}

// ── 座位弹窗 ─────────────────────────────────────────────────
const seatPicker = ref({ show: false, idx: 0, buyIn: 1000 })
const minBuyIn   = computed(() => (roomConfig.value?.bigBlind ?? 20) * 10)
const buyInPresets = computed(() => {
  const def = roomConfig.value?.buyIn || 1000
  return [...new Set([minBuyIn.value, def, def * 2, def * 5])]
    .filter(v => v >= minBuyIn.value)
    .sort((a, b) => a - b)
})

function openSeatPicker(idx) {
  if (!canSitDown.value) return
  const occupant = seatOccupant(idx)
  if (occupant) return          // 已有人
  seatPicker.value = { show: true, idx, buyIn: roomConfig.value?.buyIn || 1000 }
}

async function doSitDown() {
  // 注意：不要在这里关闭弹窗，等服务端确认后再关，避免误以为成功
  const idx = seatPicker.value.idx
  const buyIn = Number(seatPicker.value.buyIn) || 0
  console.log('[sitDown] click confirm:', { idx, buyIn, minBuyIn: minBuyIn.value })

  if (!Number.isInteger(idx) || idx < 0) {
    alert('座位编号无效')
    return
  }
  if (!buyIn || buyIn < minBuyIn.value) {
    alert(`买入筹码最低 ${minBuyIn.value}`)
    return
  }
  if (!store.connected) {
    alert('未连接到服务器，请刷新页面重试')
    return
  }

  try {
    const r = await store.sitDown(idx, buyIn)
    console.log('[sitDown] server response:', r)
    if (r?.error) {
      alert('入座失败：' + r.error)
    } else {
      seatPicker.value.show = false
    }
  } catch (e) {
    console.error('[sitDown] exception:', e)
    alert('入座请求异常：' + (e?.message || e))
  }
}

async function doStandUp() {
  const r = await store.standUp()
  if (r?.error) alert(r.error)
}

// ── 音效 / 动画状态 ──────────────────────────────────────────
const soundOn = ref(isEnabled())
function toggleSound() { soundOn.value = !soundOn.value; setEnabled(soundOn.value); if (soundOn.value) startBgm(allinList.value.length > 0); else stopBgm() }

// 全屏 ALL-IN 闪光 + 摊牌横幅
const allinFlash = ref(false)
const showdownBanner = ref(false)
const showdownInfo = ref(null)
// 慢翻牌模式直接用 store.runOutMode

// 监听阶段变化触发音效和动画
let lastStage = null
let lastActionLogLen = 0
let lastActionLogKey = ''
let lastCommunityLen = 0
let lastAllinCount = 0
watch(gs, (s) => {
  if (!s) return
  // 阶段切换音效
  if (s.stage !== lastStage) {
    if (s.stage === 'preflop') {
      sounds.cardDeal()
      // 新一局开始：清除 ALL-IN BGM，切回普通 BGM；同时清掉摊牌横幅
      if (lastStage === 'waiting' || lastStage === 'showdown' || lastStage === null) {
        if (soundOn.value) startBgm(false)
        lastAllinCount = 0
        showdownBanner.value = false
        showdownInfo.value = null
      }
    }
    else if (s.stage === 'flop' || s.stage === 'turn' || s.stage === 'river') sounds.cardFlip()
    else if (s.stage === 'showdown') sounds.showdown()
    lastStage = s.stage
  }
  // 公共牌新增动画
  const len = s.communityCards?.length || 0
  if (len > lastCommunityLen) { sounds.cardFlip(); lastCommunityLen = len }
  if (len === 0) lastCommunityLen = 0
  // ALL-IN 触发：基于玩家 allin 字段（任何人 all-in 都会触发动画）
  const allinNow = (s.players || []).filter(p => p.allin).length
  if (allinNow > lastAllinCount && s.stage !== 'showdown') {
    sounds.allin()
    allinFlash.value = true
    setTimeout(() => { allinFlash.value = false }, 1500)
    if (soundOn.value) startBgm(true)
  }
  lastAllinCount = allinNow
  // 我的回合提示音（慢翻牌期间不响）
  if (!runOutMode.value && s.currentPlayerId === store.myId && s.stage && s.stage !== 'waiting') sounds.yourTurn()

  // ★ 所有人听到所有人的操作音效（基于 actionLog 增量）
  // 动作名 → 音效函数映射
  const ACT_SOUND = { '弃牌':'fold', '过牌':'check', '跟注':'call', '加注至':'chipBet', '下注':'chipBet', '全押':'allin' }
  const log = s.actionLog || []
  // 用最后一条的时间+player+action 作为 key 去重
  const latest = log[log.length - 1]
  const key = latest ? `${latest.time}_${latest.player}_${latest.action}` : ''
  if (log.length > lastActionLogLen && key && key !== lastActionLogKey) {
    const fn = ACT_SOUND[latest.action]
    if (fn && sounds[fn]) {
      // 如果是自己的操作，ActionPanel.act 已经立即播过了，不要重复
      const myName = me.value?.name
      if (latest.player !== myName) {
        try { sounds[fn]() } catch {}
      }
    }
    lastActionLogKey = key
  }
  lastActionLogLen = log.length
}, { deep: true })

// ── 慢翻牌悬念动画：每揭示一张，触发"牌面翻转"+ 心跳节奏 ──
const revealPulse = ref(false)
watch(runOutDealCount, () => {
  revealPulse.value = false
  requestAnimationFrame(() => { revealPulse.value = true })
  setTimeout(() => { revealPulse.value = false }, 700)
})

// ── 接管 handResult：不再用弹窗，改为牌桌中央横幅
const countdown = ref(5)
let countdownTimer = null

// ── 筹码飞向胜利者动画 ─────────────────────────────────────
// flyingChips: 飞行中的筹码元素列表（每个 winner 发射多枚）
const flyingChips = ref([])
function launchChipFly(winners) {
  const potEl = document.querySelector('.pot-box')
  const start = potEl
    ? (r => ({ x: r.left + r.width/2, y: r.top + r.height/2 }))(potEl.getBoundingClientRect())
    : { x: window.innerWidth/2, y: window.innerHeight/2 }
  winners.forEach((w, wi) => {
    const el = document.querySelector(`[data-player-id="${w.playerId}"]`)
    if (!el) return
    const rect = el.getBoundingClientRect()
    const end = { x: rect.left + rect.width/2, y: rect.top + rect.height/2 }
    // 每个 winner 发射 6 枚筹码，错开延迟
    for (let i = 0; i < 6; i++) {
      flyingChips.value.push({
        key: `${w.playerId}_${Date.now()}_${i}`,
        startX: start.x + (Math.random()-0.5)*20,
        startY: start.y + (Math.random()-0.5)*20,
        endX:   end.x + (Math.random()-0.5)*10,
        endY:   end.y + (Math.random()-0.5)*10,
        delay:  wi * 150 + i * 80
      })
    }
  })
  setTimeout(() => { flyingChips.value = [] }, 2500)
}

watch(() => store.handResult, v => {
  if (v) {
    showdownInfo.value = { results: v, board: [...(gs.value?.communityCards || [])] }
    showdownBanner.value = true
    // 启动倒计时（与服务端 5.5s 同步）
    countdown.value = 5
    if (countdownTimer) clearInterval(countdownTimer)
    countdownTimer = setInterval(() => {
      countdown.value = Math.max(0, countdown.value - 1)
      if (countdown.value <= 0) { clearInterval(countdownTimer); countdownTimer = null }
    }, 1000)
    // 赢家音效
    const myWin = v.find(r => r.playerId === store.myId)
    if (myWin && myWin.won > 0) sounds.win()
    else if (myWin) sounds.lose()
    // ★ 筹码飞向所有胜者（延迟 200ms 等横幅出来，用户先看到结果再看到飞行）
    const winners = v.filter(r => r.won > 0)
    if (winners.length) setTimeout(() => launchChipFly(winners), 200)
    // 5.3 秒后自动隐藏（与服务端 5.5s nextHand 同步，比服务端早 200ms 消失）
    setTimeout(() => { showdownBanner.value = false; showdownInfo.value = null }, 5300)
  } else {
    showdownBanner.value = false
    showdownInfo.value = null
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null }
  }
})

onMounted(() => { if (soundOn.value) setTimeout(() => startBgm(false), 500) })
onBeforeUnmount(() => stopBgm())

// ── 历史 ─────────────────────────────────────────────────────
const showHistory  = ref(false)
const showSettings = ref(false)
const historyList  = ref([])
watch(() => gs.value?.handHistory, v => { if (v?.length) historyList.value = [...v] }, { immediate: true, deep: true })

async function toggleHistory() {
  showHistory.value = !showHistory.value
  if (showHistory.value) {
    const r = await store.getHistory()
    if (r?.ok && r.history?.length) historyList.value = r.history
    if (gs.value?.handHistory?.length) historyList.value = gs.value.handHistory
  }
}

// ── 房间码复制 ────────────────────────────────────────────────
const copiedCode = ref(false)
function copyCode() {
  navigator.clipboard?.writeText(store.roomCode || '').then(() => {
    copiedCode.value = true
    setTimeout(() => { copiedCode.value = false }, 2000)
  })
}

// ── 房主操作 ─────────────────────────────────────────────────
async function doStart()   { const r = await store.startGame(); if (r?.error) alert(r.error) }
// 房主点"立即开始下一局"：横幅 1 秒后强制消失，避免一直挂着
async function quickNext() {
  const r = await store.nextHand()
  if (r?.error) { alert(r.error); return }
  setTimeout(() => {
    showdownBanner.value = false
    showdownInfo.value = null
  }, 1000)
}
// 关闭横幅按钮：立即隐藏（不影响下一局开局逻辑）
function closeBanner() {
  showdownBanner.value = false
  showdownInfo.value = null
}
async function doAddBot()  { const r = await store.addBot();    if (r?.error) alert(r.error) }
function doRemoveBot(id)    { store.removeBot(id) }

// ── 离开 ─────────────────────────────────────────────────────
// _leavingExplicitly: 用户点击了"离开"按钮主动退出，避免路由守卫重复 leaveRoom
const _leavingExplicitly = ref(false)
async function onLeave() {
  if (confirm('确定离开房间？')) {
    _leavingExplicitly.value = true
    await store.leaveRoom()   // 等服务端确认再跳转
    router.push('/lobby')
  }
}

// 路由切换时（无论何种方式）确保把房间状态清理掉，避免"已在房间"卡死
onBeforeRouteLeave(async () => {
  if (!_leavingExplicitly.value) {
    try { await store.leaveRoom() } catch {}
  }
})

// 关闭/刷新页面时尝试通知服务端离开（best-effort）
function _onBeforeUnload() {
  try { store.socket?.emit('leaveRoom', {}) } catch {}
}
onMounted(() => {
  window.addEventListener('beforeunload', _onBeforeUnload)
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', _onBeforeUnload)
})

// 窗口尺寸变化时强制重排（座位椭圆需要根据横竖屏切换）
const _resizeKey = ref(0)
function _onResize() { _resizeKey.value++ }
onMounted(() => { window.addEventListener('resize', _onResize); window.addEventListener('orientationchange', _onResize) })
onBeforeUnmount(() => { window.removeEventListener('resize', _onResize); window.removeEventListener('orientationchange', _onResize); stopBgm() })

// ── 座位椭圆布局（我在底部）──────────────────────────────────
function seatPos(seatIdx, total) {
  _resizeKey.value
  if (total === 0) return {}
  const myIdx    = me.value?.seatIdx ?? 0
  const offset   = typeof myIdx === 'number' ? myIdx : 0
  const angle    = ((360 / total) * (seatIdx - offset)) + 90
  const rad      = angle * Math.PI / 180

  // 📍 椭圆半径会根据屏幕方向 + 玩家数量动态调整
  // 想调整座位间距：改下面 4 个变量即可
  // - 数字越大 → 座位离中心越远 → 间距越大（但要小于 50 否则飞出椭圆）
  // - 数字越小 → 座位越靠中心 → 间距越小
  const isPortrait = window.innerHeight > window.innerWidth
  const isMobile   = window.innerWidth < 600

  let rx, ry
  if (isMobile && isPortrait) {
    // 手机竖屏：椭圆较窄高，rx 大让座位横向更分开，ry 大让上下座位更远
    // total=2: 紧凑；total=6: 充分展开
    rx = 42 + Math.min(total, 6)        // 6 人时 rx=48
    ry = 46 + Math.min(total, 6) * 0.5  // 6 人时 ry=49
  } else if (isPortrait) {
    rx = 40; ry = 46
  } else {
    // 横屏（电脑/平板）：rx 大 ry 小
    rx = 46 + Math.min(total, 6) * 0.3  // 6 人时 rx≈47.8
    ry = 40 + Math.min(total, 6) * 0.3
  }
  const cx = 50 + rx * Math.cos(rad)
  const cy = 50 + ry * Math.sin(rad)
  return { position: 'absolute', left: `${cx}%`, top: `${cy}%`, transform: 'translate(-50%,-50%)' }
}

function posLabel(seatIdx) {
  const { dealerSeat: d, sbSeat: sb, bbSeat: bb } = gs.value || {}
  if (d == null) return ''
  if (seatIdx === d)  return 'D'
  if (seatIdx === sb) return 'SB'
  if (seatIdx === bb) return 'BB'
  return ''
}

// ── 玩家最近一次操作（取自 actionLog）─────────────────────────
const ACT_TYPE = { '弃牌':'fold', '过牌':'check', '跟注':'call', '加注至':'raise', '下注':'bet', '全押':'allin' }
function lastActionFor(playerId) {
  const log = gs.value?.actionLog || []
  const player = allPlayers.value.find(p => p.id === playerId)
  if (!player) return null
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].player === player.name && log[i].handNumber === gs.value?.handNumber) {
      return { type: ACT_TYPE[log[i].action] || 'check', amount: log[i].amount || 0 }
    }
  }
  return null
}

// ── 表情包 ────────────────────────────────────────────────────
const emoteMenu = ref({ show: false, targetId: null, targetName: '', x: 0, y: 0 })
function openEmoteMenu({ player, x, y }) {
  // 把菜单放在头像右侧（如果空间够），否则左侧。垂直居中对齐。
  const menuW = 220, menuH = 50
  const margin = 8
  let menuX = x + 28 + margin                // 头像右侧
  let menuY = y - menuH / 2
  if (menuX + menuW > window.innerWidth - 8) menuX = x - 28 - menuW - margin   // 太靠右就放左侧
  if (menuY < 60) menuY = 60
  if (menuY + menuH > window.innerHeight - 60) menuY = window.innerHeight - 60 - menuH
  emoteMenu.value = { show: true, targetId: player.id, targetName: player.name.replace('🤖',''), x: menuX, y: menuY }
}
async function sendEmote(type) {
  const target = emoteMenu.value.targetId
  emoteMenu.value.show = false
  if (!target) return
  await store.throwEmote(target, type)
  try { sounds[type]?.() } catch {}
}
const EMOTE_ICONS  = { egg: '🥚', rose: '🌹', beer: '🍺', clap: '👏', poop: '💩' }
const EMOTE_LABELS = { egg: '扔鸡蛋', rose: '送玫瑰', beer: '干杯', clap: '鼓掌', poop: '便便' }

// 查找玩家头像在屏幕上的位置
function playerScreenPos(playerId) {
  const el = document.querySelector(`[data-player-id="${playerId}"]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

// 计算每个飞行表情包的起终点 CSS 变量，供 keyframe 使用
function emoteFlyStyle(e) {
  const from = playerScreenPos(e.fromId) || { x: window.innerWidth / 2, y: window.innerHeight - 80 }
  const to   = playerScreenPos(e.toId)   || { x: window.innerWidth / 2, y: 80 }
  return {
    '--from-x': from.x + 'px',
    '--from-y': from.y + 'px',
    '--to-x':   to.x + 'px',
    '--to-y':   to.y + 'px',
    // 控制飞行抛物线的高度
    '--mid-y':  Math.min(from.y, to.y) - 80 + 'px'
  }
}
function emoteHitStyle(e) {
  const to = playerScreenPos(e.toId) || { x: window.innerWidth / 2, y: 80 }
  return { left: to.x + 'px', top: (to.y - 50) + 'px' }
}

// 监听 store.emotes，新表情触发音效
watch(() => store.emotes.length, (n, old) => {
  if (n > (old || 0)) {
    const latest = store.emotes[store.emotes.length - 1]
    if (latest) try { sounds[latest.type]?.() } catch {}
  }
})

// ── 静态配置 ─────────────────────────────────────────────────
const STAGE_NAMES = { preflop:'翻牌前', flop:'翻牌', turn:'转牌', river:'河牌', showdown:'摊牌', waiting:'等待' }
const STAGE_HINTS = {
  preflop: '翻牌前 — 手牌已发',
  flop:    '翻牌 — 3张公共牌',
  turn:    '转牌 — 第4张',
  river:   '河牌 — 最后一张，决战！',
}
const THEMES = [
  { id:'green', name:'绿毡',  color:'#1a5c38' },
  { id:'blue',  name:'深蓝',  color:'#1e3a5f' },
  { id:'dark',  name:'暗夜',  color:'#1a1a2e' },
  { id:'red',   name:'热血',  color:'#5c1a1a' },
]
const CARD_BACKS = [
  { id:'classic', name:'深蓝', color:'#1d4ed8' },
  { id:'red',     name:'深红', color:'#991b1b' },
  { id:'gold',    name:'金色', color:'#92400e' },
]
</script>

<style scoped>
/* ── 主题变量 ───────────────────────────────────────────────── */
.theme-green { --felt:#1a5c38; --rim:#0f3d25; --edge:#5c3d11; }
.theme-blue  { --felt:#1e3a5f; --rim:#0f2040; --edge:#2563eb; }
.theme-dark  { --felt:#1a1a2e; --rim:#0d0d1f; --edge:#4f46e5; }
.theme-red   { --felt:#5c1a1a; --rim:#3d0f0f; --edge:#991b1b; }

/* ── 布局 ───────────────────────────────────────────────────── */
.game-root { display:flex; flex-direction:column; height:100dvh; overflow:hidden; background:#0f172a; color:white; }

/* ── 顶栏 ───────────────────────────────────────────────────── */
.top-bar { display:flex; align-items:center; justify-content:space-between; padding:5px 10px; background:rgba(0,0,0,0.65); border-bottom:1px solid rgba(255,255,255,0.07); flex-shrink:0; z-index:20; gap:6px; }
.leave-btn { font-size:12px; color:#9ca3af; padding:3px 7px; border-radius:6px; cursor:pointer; white-space:nowrap; }
.leave-btn:hover { color:white; background:rgba(255,255,255,0.1); }
.room-meta { display:flex; align-items:center; gap:5px; flex-wrap:wrap; flex:1; min-width:0; }
.code-badge { background:rgba(250,204,21,0.12); color:#fde68a; font-family:monospace; font-weight:700; font-size:12px; padding:2px 8px; border-radius:6px; cursor:pointer; border:1px solid rgba(250,204,21,0.2); white-space:nowrap; user-select:none; }
.code-badge:hover { background:rgba(250,204,21,0.22); }
.copy-ok   { font-size:10px; color:#4ade80; }
.stage-tag { background:rgba(255,255,255,0.09); color:#cbd5e1; font-size:10px; padding:2px 6px; border-radius:5px; white-space:nowrap; }
.hand-no   { font-size:10px; color:#6b7280; white-space:nowrap; }
.host-crown{ font-size:14px; }
.top-right { display:flex; align-items:center; gap:5px; flex-shrink:0; }
.my-chips  { font-family:monospace; font-weight:700; font-size:12px; color:#fde68a; white-space:nowrap; }
.icon-btn  { font-size:15px; padding:3px; border-radius:5px; cursor:pointer; }
.icon-btn:hover { background:rgba(255,255,255,0.1); }

/* ── ALL-IN 横幅 ─────────────────────────────────────────────── */
.allin-banner { background:rgba(153,27,27,.65); border-bottom:1px solid rgba(239,68,68,.35); padding:5px 10px; flex-shrink:0; }

/* 🛟 离线卡死自救横幅（顶部条状，只在自己被判离线时出现） */
.offline-rescue {
  flex-shrink:0; display:flex; align-items:center; justify-content:center; gap:12px;
  padding:8px 12px;
  background:linear-gradient(135deg, rgba(220,38,38,.9), rgba(124,45,18,.9));
  border-bottom:2px solid #fbbf24;
  animation:offlinePulse 1.5s ease-in-out infinite;
}
.offline-rescue-text { color:#fde68a; font-size:12px; font-weight:700; }
.offline-rescue-btn  { background:#fbbf24; color:#7c2d12; font-size:12px; font-weight:900; padding:5px 14px; border-radius:10px; cursor:pointer; border:none; box-shadow:0 2px 8px rgba(0,0,0,.4); transition:.15s; }
.offline-rescue-btn:hover { transform:scale(1.05); background:#fde047; }
@keyframes offlinePulse {
  0%,100%{ box-shadow:0 0 0 rgba(251,191,36,.4); }
  50%    { box-shadow:0 0 24px rgba(251,191,36,.7); }
}
.allin-lbl    { display:block; font-size:9px; font-weight:700; color:#fca5a5; margin-bottom:3px; }
.wr-list      { display:flex; flex-direction:column; gap:2px; }
.wr-row       { display:flex; align-items:center; gap:5px; }
.wr-name      { width:55px; font-size:9px; color:white; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.wr-track     { flex:1; height:5px; background:rgba(255,255,255,.12); border-radius:3px; overflow:hidden; }
.wr-fill      { height:100%; background:linear-gradient(90deg,#f59e0b,#10b981); border-radius:3px; transition:width .6s; }
.wr-pct       { width:28px; text-align:right; font-size:9px; font-weight:700; color:#fde68a; font-family:monospace; }

/* ── 牌桌 ───────────────────────────────────────────────────── */
.table-wrap {
  flex:1; display:flex; align-items:center; justify-content:center;
  padding:8px 6px;
  min-height:0;        /* 关键：允许 flex 子元素收缩 */
  overflow:hidden;
}
.felt-table {
  position:relative;
  /* 同时受宽和高约束：宽不超过可用宽度的 92%，高不超过 wrap 容器的 100%
     比例 16:10 -> 宽高互相推算，取最小值 */
  width:  min(92vw, 70vh * 16/10, 720px);
  height: min(70vh, 92vw * 10/16, 450px);
  background:radial-gradient(ellipse 80% 70% at 50% 50%, var(--felt) 50%, var(--rim) 100%);
  border-radius:50%;
  border:6px solid var(--edge);
  box-shadow:
    0 0 0 2px rgba(255,255,255,.05),
    0 8px 40px rgba(0,0,0,.7),
    inset 0 3px 8px rgba(255,255,255,.06);
}
/* 大屏：更宽松 */
@media(min-width:1100px) and (min-height:700px){
  .felt-table {
    width:  min(72vw, 78vh * 16/9, 880px);
    height: min(78vh, 72vw * 9/16, 495px);
  }
}
/* 手机竖屏：竖椭圆，给上下留出空间 */
@media(max-width:600px) and (orientation:portrait){
  .table-wrap { padding:4px 2px; }
  .felt-table {
    /* 加大：占 64vh + 96vw，给玩家头像更多伸展空间，避免相邻座位拥挤 */
    width:  min(96vw, 64vh * 3/4);
    height: min(64vh, 96vw * 4/3);
    border-width:5px;
  }
  /* 中央公共牌区缩小，避免被外圈座位"挤进来" */
  .community-row { transform:scale(.82); }
  .pot-box       { font-size:11px; padding:2px 8px; }

  /* 📍 玩家头像缩小：从 42px → 36px，给相邻座位留呼吸空间 */
  /* 想再调小：改下面 .avatar 的 width/height */
  /* :deep() 让父组件能修改子组件 PlayerSeat 的 scoped 样式 */
  .seat-anchor :deep(.avatar) { width:36px; height:36px; }
  .seat-anchor :deep(.avatar-letter) { font-size:15px; }
  .seat-anchor :deep(.avatar-icon)   { font-size:18px; }
  /* 信息区缩小 */
  .seat-anchor :deep(.info)   { font-size:9px; }
  .seat-anchor :deep(.pname)  { font-size:9px; }
  .seat-anchor :deep(.chips)  { font-size:9px; }
  /* 底牌缩小 */
  .seat-anchor :deep(.hole-cards) { gap:1px; transform:scale(.85); }
}
/* 横屏小屏（手机横屏）*/
@media(max-height:500px){
  .felt-table {
    width:  min(80vw, 80vh * 16/10);
    height: min(80vh, 80vw * 10/16);
    border-width:5px;
  }
}
.seat-anchor { position:absolute; }

/* ── 空座位 ─────────────────────────────────────────────────── */
.empty-seat { display:flex; flex-direction:column; align-items:center; gap:3px; }
.empty-seat.clickable { cursor:pointer; }
.empty-circle {
  width:42px; height:42px; border-radius:50%;
  border:2px dashed rgba(255,255,255,0.18);
  display:flex; align-items:center; justify-content:center;
  background:rgba(0,0,0,0.2);
  transition:all .2s;
}
.clickable .empty-circle:hover { border-color:rgba(250,204,21,.7); background:rgba(250,204,21,.1); }
.plus-icon  { font-size:18px; color:rgba(255,255,255,0.35); }
.clickable .empty-circle:hover .plus-icon { color:#fde68a; }
.lock-icon  { font-size:16px; color:rgba(255,255,255,0.2); }
.seat-label { font-size:9px; color:rgba(255,255,255,0.2); }

/* ── 桌面中央 ───────────────────────────────────────────────── */
.table-center { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; pointer-events:none; z-index:8; }
.community-row { display:flex; gap:5px; align-items:center; justify-content:center; }
.card-ph       { width:3.4rem; flex-shrink:0; aspect-ratio:5/7; border-radius:6px; border:2px dashed rgba(255,255,255,0.1); }
@media(max-width:480px){ .card-ph{ width:2.4rem; } }
.pot-box { display:flex; align-items:center; gap:3px; background:rgba(0,0,0,.55); padding:3px 10px; border-radius:12px; font-family:monospace; color:#fde68a; font-size:12px; font-weight:700; }
.stage-lbl { font-size:9px; color:rgba(255,255,255,.3); letter-spacing:.04em; }

/* ── 观战席 ─────────────────────────────────────────────────── */
.spec-bar   { flex-shrink:0; display:flex; align-items:center; gap:5px; padding:3px 10px; background:rgba(0,0,0,.3); border-top:1px solid rgba(255,255,255,.05); }
.spec-label { font-size:10px; color:#6b7280; }
.spec-chip  { font-size:10px; background:rgba(255,255,255,.07); color:#9ca3af; padding:1px 6px; border-radius:8px; }

/* ── 底部 ───────────────────────────────────────────────────── */
.footer-area { flex-shrink:0; padding:5px 10px 10px; min-height:55px; max-height:220px; overflow:hidden; }

/* 小屏紧凑模式：进一步压缩顶栏底栏，给牌桌让出更多空间 */
@media(max-height:700px){
  .top-bar     { padding:3px 8px; }
  .footer-area { padding:3px 8px 6px; min-height:45px; max-height:160px; }
  .spec-bar    { padding:2px 8px; }
  .stage-tag,.hand-no { font-size:9px; }
}
@media(max-width:600px){
  .top-bar     { padding:3px 6px; gap:4px; }
  .my-chips    { font-size:11px; }
  .icon-btn    { font-size:13px; padding:2px; }
  .leave-btn   { font-size:11px; padding:2px 5px; }
  .footer-area { padding:3px 6px 6px; min-height:40px; }
}

.waiting-panel { display:flex; flex-direction:column; align-items:center; gap:6px; padding:3px 0; }
.wait-status   { display:flex; align-items:center; gap:8px; font-size:12px; color:#9ca3af; flex-wrap:wrap; justify-content:center; }
.room-code-hint{ font-size:11px; color:#6b7280; }

.my-seat-row   { display:flex; align-items:center; gap:8px; }
.seated-badge  { font-size:11px; color:#4ade80; }
.btn-standup   { font-size:11px; background:rgba(255,255,255,.08); color:#9ca3af; padding:4px 10px; border-radius:8px; cursor:pointer; }
.btn-standup:hover { background:rgba(255,255,255,.15); }

.no-seat-hint  { font-size:11px; color:#fbbf24; }

.host-zone { display:flex; flex-direction:column; align-items:center; gap:5px; }
.bot-row   { display:flex; align-items:center; gap:6px; flex-wrap:wrap; justify-content:center; }
.btn-bot   { background:#4f46e5; color:white; font-size:11px; font-weight:700; padding:5px 12px; border-radius:9px; cursor:pointer; transition:background .15s; }
.btn-bot:hover    { background:#4338ca; }
.btn-bot:disabled { opacity:.4; cursor:not-allowed; }
.bot-list  { display:flex; gap:3px; flex-wrap:wrap; }
.bot-chip  { display:flex; align-items:center; gap:2px; background:#374151; color:#d1d5db; font-size:10px; padding:2px 7px; border-radius:8px; }
.bot-rm-btn{ color:#9ca3af; cursor:pointer; font-size:11px; } .bot-rm-btn:hover{ color:#f87171; }
.btn-start { background:#059669; color:white; font-size:13px; font-weight:700; padding:7px 20px; border-radius:11px; cursor:pointer; box-shadow:0 2px 10px rgba(5,150,105,.35); transition:all .15s; }
.btn-start:hover { background:#047857; }
.need-more { font-size:11px; color:#6b7280; }
.wait-host-msg { font-size:11px; color:#6b7280; }

.watch-row  { display:flex; align-items:center; justify-content:center; gap:5px; font-size:12px; color:#9ca3af; padding:6px 0; flex-wrap:wrap; }
.broke-msg  { color:#f87171; font-size:12px; }
.watch-msg  { color:#60a5fa; }
.watch-tip  { color:#6b7280; font-size:10px; }
.pulse-dot  { width:7px; height:7px; border-radius:50%; background:#facc15; animation:pulse 1.2s infinite; flex-shrink:0; }
@keyframes pulse{ 0%,100%{opacity:1} 50%{opacity:.3} }
.timer-cnt  { color:#fbbf24; font-weight:700; font-family:monospace; margin-left:4px; }

/* ── 入座弹窗 ───────────────────────────────────────────────── */
.modal-mask  { position:fixed; inset:0; z-index:60; background:rgba(0,0,0,.72); display:flex; align-items:center; justify-content:center; padding:16px; }
.seat-modal  { background:#1e293b; border:1px solid rgba(255,255,255,.12); border-radius:18px; padding:22px; width:100%; max-width:300px; }
.modal-title { font-size:16px; font-weight:700; color:#fde68a; margin-bottom:16px; text-align:center; }
.form-row    { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; font-size:12px; color:#9ca3af; }
.form-sel,.form-input { background:#334155; border:1px solid rgba(255,255,255,.1); color:white; border-radius:7px; padding:4px 8px; font-size:12px; }
.form-hint   { font-size:10px; color:#6b7280; text-align:right; margin-bottom:14px; }
.modal-btns  { display:flex; gap:8px; justify-content:center; }
.btn-cancel  { background:rgba(255,255,255,.08); color:#9ca3af; font-size:12px; font-weight:600; padding:7px 16px; border-radius:9px; cursor:pointer; }

/* ── 结算 ───────────────────────────────────────────────────── */
.result-overlay { position:fixed; inset:0; z-index:50; background:rgba(0,0,0,.72); display:flex; align-items:center; justify-content:center; padding:16px; }
.result-box     { background:#1e293b; border:1px solid rgba(255,255,255,.1); border-radius:18px; padding:18px; width:100%; max-width:370px; max-height:80vh; overflow-y:auto; }
.result-title   { font-size:16px; font-weight:900; color:#fde68a; text-align:center; margin-bottom:10px; }
.result-board   { display:flex; gap:3px; justify-content:center; margin-bottom:10px; }
.result-rows    { display:flex; flex-direction:column; gap:7px; }
.result-row     { display:flex; align-items:center; justify-content:space-between; gap:7px; padding:5px 0; border-bottom:1px solid rgba(255,255,255,.05); }
.rp-left        { display:flex; flex-direction:column; gap:2px; flex:1; min-width:0; }
.rp-name        { font-size:12px; font-weight:700; color:white; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rp-hand        { font-size:9px; color:#a78bfa; }
.rp-cards       { display:flex; gap:2px; flex-wrap:wrap; }
.rp-won         { font-family:monospace; font-weight:700; font-size:13px; white-space:nowrap; }
.rp-won.pos     { color:#4ade80; } .rp-won.neg { color:#f87171; }
.rp-won.zero    { color:#6b7280; }
.winner-tag     { font-size:9px; color:#fbbf24; margin-left:4px; font-weight:600; }
.result-actions { display:flex; gap:7px; justify-content:center; margin-top:12px; }

/* ── 侧边面板 ───────────────────────────────────────────────── */
.side-panel { position:fixed; right:0; top:0; bottom:0; width:270px; z-index:40; background:#0f172a; border-left:1px solid rgba(255,255,255,.08); display:flex; flex-direction:column; box-shadow:-4px 0 20px rgba(0,0,0,.5); }
.panel-hdr  { display:flex; align-items:center; justify-content:space-between; padding:11px 14px; border-bottom:1px solid rgba(255,255,255,.07); font-weight:700; font-size:13px; }
.panel-hdr button { font-size:15px; color:#6b7280; cursor:pointer; } .panel-hdr button:hover{ color:white; }
.panel-body { flex:1; overflow-y:auto; padding:10px; display:flex; flex-direction:column; gap:9px; }
.empty-panel{ color:#4b5563; font-size:12px; text-align:center; padding:20px 0; }
.hist-item  { background:#1e293b; border-radius:9px; padding:9px; }
.hist-title { font-size:10px; color:#fde68a; font-weight:700; margin-bottom:3px; }
.hist-board { display:flex; gap:2px; flex-wrap:wrap; margin-bottom:5px; }
.hist-row   { display:flex; align-items:center; justify-content:space-between; font-size:10px; padding:1px 0; }
.hist-name  { color:#e2e8f0; flex:1; } .hist-hand{ color:#a78bfa; flex:1; text-align:center; }
.setting-group { display:flex; flex-direction:column; gap:7px; }
.setting-label { font-size:11px; color:#9ca3af; font-weight:600; }
.setting-opts  { display:flex; gap:5px; flex-wrap:wrap; }
.opt-btn { color:white; font-size:10px; font-weight:700; padding:5px 11px; border-radius:7px; cursor:pointer; border:2px solid transparent; transition:all .15s; }
.opt-btn.selected { border-color:#facc15; transform:scale(1.05); }

/* ── 行动日志 ───────────────────────────────────────────────── */
.action-log { position:fixed; left:6px; bottom:60px; width:120px; display:flex; flex-direction:column-reverse; gap:2px; pointer-events:none; z-index:15; max-height:30vh; }
/* 📱 手机端隐藏左下操作日志（玩家操作徽章已经显示在每个头像上，避免遮挡） */
@media(max-width:600px) { .action-log { display:none; } }
.log-entry  { display:flex; gap:3px; align-items:baseline; background:rgba(0,0,0,.5); padding:2px 5px; border-radius:5px; font-size:9px; }
.log-who    { color:#fde68a; font-weight:700; max-width:45px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.log-what   { color:#d1d5db; } .log-amt{ color:#86efac; font-family:monospace; }

/* ── 动画 ───────────────────────────────────────────────────── */
.card-deal-enter-active { transition:all .3s cubic-bezier(.34,1.56,.64,1); }
.card-deal-enter-from   { opacity:0; transform:scale(.6) translateY(-16px); }
.result-slide-enter-active,.result-slide-leave-active { transition:all .22s; }
.result-slide-enter-from,.result-slide-leave-to { opacity:0; transform:scale(.93); }
.panel-slide-enter-active,.panel-slide-leave-active { transition:transform .2s ease; }
.panel-slide-enter-from,.panel-slide-leave-to { transform:translateX(100%); }
.modal-enter-active,.modal-leave-active { transition:all .2s; }
.modal-enter-from,.modal-leave-to { opacity:0; transform:scale(.92); }
.log-fade-enter-active { transition:all .25s; }
.log-fade-enter-from   { opacity:0; transform:translateX(-10px); }

/* ── ALL-IN 全屏闪光 ─────────────────────────────────────────── */
.allin-flash {
  position:fixed; inset:0; z-index:80; pointer-events:none;
  display:flex; align-items:center; justify-content:center;
  background:radial-gradient(circle at 50% 50%, rgba(239,68,68,.45), rgba(0,0,0,.7));
  animation:allinPulse 1.5s ease-out;
}
.allin-flash-text {
  font-size:80px; font-weight:900; color:#fde047;
  text-shadow:0 0 30px #f59e0b, 0 0 60px #ef4444, 0 4px 0 #7c2d12;
  letter-spacing:.05em;
  animation:allinZoom 1.5s cubic-bezier(.34,1.56,.64,1);
  font-family:'Playfair Display',serif;
}
@keyframes allinPulse { 0%{opacity:0} 15%{opacity:1} 70%{opacity:1} 100%{opacity:0} }
@keyframes allinZoom { 0%{transform:scale(.2) rotate(-12deg);opacity:0} 30%{transform:scale(1.3) rotate(3deg);opacity:1} 60%{transform:scale(1) rotate(0)} 100%{transform:scale(1.1);opacity:0} }
.flash-enter-active,.flash-leave-active { transition:opacity .3s; }
.flash-enter-from,.flash-leave-to { opacity:0; }

/* ── RUN IT OUT 慢翻牌横幅 ─────────────────────────────────── */
.runout-banner {
  position:fixed; top:50px; left:50%; transform:translateX(-50%);
  z-index:75; padding:8px 22px; border-radius:24px;
  background:linear-gradient(135deg, rgba(220,38,38,.95), rgba(124,45,18,.95));
  border:2px solid #fbbf24; color:#fde68a;
  font-weight:900; font-size:13px; letter-spacing:.08em;
  box-shadow:0 0 30px rgba(251,191,36,.5);
  animation:runoutPulse 1.8s ease-in-out infinite;
}
@keyframes runoutPulse {
  0%,100% { transform:translateX(-50%) scale(1); box-shadow:0 0 30px rgba(251,191,36,.5); }
  50%     { transform:translateX(-50%) scale(1.05); box-shadow:0 0 50px rgba(251,191,36,.8); }
}
/* 每张牌揭示时的"心跳"白闪 */
.reveal-pulse { animation:revealFlash .7s ease-out; }
@keyframes revealFlash {
  0%   { filter:brightness(2.2); transform:scale(1.04); }
  100% { filter:brightness(1);   transform:scale(1); }
}

/* 慢翻牌模式下的卡牌：动画更慢、更戏剧化 */
.runout-mode .card-deal-enter-active { transition:all 1.1s cubic-bezier(.34,1.56,.64,1) !important; }
.runout-mode .card-deal-enter-from   { opacity:0 !important; transform:scale(.3) translateY(-50px) rotateY(180deg) !important; }

/* 慢翻牌横幅里的装饰 */
.runout-banner .xb-dots { display:inline-block; margin-left:6px; letter-spacing:4px; font-size:11px; }
.runout-banner .xb-dots i { animation:xbDot 1.2s infinite; opacity:.3; }
.runout-banner .xb-dots i:nth-child(2){ animation-delay:.2s; }
.runout-banner .xb-dots i:nth-child(3){ animation-delay:.4s; }
@keyframes xbDot { 0%,100%{opacity:.2} 50%{opacity:1} }

/* ── 表情包浮动菜单（点击头像旁就地展开）─────────────── */
.emote-mask { position:fixed; inset:0; z-index:69; background:transparent; }
.emote-popover {
  position:fixed; z-index:70;
  display:flex; gap:6px;
  background:linear-gradient(160deg, rgba(30,41,59,.97), rgba(15,23,42,.97));
  border:1px solid rgba(251,191,36,.4);
  border-radius:24px;
  padding:6px 10px;
  box-shadow:0 8px 30px rgba(0,0,0,.7), 0 0 20px rgba(251,191,36,.25);
  backdrop-filter:blur(8px);
}
.emote-mini-btn {
  width:36px; height:36px; border-radius:50%;
  background:rgba(255,255,255,.06);
  font-size:22px; line-height:1;
  cursor:pointer; display:flex; align-items:center; justify-content:center;
  transition:transform .15s, background .15s;
  border:none; padding:0;
}
.emote-mini-btn:hover { background:rgba(251,191,36,.25); transform:scale(1.2) rotate(-8deg); }
.emote-mini-btn:active { transform:scale(.9); }
.emote-pop-enter-active { transition:all .25s cubic-bezier(.34,1.56,.64,1); }
.emote-pop-leave-active { transition:all .15s; }
.emote-pop-enter-from { opacity:0; transform:scale(.5); }
.emote-pop-leave-to   { opacity:0; transform:scale(.85); }

/* ── 飞行表情包：从发起者抛物线飞向目标 ─────────────── */
.emote-fly-layer { position:fixed; inset:0; pointer-events:none; z-index:65; }

/* ──────────────────────────────────────────────────────────────
   🪙 筹码飞向胜利者动画
   - 想改数量：GameView.vue 搜 for (let i = 0; i < 6; i++) 改数字
   - 想改速度：改下面 animation 时长 (1.2s)
   - 想改图标：改上面模板里的 🪙 为其他 emoji
   ────────────────────────────────────────────────────────────── */
.chip-fly-layer { position:fixed; inset:0; pointer-events:none; z-index:58; }
.fly-chip {
  position:fixed; left:0; top:0;
  font-size:28px; line-height:1;
  filter:drop-shadow(0 2px 6px rgba(0,0,0,.7)) drop-shadow(0 0 8px rgba(251,191,36,.6));
  opacity:0;
  animation:chipFly 1.2s cubic-bezier(.4,.1,.4,1) forwards;
  will-change:transform;
}
@keyframes chipFly {
  0%   { transform:translate(calc(var(--sx) - 50%), calc(var(--sy) - 50%)) scale(.5); opacity:0; }
  10%  { opacity:1; transform:translate(calc(var(--sx) - 50%), calc(var(--sy) - 50%)) scale(1.1); }
  80%  { opacity:1; transform:translate(calc(var(--ex) - 50%), calc(var(--ey) - 50%)) scale(1); }
  100% { opacity:0; transform:translate(calc(var(--ex) - 50%), calc(var(--ey) - 50%)) scale(1.8) rotate(360deg); }
}
.emote-traj {
  position:fixed; left:0; top:0;
  font-size:48px; line-height:1;
  filter:drop-shadow(0 4px 10px rgba(0,0,0,.7));
  /* 抛物线轨迹：1.2s 内从 from → mid（最高点）→ to，伴随旋转和缩放 */
  animation:emoteTraj 1.3s cubic-bezier(.5,0,.75,.5) forwards;
}
.emote-traj-icon {
  display:inline-block;
  animation:emoteSpin 1.3s linear forwards;
}
@keyframes emoteTraj {
  0%   { transform:translate(calc(var(--from-x) - 50%), calc(var(--from-y) - 50%)) scale(.6); opacity:0; }
  10%  { opacity:1; transform:translate(calc(var(--from-x) - 50%), calc(var(--from-y) - 50%)) scale(1.1); }
  50%  { transform:translate(calc((var(--from-x) + var(--to-x))/2 - 50%), calc(var(--mid-y) - 50%)) scale(1.2); }
  90%  { opacity:1; transform:translate(calc(var(--to-x) - 50%), calc(var(--to-y) - 50%)) scale(1); }
  100% { opacity:0; transform:translate(calc(var(--to-x) - 50%), calc(var(--to-y) - 50%)) scale(1.6); }
}
@keyframes emoteSpin {
  0%   { transform:rotate(-30deg); }
  100% { transform:rotate(540deg); }
}

/* 命中提示：表情飞到时在目标头像上方短暂显示 "发起者 → 🥚" */
.emote-hit-layer { position:fixed; inset:0; pointer-events:none; z-index:66; }
.emote-hit-tip {
  position:fixed; transform:translate(-50%, 0);
  display:flex; align-items:center; gap:4px;
  background:rgba(0,0,0,.7); color:#fde68a;
  padding:3px 8px; border-radius:10px;
  font-size:11px; font-weight:700; white-space:nowrap;
  /* 等待飞行结束（1.2s）后才显示 */
  opacity:0;
  animation:emoteHit 2s ease-out 1.1s forwards;
}
.hit-icon { font-size:14px; }
.hit-arrow { color:#9ca3af; }
@keyframes emoteHit {
  0%   { opacity:0; transform:translate(-50%, 8px); }
  15%  { opacity:1; transform:translate(-50%, 0); }
  75%  { opacity:1; transform:translate(-50%, 0); }
  100% { opacity:0; transform:translate(-50%, -10px); }
}

/* ── 摊牌横幅（牌桌下方就地展开）──────────────────────────── */
/* ──────────────────────────────────────────────────────────────
   📍 摊牌结果浮卡（非阻塞，可同时看牌桌）
   - 想改位置：调整 right/top
   - 想改大小：调整 min-width/max-width
   - 想改颜色：改 background 渐变和 border 颜色
   ────────────────────────────────────────────────────────────── */
.showdown-banner {
  position:fixed; right:14px; top:60px;
  z-index:55; min-width:280px; max-width:360px; max-height:calc(100vh - 100px); overflow-y:auto;
  background:linear-gradient(135deg, rgba(15,23,42,.95), rgba(30,41,59,.95));
  border:2px solid #fbbf24; border-radius:14px;
  padding:12px 14px; box-shadow:0 0 30px rgba(251,191,36,.35),0 8px 30px rgba(0,0,0,.7);
  backdrop-filter:blur(8px);
}
@media(max-width:600px){
  .showdown-banner { right:8px; left:8px; top:55px; max-width:none; min-width:0; padding:10px; }
}
.sb-title { font-size:14px; font-weight:900; color:#fde68a; text-align:center; margin-bottom:10px; letter-spacing:.05em; }
.sb-rows  { display:flex; flex-direction:column; gap:6px; }
.sb-row   { display:grid; grid-template-columns:1fr auto auto auto; gap:10px; align-items:center; padding:5px 8px; border-radius:8px; background:rgba(255,255,255,.04); font-size:11px; }
/* 📱 手机端：改成两行布局，第一行名字+金额，第二行牌+牌型 */
@media(max-width:600px){
  .sb-row {
    display:flex; flex-wrap:wrap; align-items:center; gap:6px 8px;
    padding:6px 10px; font-size:11px;
  }
  .sb-row .sb-name { flex:1 1 auto; min-width:0; }
  .sb-row .sb-won  { flex:0 0 auto; order:2; }
  .sb-row .sb-cards{ order:3; flex:0 0 auto; }
  .sb-row .sb-hand { order:4; flex:1 1 100%; font-size:10px; }
}
.sb-row.sb-winner { background:linear-gradient(90deg, rgba(251,191,36,.18), rgba(251,191,36,.05)); border:1px solid rgba(251,191,36,.4); }
.sb-name  { color:#e2e8f0; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sb-cards { display:flex; gap:2px; }
.sb-hand  { color:#a78bfa; font-size:10px; white-space:nowrap; }
.sb-won   { font-family:monospace; font-weight:900; font-size:13px; }
.sb-won.pos  { color:#4ade80; }
.sb-won.zero { color:#6b7280; }
.sb-tip   { text-align:center; font-size:10px; color:#9ca3af; animation:tipBlink 1.5s infinite; flex:1; }
.sb-actions { display:flex; align-items:center; gap:8px; margin-top:10px; padding-top:8px; border-top:1px solid rgba(255,255,255,.08); }
.sb-next-btn { background:linear-gradient(135deg,#059669,#047857); color:white; font-size:12px; font-weight:800; padding:6px 14px; border-radius:10px; cursor:pointer; border:none; box-shadow:0 2px 8px rgba(5,150,105,.4); transition:transform .15s; }
.sb-next-btn:hover { transform:scale(1.05); background:linear-gradient(135deg,#047857,#065f46); }
.sb-close-btn { background:rgba(255,255,255,.08); color:#9ca3af; width:24px; height:24px; border-radius:50%; cursor:pointer; border:none; font-size:13px; line-height:1; transition:.15s; }
.sb-close-btn:hover { background:rgba(255,255,255,.15); color:white; }
@keyframes tipBlink { 0%,100%{opacity:.6} 50%{opacity:1} }
.showdown-slide-enter-active { transition:all .35s cubic-bezier(.34,1.56,.64,1); }
.showdown-slide-leave-active { transition:all .25s; }
.showdown-slide-enter-from   { opacity:0; transform:translateX(100%); }
.showdown-slide-leave-to     { opacity:0; transform:translateX(50%); }

/* ── 发牌动画增强 ────────────────────────────────────────── */
.card-deal-enter-active { transition:all .45s cubic-bezier(.34,1.56,.64,1); }
.card-deal-enter-from   { opacity:0; transform:scale(.4) translateY(-30px) rotateY(180deg); }
</style>
