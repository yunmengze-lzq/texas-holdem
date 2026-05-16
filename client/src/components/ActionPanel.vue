<template>
  <div class="ap" v-if="isMyTurn && me">
    <!-- 信息栏 -->
    <div class="info-row">
      <span>底池 <b class="gold">🪙{{ (gs?.pot||0).toLocaleString() }}</b></span>
      <span v-if="callAmount>0">跟注 <b class="green">{{ callAmount }}</b></span>
      <span>我的筹码 <b class="blue">{{ (me.chips||0).toLocaleString() }}</b></span>
    </div>
    <!-- 阶段提示 -->
    <div class="stage-tip" v-if="stageTip">
      <span class="tip-dot"></span>{{ stageTip }}
    </div>
    <!-- 操作按钮 -->
    <div class="btn-row">
      <!-- 弃牌 -->
      <button @click="act('fold')"  class="abtn fold">弃牌</button>

      <!-- 过牌 / 跟注 -->
      <button v-if="callAmount===0"  @click="act('check')" class="abtn check">过牌</button>
      <button v-else                  @click="act('call')"  class="abtn call">
        跟注 <span class="mono">{{ Math.min(callAmount,me.chips) }}</span>
      </button>

      <!-- 加注组 -->
      <div class="raise-grp" v-if="me.chips > 0 && canRaise">
        <button @click="act('raise', raiseVal)" class="abtn raise">
          加注至 <span class="mono">{{ raiseVal }}</span>
        </button>
        <div class="slider-wrap">
          <input type="range" v-model.number="raiseVal"
            :min="minRaise" :max="maxRaise" :step="gs?.bigBlind||20"
            class="slider"/>
          <div class="quick-btns">
            <button v-for="q in quickSet" :key="q.v" @click="raiseVal=q.v" class="qbtn">{{ q.label }}</button>
          </div>
        </div>
      </div>

      <!-- 全押 -->
      <button v-if="me.chips>0" @click="act('allin')" class="abtn allin">全押</button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useSocketStore } from '@/stores/socket'

const store = useSocketStore()
const { gameState:gs, me, isMyTurn, callAmount } = storeToRefs(store)

const raiseVal = ref(0)

const TIPS = {
  preflop:'翻牌前 — 手牌已发，率先行动',
  flop:   '翻牌圈 — 3张公共牌，继续下注',
  turn:   '转牌圈 — 第4张公共牌亮出',
  river:  '河牌圈 — 最后一张牌，决胜时刻',
}
const stageTip = computed(()=> TIPS[gs.value?.stage]||'')

// 当前各玩家中的最高注额
const topBet   = computed(()=> Math.max(0,...(gs.value?.players?.map(p=>p.bet)||[0])))
const minRaise = computed(()=> topBet.value + (gs.value?.minRaise||gs.value?.bigBlind||20))
const maxRaise = computed(()=> (me.value?.chips||0) + (me.value?.bet||0))
const canRaise = computed(()=> maxRaise.value >= minRaise.value)

const quickSet = computed(()=>{
  const pot=gs.value?.pot||0, mb=me.value?.bet||0, mc=me.value?.chips||0, all=mc+mb
  return [
    {label:'半池', v:Math.min(all, Math.round(pot*0.5)+mb)},
    {label:'底池', v:Math.min(all, pot+mb)},
    {label:'全押', v:all},
  ].filter(q=>q.v>=minRaise.value)
   .filter((q,i,a)=>a.findIndex(x=>x.v===q.v)===i)
})

watch(minRaise, v=>{ raiseVal.value=Math.min(v, maxRaise.value) }, {immediate:true})

async function act(type, amount=0) {
  // 操作音效
  try {
    const { sounds } = await import('@/utils/sound')
    const myMax = (me.value?.chips || 0) + (me.value?.bet || 0)
    const isAllIn = type === 'allin' || ((type === 'raise' || type === 'bet') && amount >= myMax)
    if (isAllIn) sounds.allin()
    else if (type === 'fold') sounds.fold()
    else if (type === 'check') sounds.check()
    else if (type === 'call') {
      // 跟注的金额等于身上所有筹码 = 跟注 all-in
      if ((me.value?.chips || 0) <= (callAmount.value || 0)) sounds.allin()
      else sounds.call()
    }
    else if (type === 'raise' || type === 'bet') sounds.chipBet()
  } catch {}
  await store.playerAction(type, amount)
}
</script>

<style scoped>
.ap {
  background: rgba(0,0,0,0.82);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 16px;
  padding: 10px 12px;
  max-width: 540px; margin: 0 auto;
}
.info-row { display:flex; gap:12px; font-size:11px; color:#9ca3af; flex-wrap:wrap; margin-bottom:6px; }
.gold  { color:#fde68a; font-weight:700; }
.green { color:#86efac; font-weight:700; }
.blue  { color:#93c5fd; font-weight:700; }
.stage-tip {
  display:flex; align-items:center; gap:5px;
  font-size:10px; color:#6b7280; margin-bottom:6px;
}
.tip-dot { width:6px;height:6px;border-radius:50%;background:#fbbf24;animation:blink 1.2s infinite; flex-shrink:0; }
@keyframes blink{0%,100%{opacity:1}50%{opacity:0.2}}
.btn-row  { display:flex; gap:6px; align-items:flex-end; flex-wrap:wrap; justify-content:center; }
.abtn {
  padding:7px 14px; border-radius:10px; font-weight:700; font-size:12px;
  color:white; cursor:pointer; transition:all 0.12s; border:none;
  white-space:nowrap;
}
.abtn:active { transform:scale(0.95); }
.fold  { background:#374151; }   .fold:hover  { background:#4b5563; }
.check { background:#0369a1; }   .check:hover { background:#0284c7; }
.call  { background:#065f46; }   .call:hover  { background:#047857; }
.raise { background:#b45309; color:#fffbeb; } .raise:hover { background:#d97706; }
.allin { background:#991b1b; font-weight:900; } .allin:hover { background:#b91c1c; }
.mono  { font-family:monospace; }
.raise-grp { display:flex; flex-direction:column; gap:4px; align-items:center; }
.slider-wrap { display:flex; flex-direction:column; align-items:center; gap:3px; }
.slider { width:130px; accent-color:#f59e0b; }
.quick-btns { display:flex; gap:4px; }
.qbtn {
  font-size:10px; background:#1e293b; color:#fde68a; border:1px solid rgba(255,255,255,0.1);
  padding:2px 7px; border-radius:6px; cursor:pointer;
}
.qbtn:hover { background:#334155; }
</style>
