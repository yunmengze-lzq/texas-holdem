import { defineStore } from 'pinia'
import { io } from 'socket.io-client'
import { ref, computed } from 'vue'

const SERVER_URL = import.meta.env.VITE_SERVER_URL || ''

export const useSocketStore = defineStore('socket', () => {
  const socket       = ref(null)
  const connected    = ref(false)
  const gameState    = ref(null)
  const roomConfig   = ref(null)
  const roomCode     = ref('')
  const roomId       = ref('')
  const handResult   = ref(null)
  const runOutMode   = ref(false)
  const runOutDealCount = ref(0)   // 慢翻牌已揭示张数
  const emotes       = ref([])  // 飞行中的表情包列表
  const timer        = ref({ playerId: null, seconds: 30, remaining: 30 })
  const readyForNext = ref(false)
  const error        = ref('')
  const theme        = ref(localStorage.getItem('pokerTheme')    || 'green')
  const cardBack     = ref(localStorage.getItem('pokerCardBack') || 'classic')
  // 标记：是否主动离开了房间（阻止 reconnectRoom 重新拉回）
  const _leftRoom    = ref(false)
  let timerInterval  = null

  // ── 基础 computed ──────────────────────────────────────────
  const myId = computed(() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}').id || '' }
    catch { return '' }
  })

  const me = computed(() => gameState.value?.players?.find(p => p.id === myId.value) ?? null)

  // seated=true 才算入座（直接来自服务端 gameState/roomUpdate）
  const imSeated = computed(() => me.value?.seated === true)
  const imBroke  = computed(() => imSeated.value && (me.value?.chips ?? 0) === 0)
  const isHost   = computed(() => !!myId.value && roomConfig.value?.hostId === myId.value)
  const isMyTurn = computed(() => {
    const s = gameState.value?.stage
    if (!s || s === 'waiting' || s === 'showdown') return false
    return gameState.value?.currentPlayerId === myId.value
  })
  const callAmount = computed(() => {
    if (!me.value || !gameState.value) return 0
    const maxBet = Math.max(0, ...(gameState.value.players?.map(p => p.bet) ?? [0]))
    return Math.max(0, maxBet - (me.value.bet ?? 0))
  })

  function setTheme(t)    { theme.value = t;    localStorage.setItem('pokerTheme', t) }
  function setCardBack(c) { cardBack.value = c;  localStorage.setItem('pokerCardBack', c) }

  // ── 工具：合并 roomUpdate 的权威字段到 players ────────────
  function _mergeRoomPlayers(freshPlayers) {
    // freshPlayers 来自 roomUpdate，包含 seated/isBot/seatIdx/chips/connected
    // 合并进 gameState.players，以 fresh 字段为权威
    if (!gameState.value) return
    const freshMap = {}
    freshPlayers.forEach(p => { freshMap[p.id] = p })

    const merged = (gameState.value.players || []).map(p => {
      const f = freshMap[p.id]
      return f ? { ...p, ...f } : null  // null = 已离开
    }).filter(Boolean)

    // 新加入的
    freshPlayers.forEach(fp => {
      if (!merged.find(p => p.id === fp.id)) {
        merged.push({ ...fp, cards: null, cardCount: 0, bet: 0, totalBet: 0, folded: true, allin: false })
      }
    })

    gameState.value = { ...gameState.value, players: merged }
  }

  // ── 连接 ──────────────────────────────────────────────────
  function connect(token) {
    if (socket.value?.connected) return

    socket.value = io(SERVER_URL, {
      auth: { token },
      // 生产环境必须显式指定：
      // 1) path 明确（避免 SPA 基础路径干扰）
      // 2) 允许 polling 握手 + 立即升级到 websocket；某些 nginx / CDN 会阻断纯 websocket 握手
      // 3) 对 ack 超时做限制，避免点击按钮后 promise 永久挂起
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
      upgrade: true,
      reconnection: true,
      reconnectionDelay: 1500,
      reconnectionAttempts: 15,
      timeout: 20000,
      ackTimeout: 10000,     // socket.io v4.7+ 支持：ack 10s 未返回就 reject
      forceNew: false
    })

    socket.value.on('connect_error', err => {
      console.error('[socket] connect_error:', err?.message, err)
    })

    socket.value.on('connect', () => {
      connected.value = true
      // 只有没有主动离开时才尝试重连房间
      if (_leftRoom.value) {
        _leftRoom.value = false
        return
      }
      socket.value.emit('reconnectRoom', {}, res => {
        if (res?.ok) {
          gameState.value  = res.state
          roomConfig.value = res.config
          roomCode.value   = res.code   || ''
          roomId.value     = res.roomId || ''
        }
      })
    })

    socket.value.on('disconnect', () => { connected.value = false })

    // gameState 是服务端权威状态，直接用
    // 服务端 getPublicState() 本身已经包含 seated 字段，直接覆盖即可
    socket.value.on('gameState', data => {
      if (!data?.state) return
      gameState.value    = data.state
      readyForNext.value = false
    })

    // roomUpdate：补充 isBot（gameState 里没有），更新 seated/chips 等
    socket.value.on('roomUpdate', data => {
      if (data.config) roomConfig.value = data.config
      if (data.code)   roomCode.value   = data.code

      if (!gameState.value) {
        gameState.value = {
          players:         data.players || [],
          stage:           'waiting',
          pot:             0,
          communityCards:  [],
          actionLog:       [],
          handHistory:     [],
          seats:           data.seats || [],
          dealerSeat:      null, sbSeat: null, bbSeat: null,
          currentPlayerId: null, revealedPlayers: [], winRates: {},
          handNumber:      0, minRaise: 20, maxBet: 0,
        }
      } else {
        _mergeRoomPlayers(data.players || [])
        if (data.seats) gameState.value = { ...gameState.value, seats: data.seats }
      }
    })

    socket.value.on('handResult',   r    => {
      handResult.value = r
      if (r === null) {
        handResult.value = null
        runOutMode.value = false  // 新一局开始，清掉慢翻牌标记
      }
    })
    // 多人 all-in 慢翻牌开始信号
    socket.value.on('runOutStart', () => { runOutMode.value = true })
    socket.value.on('runOutEnd',   () => { runOutMode.value = false })
    // 慢翻牌逐张揭示信号：驱动翻牌动画/暂停感
    socket.value.on('runOutDeal',  d => { runOutDealCount.value = (d?.count ?? 0) })
    socket.value.on('emote', e => {
      // 只保留最近 6 个，FIFO
      emotes.value = [...emotes.value.slice(-5), { ...e, _key: e.time + '_' + e.fromId + '_' + e.toId }]
      // 5 秒后自动从列表移除
      setTimeout(() => {
        emotes.value = emotes.value.filter(x => x._key !== e.time + '_' + e.fromId + '_' + e.toId)
      }, 5000)
    })
    socket.value.on('readyForNext', ()   => { readyForNext.value = true })
    socket.value.on('hostChanged',  data => {
      if (roomConfig.value) roomConfig.value = { ...roomConfig.value, hostId: data.newHostId }
    })
    socket.value.on('timer', data => {
      clearInterval(timerInterval)
      timer.value = { ...data, remaining: data.seconds }
      timerInterval = setInterval(() => {
        if (timer.value.remaining > 0) timer.value.remaining--
        else clearInterval(timerInterval)
      }, 1000)
    })
    socket.value.on('playerLeft', data => {
      if (gameState.value?.players)
        gameState.value = {
          ...gameState.value,
          players: gameState.value.players.filter(p => p.id !== data.playerId)
        }
    })
    socket.value.on('playerDisconnected', data => {
      const p = gameState.value?.players?.find(p => p.id === data.playerId)
      if (p) p.connected = false
    })
    socket.value.on('playerReconnected', data => {
      const p = gameState.value?.players?.find(p => p.id === data.playerId)
      if (p) p.connected = true
    })
  }

  function disconnect() {
    socket.value?.disconnect()
    socket.value = null; connected.value = false
    gameState.value = null; roomCode.value = ''; roomId.value = ''
  }

  const emit = (ev, data, timeoutMs = 8000) => new Promise(resolve => {
    if (!socket.value) return resolve({ error: '未连接到服务器' })
    if (!socket.value.connected) return resolve({ error: '与服务器连接已断开，请刷新页面' })
    let done = false
    const to = setTimeout(() => {
      if (done) return
      done = true
      console.warn(`[socket] emit '${ev}' ack timeout after ${timeoutMs}ms`)
      resolve({ error: `请求超时，请检查网络或刷新页面（${ev}）` })
    }, timeoutMs)
    socket.value.emit(ev, data, res => {
      if (done) return
      done = true
      clearTimeout(to)
      resolve(res)
    })
  })

  // ── 房间操作 ──────────────────────────────────────────────
  async function createRoom(cfg) {
    _leftRoom.value = false
    const res = await emit('createRoom', cfg)
    if (res?.ok) {
      roomId.value   = res.roomId || ''
      roomCode.value = res.code   || ''
      if (res.config) roomConfig.value = res.config
    }
    return res
  }

  async function joinRoom(code) {
    _leftRoom.value = false
    const res = await emit('joinRoom', { roomCode: code })
    if (res?.ok) {
      roomId.value   = res.roomId || ''
      roomCode.value = res.code   || ''
      if (res.config) roomConfig.value = res.config
    }
    return res
  }

  // 入座
  const sitDown = (seatIdx, buyIn) => emit('sitDown', { seatIdx, buyIn })
  // 离座
  const standUp = () => emit('standUp', {})

  const startGame  = ()  => emit('startGame',  {})
  const nextHand   = ()  => emit('nextHand',   {})
  const addBot     = ()  => emit('addBot',     {})
  const removeBot  = id  => emit('removeBot',  { botId: id })
  const getHistory = ()  => emit('getHistory', {})
  const throwEmote = (targetId, type) => emit('throwEmote', { targetId, type })

  async function playerAction(type, amount = 0) {
    error.value = ''
    const res = await emit('playerAction', { type, amount })
    if (res?.error) error.value = res.error
    return res
  }

  // 主动离开房间：等服务端确认后再清本地状态
  async function leaveRoom() {
    _leftRoom.value = true   // 标记：不再 reconnectRoom
    await emit('leaveRoom', {})
    // 清本地状态
    gameState.value  = null
    roomConfig.value = null
    roomCode.value   = ''
    roomId.value     = ''
    handResult.value = null
    readyForNext.value = false
    clearInterval(timerInterval)
  }

  // 强制清理（卡住时用）
  async function forceLeave() {
    _leftRoom.value = true
    await emit('forceLeave', {})
    gameState.value  = null
    roomConfig.value = null
    roomCode.value   = ''
    roomId.value     = ''
  }

  return {
    socket, connected, gameState, roomConfig, roomCode, roomId,
    handResult, runOutMode, runOutDealCount, emotes, timer, readyForNext, error, theme, cardBack,
    myId, me, isMyTurn, callAmount, isHost, imSeated, imBroke,
    setTheme, setCardBack,
    connect, disconnect, createRoom, joinRoom,
    sitDown, standUp, startGame, nextHand,
    addBot, removeBot, playerAction, leaveRoom, getHistory, forceLeave, throwEmote,
  }
})
