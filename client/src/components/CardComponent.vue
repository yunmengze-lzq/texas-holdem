<template>
  <!-- 正面牌 -->
  <div v-if="card" class="card card-face" :class="[sizeClass, isRed ? 'red' : 'black']">
    <span class="rank-top">{{ card.rank }}</span>
    <span class="suit-mid">{{ card.suit }}</span>
    <span class="rank-bot">{{ card.rank }}</span>
  </div>
  <!-- 背面牌 -->
  <div v-else class="card card-back" :class="[sizeClass, `back-${cardBack}`]">
    <div class="back-inner"></div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({
  card:     { type: Object, default: null },
  size:     { type: String, default: 'md' },   // sm | md | lg
  cardBack: { type: String, default: 'classic' }
})
const isRed   = computed(() => props.card?.suit==='♥'||props.card?.suit==='♦')
const sizeClass = computed(() => ({ sm:'card-sm', md:'card-md', lg:'card-lg' }[props.size]||'card-md'))
</script>

<style scoped>
/* ── 基础卡牌容器 ─────────────────────────────────────────── */
.card {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 2px 6px rgba(0,0,0,0.35);
  user-select: none;
  aspect-ratio: 5 / 7;
}
.card-sm  { width: 1.9rem; }
.card-md  { width: 2.8rem; }
.card-lg  { width: 3.6rem; }
@media (min-width: 640px) {
  .card-lg { width: 4.4rem; }
}

/* ── 正面（白底、黑/红字）────────────────────────────────── */
.card-face {
  background: #ffffff;
  border: 1.5px solid #d1d5db;
  font-weight: 900;
}
.card-face .rank-top {
  position: absolute; top: 2px; left: 3px;
  font-size: 0.65em; line-height: 1;
}
.card-face .rank-bot {
  position: absolute; bottom: 2px; right: 3px;
  font-size: 0.65em; line-height: 1;
  transform: rotate(180deg);
}
.card-face .suit-mid {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: 1.15em; font-weight: 400;
}
/* 黑色花色（黑桃♠梅花♣）→ 深黑色 */
.card-face.black { color: #111111; }
/* 红色花色（红心♥方块♦）→ 鲜红色 */
.card-face.red   { color: #dc2626; }

/* ── 背面 ────────────────────────────────────────────────── */
.card-back { border: 2px solid rgba(0,0,0,0.3); }
.back-inner {
  position: absolute; inset: 3px; border-radius: 3px;
  border: 1.5px solid rgba(255,255,255,0.25);
}

/* classic：深蓝 */
.back-classic { background: #1d4ed8; }
.back-classic .back-inner { background: repeating-linear-gradient(45deg,#1e40af 0,#1e40af 2px,#2563eb 2px,#2563eb 8px); }

/* red：深红 */
.back-red     { background: #991b1b; }
.back-red .back-inner { background: repeating-linear-gradient(-45deg,#7f1d1d 0,#7f1d1d 2px,#b91c1c 2px,#b91c1c 8px); }

/* gold：金棕 */
.back-gold    { background: #92400e; }
.back-gold .back-inner { background: repeating-linear-gradient(45deg,#78350f 0,#78350f 2px,#b45309 2px,#b45309 8px); }
</style>
