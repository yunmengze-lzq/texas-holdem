<template>
  <div class="seat" :class="{ 'seat-active': isActive, 'seat-folded': player.folded, 'seat-me': isMe, 'seat-offline': !player.connected && !player.allin }">

    <!-- 倒计时圆弧（仅自己的计时器用高亮色） -->
    <svg v-if="isActive && !player.allin && timerRemaining > 0" class="timer-svg" viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="3.5"/>
      <circle cx="24" cy="24" r="21" fill="none"
        :stroke="isMe ? '#facc15' : '#60a5fa'"
        stroke-width="3.5"
        stroke-dasharray="131.9"
        :stroke-dashoffset="131.9 * (1 - timerRemaining / timerTotal)"
        stroke-linecap="round"
        transform="rotate(-90 24 24)"
        style="transition: stroke-dashoffset 1s linear;"/>
    </svg>

    <!-- 头像圆 -->
    <div class="avatar" :class="isMe ? 'avatar-me' : 'avatar-other'"
         :data-player-id="player.id"
         :style="{ cursor: !isMe ? 'pointer' : 'default' }"
         @click.stop="onAvatarClick($event)">
      <span v-if="player.name.startsWith('🤖')" class="avatar-icon">🤖</span>
      <span v-else class="avatar-letter">{{ player.name[0]?.toUpperCase() }}</span>
      <span v-if="player.allin"  class="badge badge-allin">ALL IN</span>
      <span v-if="!player.connected && !player.allin" class="badge badge-offline">离线</span>
    </div>

    <!-- 最近一次操作的浮动徽章（preflop / flop / turn / river 都显示）-->
    <Transition name="act-pop">
      <div v-if="lastAction" class="act-badge" :class="'act-' + lastAction.type">
        {{ ACT_LABELS[lastAction.type] }}
        <span v-if="lastAction.amount > 0" class="act-amt">{{ lastAction.amount }}</span>
      </div>
    </Transition>

    <!-- 手牌展示（在座位旁） -->
    <div v-if="player.cardCount > 0 || (player.cards && player.cards.length > 0)" class="hole-cards">
      <template v-if="player.cards && player.cards.length > 0">
        <CardComponent
          v-for="(c, i) in player.cards" :key="i"
          :card="c" size="sm" :cardBack="cardBack"
        />
      </template>
      <template v-else>
        <!-- 背面牌占位 -->
        <CardComponent v-for="i in player.cardCount" :key="i" size="sm" :cardBack="cardBack"/>
      </template>
    </div>

    <!-- 姓名 + 筹码 -->
    <div class="info">
      <div class="pname" :class="isMe ? 'text-yellow-300' : 'text-white'">
        {{ displayName }}
        <span v-if="isMe" class="me-tag">我</span>
      </div>
      <div class="chips">🪙 {{ (player.chips||0).toLocaleString() }}</div>
      <!-- 最优牌型提示（翻牌后且手牌可见时）-->
      <Transition name="hand-pop">
        <div v-if="player.bestHand" class="best-hand">{{ player.bestHand }}</div>
      </Transition>
    </div>

    <!-- 本轮下注筹码 -->
    <div v-if="player.bet > 0" class="bet-chip">🪙 {{ player.bet }}</div>

    <!-- 位置标记（D/SB/BB）-->
    <div v-if="badge" class="pos-badge" :class="`pos-${badge.toLowerCase()}`">{{ badge }}</div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import CardComponent from './CardComponent.vue'

const props = defineProps({
  player:         { type: Object,  required: true },
  isMe:           { type: Boolean, default: false },
  isActive:       { type: Boolean, default: false },
  badge:          { type: String,  default: '' },
  timerRemaining: { type: Number,  default: 0 },
  timerTotal:     { type: Number,  default: 30 },
  cardBack:       { type: String,  default: 'classic' },
  lastAction:     { type: Object,  default: null }   // { type, amount }
})
const emit = defineEmits(['avatar-click'])

function onAvatarClick(ev) {
  if (!props.isMe) {
    const rect = ev.currentTarget.getBoundingClientRect()
    emit('avatar-click', { player: props.player, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
  }
}

const ACT_LABELS = {
  fold:'弃牌', check:'过牌', call:'跟注', raise:'加注', bet:'下注', allin:'全押'
}

const displayName = computed(()=> props.player.name.replace('🤖','').slice(0,8))
</script>

<style scoped>
/* ── 座位容器 ───────────────────────────────────────────── */
.seat {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 58px;
  transition: opacity 0.3s;
}
.seat-folded  { opacity: 0.35; filter: grayscale(0.6); }
.seat-offline { opacity: 0.5; }

/* ── 倒计时圆弧 ─────────────────────────────────────────── */
.timer-svg {
  position: absolute;
  inset: -4px;
  width: calc(100% + 8px);
  height: calc(100% + 8px);
  pointer-events: none;
  z-index: 10;
}

/* ── 头像 ───────────────────────────────────────────────── */
.avatar {
  position: relative;
  width: 42px; height: 42px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-weight: 900;
  box-shadow: 0 2px 8px rgba(0,0,0,0.4);
  transition: box-shadow 0.2s;
}
.avatar-me    { background: linear-gradient(135deg, #0ea5e9, #6366f1); }
.avatar-other { background: linear-gradient(135deg, #374151, #1f2937); border: 1px solid rgba(255,255,255,0.15); }
.seat-active .avatar { box-shadow: 0 0 0 3px #facc15, 0 0 20px rgba(250,204,21,0.5); }
.seat-me.seat-active .avatar { box-shadow: 0 0 0 3px #facc15, 0 0 24px rgba(250,204,21,0.6); }
.avatar-icon   { font-size: 1.3rem; }
.avatar-letter { font-size: 1.1rem; color: white; }

/* 状态徽章 */
.badge {
  position: absolute;
  bottom: -4px; left: 50%;
  transform: translateX(-50%);
  font-size: 8px; font-weight: 900;
  padding: 1px 4px;
  border-radius: 10px;
  white-space: nowrap;
  line-height: 1.4;
}
.badge-allin   { background: #dc2626; color: white; }
.badge-offline { background: #4b5563; color: #d1d5db; }

/* ── 手牌 ───────────────────────────────────────────────── */
.hole-cards {
  display: flex;
  gap: 2px;
  margin-top: 1px;
}

/* ── 名字+筹码 ──────────────────────────────────────────── */
.info { text-align: center; }
.pname {
  font-size: 11px; font-weight: 700;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  max-width: 70px;
  line-height: 1.2;
}
.me-tag {
  display: inline-block;
  margin-left: 2px;
  font-size: 9px;
  background: #facc15; color: #000;
  padding: 0 3px; border-radius: 3px;
  font-weight: 900;
}
.chips { font-size: 10px; color: #fde68a; font-family: monospace; line-height: 1.2; }

/* 最优牌型 */
.best-hand {
  font-size: 9px; font-weight: 700;
  color: #86efac;
  background: rgba(0,0,0,0.5);
  padding: 1px 4px; border-radius: 4px;
  margin-top: 1px;
  white-space: nowrap;
}
.hand-pop-enter-active { animation: pop 0.3s ease; }
@keyframes pop { 0%{transform:scale(0.5);opacity:0} 70%{transform:scale(1.15)} 100%{transform:scale(1);opacity:1} }

/* ── 下注筹码 ───────────────────────────────────────────── */
.bet-chip {
  position: absolute;
  top: -18px; left: 50%;
  transform: translateX(-50%);
  background: rgba(0,0,0,0.75);
  color: #fde68a;
  font-size: 9px; font-family: monospace; font-weight: 700;
  padding: 1px 5px; border-radius: 8px;
  white-space: nowrap; z-index: 5;
}

/* ── 位置标记 ───────────────────────────────────────────── */
.pos-badge {
  position: absolute;
  top: -6px; right: -6px;
  width: 18px; height: 18px; border-radius: 50%;
  font-size: 8px; font-weight: 900;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 1px 4px rgba(0,0,0,0.5);
  z-index: 6;
}
.pos-d  { background: #ffffff; color: #111; }
.pos-sb { background: #3b82f6; color: #fff; }
.pos-bb { background: #f59e0b; color: #000; }

/* ── 玩家操作浮动徽章 ─────────────────────────────────── */
.act-badge {
  position: absolute; top: -22px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 4px;
  padding: 2px 8px; border-radius: 12px;
  font-size: 10px; font-weight: 800; white-space: nowrap;
  box-shadow: 0 2px 8px rgba(0,0,0,.5);
  z-index: 12;
  border: 1px solid rgba(255,255,255,.2);
}
.act-amt   { font-family: monospace; font-size: 11px; }
.act-fold  { background: linear-gradient(135deg, #475569, #1e293b); color: #cbd5e1; }
.act-check { background: linear-gradient(135deg, #0891b2, #0e7490); color: #fff; }
.act-call  { background: linear-gradient(135deg, #16a34a, #166534); color: #fff; }
.act-raise,.act-bet { background: linear-gradient(135deg, #f59e0b, #b45309); color: #fff; }
.act-allin { background: linear-gradient(135deg, #ef4444, #991b1b); color: #fde047;
             animation: actAllinPulse .8s ease-in-out infinite; }
@keyframes actAllinPulse { 0%,100%{transform:translateX(-50%) scale(1)} 50%{transform:translateX(-50%) scale(1.1)} }
.act-pop-enter-active { transition: all .3s cubic-bezier(.34,1.56,.64,1); }
.act-pop-leave-active { transition: all .3s; }
.act-pop-enter-from { opacity: 0; transform: translateX(-50%) translateY(8px) scale(.6); }
.act-pop-leave-to   { opacity: 0; transform: translateX(-50%) translateY(-8px) scale(.9); }
</style>
