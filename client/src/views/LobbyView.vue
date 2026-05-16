<template>
  <div class="lobby">
    <header class="lobby-hdr">
      <h1 class="title">🃏 德州扑克</h1>
      <div class="user-row">
        <span class="chip-b">🪙 {{ authStore.user?.chips?.toLocaleString() }}</span>
        <span class="uname">{{ authStore.user?.username }}</span>
        <button @click="logout" class="logout-btn">退出</button>
      </div>
    </header>
    <div class="lobby-body">
      <div class="left-col">
        <div class="panel">
          <div class="panel-title">🔗 加入房间</div>
          <input v-model="joinCode" maxlength="6" placeholder="输入6位房间码" class="code-input"
            @input="joinCode=joinCode.toUpperCase()" @keyup.enter="doJoin"/>
          <button @click="doJoin" :disabled="!joinCode||joining" class="btn btn-blue w-full">
            {{ joining?'加入中...':'加入游戏' }}
          </button>
        </div>
        <div class="panel">
          <div class="panel-title">➕ 创建房间</div>
          <div class="form-row"><label>最大人数</label>
            <select v-model="cfg.maxPlayers" class="form-sel">
              <option v-for="n in [2,3,4,5,6,8,9,10]" :key="n" :value="n">{{ n }} 人</option>
            </select>
          </div>
          <div class="form-row"><label>小盲注</label>
            <select v-model="cfg.smallBlind" @change="cfg.bigBlind=cfg.smallBlind*2" class="form-sel">
              <option v-for="b in [5,10,25,50,100,200]" :key="b" :value="b">{{ b }}</option>
            </select>
          </div>
          <div class="form-row"><label>大盲注</label>
            <input v-model.number="cfg.bigBlind" type="number" class="form-input w-20"/>
          </div>
          <div class="form-row"><label>默认买入</label>
            <select v-model="cfg.buyIn" class="form-sel">
              <option v-for="b in [200,500,1000,2000,5000,10000]" :key="b" :value="b">{{ b }}</option>
            </select>
          </div>
          <button @click="doCreate" :disabled="creating" class="btn btn-green w-full mt-1">
            {{ creating?'创建中...':'🃏 创建房间' }}
          </button>
        </div>
        <div class="panel panel-warn" v-if="showForce">
          <div class="panel-title text-yellow-400">⚠️ 无法加入？</div>
          <p class="text-gray-400 text-xs mb-2">提示"已在房间"但进不去时点此清理。</p>
          <button @click="doForce" class="btn btn-warn w-full">🔧 强制清理</button>
        </div>
        <button @click="showForce=!showForce" class="toggle-btn">{{ showForce?'收起':'遇到问题？' }}</button>
      </div>
      <div class="right-col">
        <div class="list-hdr">
          <span class="panel-title">🎮 公开房间</span>
          <button @click="loadRooms" class="refresh-btn">🔄</button>
        </div>
        <div v-if="!rooms.length" class="empty">暂无房间</div>
        <div v-for="room in rooms" :key="room.id" class="room-card" @click="quickJoin(room.id)">
          <div class="rc-top">
            <span class="rc-code">{{ room.code }}</span>
            <span class="rc-status" :class="room.stage==='waiting'?'st-wait':'st-play'">
              {{ room.stage==='waiting'?'等待中':'游戏中' }}
            </span>
          </div>
          <div class="rc-meta">
            <span>👥 {{ room.seatedCount||room.playerCount }}/{{ room.maxPlayers }}</span>
            <span v-if="room.botCount">🤖×{{ room.botCount }}</span>
            <span>盲注 {{ room.smallBlind }}/{{ room.bigBlind }}</span>
            <span>默认买入 {{ room.buyIn }}</span>
          </div>
        </div>
      </div>
    </div>
    <div v-if="errMsg" class="err-toast" @click="errMsg=''">⚠️ {{ errMsg }}</div>
  </div>
</template>
<script setup>
import{ref,onMounted,onUnmounted}from'vue'
import{useRouter}from'vue-router'
import{useAuthStore}from'@/stores/auth'
import{useSocketStore}from'@/stores/socket'
const router=useRouter(),authStore=useAuthStore(),store=useSocketStore()
const joinCode=ref(''),joining=ref(false),creating=ref(false)
const rooms=ref([]),errMsg=ref(''),showForce=ref(false)
const cfg=ref({smallBlind:10,bigBlind:20,maxPlayers:6,buyIn:1000})
let rt=null
onMounted(async ()=>{
  if(!authStore.isLoggedIn){router.push('/');return}
  // 连接（已连接则跳过 io 重建）
  store.connect(authStore.token)
  // 进入大厅说明用户不再想留在房间。若本地或服务端还残留房间状态，强制清理。
  // 这能修复"未点击离开 → 退出后无法重新进入房间"的卡死问题。
  try { await store.forceLeave() } catch {}
  loadRooms();rt=setInterval(loadRooms,10000)
})
onUnmounted(()=>clearInterval(rt))
async function loadRooms(){try{const r=await fetch('/api/rooms');rooms.value=await r.json()}catch{}}
async function doJoin(){
  if(!joinCode.value)return;joining.value=true
  const r=await store.joinRoom(joinCode.value);joining.value=false
  if(r?.error){errMsg.value=r.error;showForce.value=r.error.includes('已在');return}
  router.push('/game')
}
async function quickJoin(id){
  const r=await store.joinRoom(id)
  if(r?.error){errMsg.value=r.error;showForce.value=r.error.includes('已在');return}
  router.push('/game')
}
async function doCreate(){
  creating.value=true
  const r=await store.createRoom(cfg.value);creating.value=false
  if(r?.error){errMsg.value=r.error;return}
  router.push('/game')
}
async function doForce(){await store.forceLeave();errMsg.value='✅ 已清理';showForce.value=false}
function logout(){store.disconnect();authStore.logout();router.push('/')}
</script>
<style scoped>
.lobby{@apply min-h-screen flex flex-col bg-gray-900;background:radial-gradient(ellipse at top,#1a3a2a,#0f172a 55%);}
.lobby-hdr{@apply flex items-center justify-between px-5 py-3 bg-black/40 border-b border-white/10;}
.title{@apply text-2xl font-black text-yellow-300;font-family:'Playfair Display',serif;}
.user-row{@apply flex items-center gap-3;}
.chip-b{@apply text-yellow-300 font-mono font-bold text-sm;}
.uname{@apply text-gray-300 text-sm;}
.logout-btn{@apply text-gray-500 hover:text-white text-xs border border-gray-600 px-2 py-1 rounded transition-colors;}
.lobby-body{@apply flex flex-col md:flex-row gap-4 p-4 max-w-5xl mx-auto w-full flex-1;}
.left-col{@apply flex flex-col gap-3 md:w-72 flex-shrink-0;}
.right-col{@apply flex-1 flex flex-col min-w-0;}
.panel{@apply bg-gray-800/80 border border-gray-700 rounded-xl p-4 flex flex-col gap-3;}
.panel-warn{@apply border-yellow-700/50 bg-yellow-900/20;}
.panel-title{@apply text-white font-bold text-sm;}
.code-input{@apply bg-gray-700 border border-gray-600 text-white rounded-xl px-3 py-2.5 w-full text-center text-2xl font-mono tracking-widest focus:outline-none focus:border-yellow-400;}
.form-row{@apply flex items-center justify-between text-sm;}
.form-row label{@apply text-gray-400 text-xs;}
.form-sel,.form-input{@apply bg-gray-700 border border-gray-600 text-white rounded-lg px-2 py-1 text-sm focus:outline-none focus:border-yellow-400;}
.btn{@apply py-2 rounded-xl font-bold text-sm transition-all active:scale-95 disabled:opacity-40 cursor-pointer;}
.btn-blue{@apply bg-blue-600 hover:bg-blue-500 text-white;}
.btn-green{@apply bg-emerald-600 hover:bg-emerald-500 text-white;}
.btn-warn{@apply bg-yellow-600 hover:bg-yellow-500 text-white;}
.toggle-btn{@apply text-xs text-gray-600 hover:text-gray-400 self-start pl-1 transition-colors;}
.list-hdr{@apply flex items-center justify-between mb-3;}
.refresh-btn{@apply text-gray-400 hover:text-white text-sm transition-colors;}
.empty{@apply text-gray-600 text-center py-12 text-sm;}
.room-card{@apply bg-gray-800/60 hover:bg-gray-700/80 border border-gray-700 hover:border-gray-500 rounded-xl p-3 mb-2 cursor-pointer transition-all;}
.rc-top{@apply flex items-center justify-between mb-1;}
.rc-code{@apply text-yellow-300 font-mono font-bold text-lg;}
.rc-status{@apply text-xs px-2 py-0.5 rounded-full font-semibold;}
.st-wait{@apply bg-green-900/50 text-green-300;}.st-play{@apply bg-yellow-900/50 text-yellow-300;}
.rc-meta{@apply flex gap-3 text-gray-400 text-xs flex-wrap;}
.err-toast{@apply fixed bottom-6 left-1/2 -translate-x-1/2 bg-red-700 text-white px-5 py-3 rounded-xl shadow-xl cursor-pointer text-sm z-50;}
</style>
